// Plays the start of every movie in a real browser, then one battle movie the way a player meets it: by touch, with its sound.
//   node tools/check_movies.mjs [chrome|webkit]       (the server must be running; GAME=address for another one)
import { address, browser } from './browser.mjs';

const kind = process.argv[2] ?? 'chrome';
const app = await browser(kind, kind === 'chrome' ? { args: ['--autoplay-policy=document-user-activation-required'] } : {});
const context = await app.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, locale: 'ja' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
await page.goto(address);
await page.locator('#begin').waitFor();

const played = await page.evaluate(async () => {
  const [{ Movie }, { Assets, json }] = await Promise.all([import('/js/movie.js'), import('/js/assets.js')]);
  const manifest = await json('/assets/manifest.json');
  const names = Object.keys(manifest).filter((name) => manifest[name].src.endsWith('.mp4'));
  const silent = { playing: () => 'none', play() {}, stop() {} };
  const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
  const bad = [];
  const line = [...names];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let name = line.shift(); name; name = line.shift()) {
      const entry = manifest[name];
      const blob = await (await fetch(`/${entry.src}`)).blob();
      const movie = new Movie(name, { width: 640, height: 448 }, { get: () => ({ ...entry, blob }) }, silent);
      const { video } = movie;
      const from = performance.now();
      while (!movie.done && !(video.currentTime > 0.15 && video.videoWidth) && performance.now() - from < 8000) await wait(20);
      const good = video?.videoWidth > 0 && (video.currentTime > 0.05 || video.ended);
      if (!good) bad.push(`${name}: at ${video?.currentTime} s, ${video?.videoWidth} wide, ${video?.error?.message ?? 'no error'}`);
      movie.stop();
    }
  }));
  return { all: names.length, bad };
});
console.log(`${kind}: ${played.all - played.bad.length} of ${played.all} movies play`);
for (const line of played.bad) console.log(`  ${line}`);

// The PC's first movie comes right after the start button: the press must be enough for a browser to allow sound.
await page.tap('#begin');
const first = await page.evaluate(async () => {
  const { engine } = await import('/js/main.js');
  const heard = new Set();
  const sizes = new Set();
  const from = performance.now();
  while (performance.now() - from < 12000) {
    const { video } = engine.view.movie ?? {};
    if (video?.videoWidth) sizes.add(`${video.videoWidth}x${video.videoHeight}`);
    if (engine.sound.playing('movie')) heard.add(engine.sound.playing('movie'));
    if (heard.has('eva_op_sound')) break;
    await new Promise((done) => { setTimeout(done, 50); });
  }
  return { heard: [...heard], sizes: [...sizes], context: engine.sound.context.state, at: engine.view.movie?.video?.currentTime };
});
console.log(`${kind}: after a tap on the start button`, JSON.stringify(first));
if (first.heard.length < 2 || first.context !== 'running') errors.push('the opening has no sound');
await page.locator('#next').tap(); // a tap ends the opening
/** Until the page says yes, or `ms` have passed. page.waitForFunction() takes a promise for a yes. */
async function wait(ready, ms = 10000) {
  const from = performance.now();
  while (!await page.evaluate(ready)) {
    if (performance.now() - from > ms) return false;
    await page.waitForTimeout(50);
  }
  return true;
}
if (await wait(async () => (await import('/js/main.js')).engine.screen?.kind === 'title')) console.log(`${kind}: a tap ends the opening, and the title menu is there`);
else errors.push('a tap on the opening does not lead to the title menu');
// The title menu waits for the story by itself. What follows jumps past that.
if (!await wait(async () => Boolean((await import('/js/main.js')).engine.data.scripts.rei) && (await import('/js/i18n.js')).ready())) errors.push('the story did not come');

// Battle movies in both views and a film of the DS's map, each from the first scene that has one.
const scenes = { 'a PS2 battle movie': ['ps2', 0x67], 'a DS battle movie': ['ds', 0x67], 'a film of the DS\'s map': ['ds', 0xa5] };
for (const [what, [view, opcode]] of Object.entries(scenes)) {
  const seen = await page.evaluate(async ([battle, wanted]) => {
    const { engine, store } = await import('/js/main.js');
    store.options.battle = engine.options.battle = battle;
    const { movies } = engine.data.battle;
    const fits = ([code, film]) => code === wanted && (wanted === 0xa5 ? film >= 0 : film in movies);
    const [script, code] = Object.entries(engine.data.scripts.rei).find(([, lines]) => lines.some(fits));
    engine.replay(engine.newState('rei'), script, Math.max(0, code.findIndex(fits) - 1));
    const from = performance.now();
    let film;
    while (performance.now() - from < 10000) {
      if (!engine.view.movie) engine.press();
      film = wanted === 0xa5 ? engine.view.map?.film : engine.view.movie;
      if (film?.video?.currentTime > 0.1 && (wanted === 0xa5 || engine.sound.playing('movie'))) break;
      await new Promise((done) => { setTimeout(done, 20); });
    }
    return { at: `${engine.script}:${engine.line}`, time: film?.video?.currentTime, width: film?.video?.videoWidth, heard: engine.sound.playing('movie') };
  }, [view, opcode]);
  console.log(`${kind}: ${what}`, JSON.stringify(seen));
  if (!seen.time || (opcode === 0x67 && !seen.heard)) errors.push(`${what} did not play`);
}
await app.close();
for (const line of errors) console.log('ERROR', line);
console.log(`${errors.length + played.bad.length} problems`);
process.exitCode = errors.length + played.bad.length ? 1 : 0;
