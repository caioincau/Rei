// Plays every scene with a battle in a real browser and collects a small picture of each new arrangement of
// battle pictures, for looking them through. The sheets go to work/battles/.
//   node tools/photo_battles.mjs [ps2|ds] [scripts…]
// The game must be served as for check_page.mjs.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { address, browser } from './browser.mjs';

const words = process.argv.slice(2);
const views = words.filter((word) => ['ps2', 'ds'].includes(word));
const only = words.filter((word) => !views.includes(word));
const folder = new URL('../work/battles/', import.meta.url);
mkdirSync(folder, { recursive: true });

const PICTURE = 0x87; // the instruction that puts a battle picture on the stage
const jobs = [];
const known = new Set(); // both girls' files hold the same attacks
for (const girl of ['rei', 'asuka']) {
  const scripts = JSON.parse(readFileSync(new URL(`../data/scripts_${girl}.json`, import.meta.url)));
  for (const [name, code] of Object.entries(scripts)) {
    const content = `${name} ${JSON.stringify(code)}`;
    if (known.has(content)) continue;
    known.add(content);
    if (code.some(([opcode]) => opcode === PICTURE) && (!only.length || only.includes(name))) {
      for (const view of views.length ? views : ['ps2', 'ds']) jobs.push({ girl, script: name, view, size: code.length, file: `${name}_${girl}_${view}.webp` });
    }
  }
}
jobs.sort((a, b) => b.size - a.size);

/** In the page: play the scene, a long one three times with other luck, and return a sheet of what was seen. */
async function photograph({ girl, script, view, size }) {
  const [{ engine, store, stage }, { layout }] = await Promise.all([import('/js/main.js'), import('/js/screens.js')]);
  const CELL = [320, 240];
  const COLUMNS = 6;
  const SETTLE = 24; // frames until a new picture has faded in
  const MOST = 60000;
  const rest = (ms) => new Promise((done) => { setTimeout(done, ms); });
  const texts = await import('/js/i18n.js');
  for (let i = 0; i < 1000 && !(engine.data.scripts[girl] && texts.ready()); i++) await rest(20); // the story comes behind the page
  store.setOption('battle', view);
  store.setOption('movies', false);
  const cells = [];
  const seen = new Set();
  const troubles = new Set();
  const names = () => [
    ...[...engine.view.objects.values()].filter(({ alpha }) => alpha > 0).map(({ name }) => name).sort(),
    engine.view.map?.name, [...engine.view.status.values()].map(({ kind }) => kind).join(),
  ].join(' ');
  /** Draw, again until every picture is there: played this fast, some are put away between two drawings. Gives what never came. */
  const { assets } = engine;
  const get = assets.get.bind(assets);
  async function drawn() {
    const missing = new Set();
    assets.get = (id) => get(id) ?? void missing.add(id);
    for (let attempt = 0; attempt < 100; attempt++) {
      missing.clear();
      stage.draw(engine);
      if (!missing.size) break;
      await rest(20);
    }
    delete assets.get;
    return missing;
  }
  for (const strength of size < 60 ? [200] : [60, 200, 450]) { // a single attack always looks the same
    const state = engine.newState(girl);
    state.stats = state.stats.map((_, n) => Math.min(state.most(n), strength));
    state.stats[12] = 0;
    state.gold = 5000;
    engine.replay(state, script);
    let same = 0;
    let last = '';
    for (let ticks = 0; ticks < MOST && !engine.finished && engine.replaying; ticks++) {
      if (engine.screen) {
        const buttons = layout(engine.screen, stage.game).buttons.filter(({ disabled }) => !disabled);
        buttons[Math.floor(Math.random() * buttons.length)]?.act();
      } else if (ticks % 8 === 0) {
        engine.press();
      }
      engine.tick();
      if (engine.view.loading) await rest(5);
      const now = names();
      same = now === last ? same + 1 : 0;
      last = now;
      if (same === SETTLE && engine.view.objects.size && !seen.has(now)) {
        seen.add(now);
        await rest(engine.view.map?.film ? 60 : 0);
        for (const name of await drawn()) troubles.add(`${name} never came`);
        const cell = new OffscreenCanvas(...CELL);
        cell.getContext('2d').drawImage(stage.canvas, 0, 0, ...CELL);
        cells.push([cell, now]);
      }
      if (ticks % 600 === 0) await rest(0);
    }
    if (!engine.finished && engine.replaying) troubles.add(`stopped at ${engine.script}:${engine.line}`);
    engine.close();
  }
  const sheet = new OffscreenCanvas(CELL[0] * COLUMNS, (CELL[1] + 14) * Math.ceil(cells.length / COLUMNS) || 1);
  const ctx = sheet.getContext('2d');
  ctx.font = '11px sans-serif';
  cells.forEach(([cell, label], i) => {
    const x = (i % COLUMNS) * CELL[0];
    const y = Math.floor(i / COLUMNS) * (CELL[1] + 14);
    ctx.drawImage(cell, x, y);
    ctx.fillStyle = '#fff';
    ctx.fillText(`${i} ${label}`, x + 2, y + CELL[1] + 11, CELL[0] - 4);
  });
  const reader = new FileReader();
  reader.readAsDataURL(await sheet.convertToBlob({ type: 'image/webp', quality: 0.85 }));
  await new Promise((done) => { reader.onload = done; });
  return { labels: cells.map(([, label]) => label), troubles: [...troubles], picture: cells.length ? reader.result.split(',')[1] : null };
}

let failed = 0;
const index = {}; // file: what each of its pictures shows
const app = await browser('chrome');
const queue = [...jobs];
async function worker() {
  const context = await app.newContext({ viewport: { width: 800, height: 656 }, locale: 'ja' });
  const page = await context.newPage();
  let problems = [];
  page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) problems.push(message.text()); });
  page.on('pageerror', (error) => problems.push(error.stack ?? String(error)));
  await page.addInitScript(() => localStorage.setItem('ayanami-raising-project.options', JSON.stringify({ language: 'ja', bgm: 'off', se: 'off', voice: 'off' })));
  await page.goto(address);
  await page.waitForSelector('#begin', { state: 'visible' });
  await page.click('#begin');
  while (queue.length) {
    const job = queue.shift();
    problems = [];
    try {
      const { labels, troubles, picture } = await page.evaluate(photograph, job);
      problems.push(...troubles);
      index[job.file] = labels;
      if (picture) writeFileSync(new URL(job.file, folder), Buffer.from(picture, 'base64'));
      console.log(`${problems.length ? 'FAULT' : 'ok   '} ${job.script} ${job.view}: ${labels.length} pictures${problems.slice(0, 5).map((line) => `\n        ${line.slice(0, 300)}`).join('')}`);
    } catch (error) {
      problems.push(error.message);
      console.log(`FAULT ${job.script} ${job.view}: ${error.message.slice(0, 300)}`);
    }
    if (problems.length) failed++;
  }
  await context.close();
}
await Promise.all([worker(), worker(), worker(), worker()]);
await app.close();
if (!only.length && !views.length) writeFileSync(new URL('index.json', folder), JSON.stringify(index, null, 1));
console.log(`${jobs.length} runs, ${failed} with faults`);
process.exitCode = failed ? 1 : 0;
