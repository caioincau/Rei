// Plays the start of the game over a bad line: a slow one, one that loses files, and one that goes away for a while.
//   node tools/check_network.mjs          (the server must be running; GAME=address for another one)
import assert from 'node:assert/strict';
import { address, browser } from './browser.mjs';

const seconds = (from) => ((performance.now() - from) / 1000).toFixed(1);

/** A page with an empty cache. `lose(url)` says what to do with a request: null, 'offline' or a status. */
async function open({ kilobits, lose, files = '**/assets/**' } = {}) {
  const app = await browser('chrome'); // of its own: Chrome draws no frames in a window behind another
  const context = await app.newContext({ viewport: { width: 1000, height: 760 }, locale: 'ja' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  if (kilobits) {
    const line = await context.newCDPSession(page);
    await line.send('Network.enable');
    await line.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (kilobits * 1000) / 8, uploadThroughput: 40000 });
  }
  if (lose) {
    await page.route(files, async (route) => {
      const fault = lose(route.request().url());
      if (fault === 'offline') await route.abort('internetdisconnected');
      else if (fault) await route.fulfill({ status: fault, body: '' });
      else await route.continue();
    });
  }
  await page.goto(address, { waitUntil: 'commit' });
  return { app, page, errors };
}

const shown = (page, id) => page.locator(`#${id}`).isVisible();
/** Wait for something the page has to look up first. page.waitForFunction() takes a promise for a yes. */
async function wait(page, ready, limit, more) {
  const from = performance.now();
  while (!await page.evaluate(ready, more)) {
    assert.ok(performance.now() - from < limit, `after ${seconds(from)} s still not: ${ready}`);
    await page.waitForTimeout(50);
  }
}
/** Press start, wait for the title menu, then play Rei's first scene until it has shown `lines` lines. */
async function play(page, lines, limit = 40000) {
  const from = performance.now();
  await page.locator('#begin').click({ timeout: limit });
  const start = seconds(from);
  const state = () => page.evaluate(async () => {
    const { engine } = await import('/js/main.js');
    if (engine.view.window.text) window.seen.add(engine.view.window.text);
    return { screen: engine.screen?.kind, seen: window.seen.size, at: `${engine.script}:${engine.line}` };
  });
  const until = async (done, step) => {
    for (;;) {
      const now = await state();
      if (done(now)) return;
      assert.ok(performance.now() - from < limit, `after ${seconds(from)} s still at ${JSON.stringify(now)}`);
      await step();
      await page.waitForTimeout(50);
    }
  };
  const press = () => page.evaluate(async () => { const { engine } = await import('/js/main.js'); if (!engine.screen) engine.press(); });
  await page.evaluate(() => { window.seen = new Set(); });
  await until(({ screen }) => screen, press);
  const title = seconds(from);
  // From the title menu the game waits for the story by itself. This jumps into a scene past that.
  await wait(page, async () => {
    const [{ engine }, texts] = await Promise.all([import('/js/main.js'), import('/js/i18n.js')]);
    return Boolean(engine.data.scripts.rei) && texts.ready();
  }, limit);
  await page.evaluate(async () => {
    const { engine } = await import('/js/main.js');
    window.seen.clear();
    engine.replay(engine.newState('rei'), 'scr_ea001');
  });
  await until(({ seen }) => seen >= lines, press);
  return `start button after ${start} s, title menu after ${title} s, ${lines} lines after ${seconds(from)} s`;
}

/** A part of the story does not come: `files`. The title works without it. */
async function storyFails(files) {
  let away = true;
  const { app, page, errors } = await open({ files, lose: () => (away ? 'offline' : null) });
  await page.locator('#begin').click({ timeout: 10000 });
  const press = (id) => page.evaluate(async (wanted) => {
    const [{ engine, stage }, { layout }] = await Promise.all([import('/js/main.js'), import('/js/screens.js')]);
    for (;;) {
      const button = engine.screen && layout(engine.screen, stage.game).buttons.find((one) => one.id === wanted);
      if (button) { button.act(); return; }
      if (!engine.screen) engine.press();
      await new Promise((done) => { setTimeout(done, 30); });
    }
  }, id);
  for (const id of ['option', 'exit', 'new']) await press(id);
  assert.ok(!await shown(page, 'problem'), 'the player was bothered before it mattered');
  await press('rei');
  await page.locator('#problem').waitFor({ timeout: 10000 });
  away = false;
  await page.click('#retry');
  await page.locator('#problem').waitFor({ state: 'hidden', timeout: 10000 });
  await wait(page, async () => (await import('/js/main.js')).engine.view.window.text, 20000);
  const text = await page.evaluate(async () => (await import('/js/main.js')).engine.view.window.text);
  assert.ok(!/^[a-z_\d]+:\d+$/.test(text), `the page shows ${text}`);
  assert.deepEqual(errors, []);
  await app.close();
}

const tests = {
  async 'a phone\'s line (1.6 Mbit/s, 150 ms) reaches the start and plays'() {
    const { app, page, errors } = await open({ kilobits: 1600 });
    await page.locator('#arriving').waitFor({ timeout: 1800 }); // or else the page is empty while it loads
    const times = await play(page, 6, 55000);
    assert.ok(!await shown(page, 'arriving'));
    assert.deepEqual(errors, []);
    await app.close();
    return times;
  },
  async 'every third file fails the first time'() {
    const asked = new Map();
    const { app, page, errors } = await open({
      lose(url) {
        const times = asked.get(url) ?? 0;
        asked.set(url, times + 1);
        return asked.size % 3 === 0 && times === 0 && !url.endsWith('manifest.json') ? [503, 'offline'][asked.size % 2] : null;
      },
    });
    await play(page, 6);
    assert.ok(!await shown(page, 'problem'), 'the player was bothered');
    assert.deepEqual(errors, []);
    await app.close();
    return `${[...asked.values()].filter((n) => n > 1).length} files asked for again`;
  },
  async 'the line goes away: the player is told, and "try again" goes on'() {
    let away = false;
    const { app, page, errors } = await open({ lose: () => (away ? 'offline' : null) });
    await play(page, 2);
    away = true;
    const from = performance.now();
    const pressing = setInterval(() => page.evaluate(async () => { const { engine } = await import('/js/main.js'); if (!engine.screen) engine.press(); }).catch(() => null), 60);
    await page.locator('#problem').waitFor({ timeout: 40000 });
    const told = seconds(from);
    const at = await page.evaluate(async () => { const { engine } = await import('/js/main.js'); return `${engine.script}:${engine.line}`; });
    away = false;
    await page.click('#retry');
    await page.locator('#problem').waitFor({ state: 'hidden', timeout: 10000 });
    await wait(page, async (was) => { const { engine } = await import('/js/main.js'); return `${engine.script}:${engine.line}` !== was; }, 15000, at);
    assert.deepEqual(errors, []);
    clearInterval(pressing);
    await app.close();
    return `told after ${told} s at ${at}, then it went on`;
  },
  async 'a file that is not on the server does not stop the game'() {
    const { app, page, errors } = await open({ lose: (url) => (/\/voice\//.test(url) ? 404 : null) });
    await play(page, 6);
    assert.deepEqual(errors, []);
    await app.close();
    return 'all voices missing';
  },
  async 'the words of the story fail: the title works, then the player is told, and "try again" goes on'() { await storyFails('**/data/lang/ja.json'); },
  async 'its scripts fail: the same'() { await storyFails('**/data/scripts_asuka.json'); },
  async 'without the game\'s own data the page says so'() {
    const { app, page } = await open({ lose: (url) => (url.endsWith('manifest.json') ? 'offline' : null) });
    await page.locator('#offline').waitFor({ timeout: 10000 });
    assert.ok(!await shown(page, 'main') && !await shown(page, 'arriving'));
    await app.close();
  },
  async 'without a part of its own code too'() {
    const { app, page } = await open({ files: '**/js/engine.js', lose: () => 'offline' });
    await page.locator('#offline').waitFor({ timeout: 10000 });
    assert.ok(!await shown(page, 'arriving'));
    await app.close();
  },
};

let failed = 0;
await Promise.all(Object.entries(tests).map(async ([name, test]) => {
  try {
    const note = await test();
    console.log(`ok    ${name}${note ? `: ${note}` : ''}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n      ${error.stack.split('\n').slice(0, 4).join('\n      ')}`);
  }
}));
console.log(`${Object.keys(tests).length - failed} ok, ${failed} failed`);
process.exit(failed ? 1 : 0); // a test that failed has left its browser open
