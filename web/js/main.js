// The page around the game: loading, language, sound, input and the frame clock.

import { Assets, json } from './assets.js';
import { Controls } from './controls.js';
import { Engine } from './engine.js';
import * as texts from './i18n.js';
import { Mind } from './mentalcare.js';
import { Movie } from './movie.js';
import { EFFECT } from './parts.js';
import { Player } from './player.js';
import { quiz } from './quiz.js';
import { pictures, SCREENS } from './screens.js';
import { Sound } from './sound.js';
import { Store } from './store.js';
import { BASE, Stage } from './ui.js';

const FRAME = 1000 / 60;
const SHOW_LOADING = 20; // frames without the files a scene waits for
const HURRY = 6; // frames of the story in one, while the player skips text
const HOLD = 250; // ms until a held Ctrl skips text: it also begins most of the browser's own shortcuts
const SCRIPTS = ['rei', 'asuka', 'title', 'battle', 'extra'];
const TABLES = ['rules', 'items', 'endings', 'album', 'flowchart', 'mentalcare', 'talk', 'battle', 'replays'];
const $ = (id) => document.getElementById(id);

let store;
let assets;
let sound;
let engine;
let stage;
let controls;
let clock = 0;
let running = false;
let lastInput = 0;
let waited = 0;
let drawnOver; // what was lit up in the last drawing
let holding = 0; // the timer of a held Ctrl
let line = null; // the last one on the stage, for screen readers
let speechless = false; // the words of the story did not come

// --- Language -------------------------------------------------------------

function showPage() {
  texts.translate(document);
  document.documentElement.lang = texts.language().id;
  document.documentElement.style.setProperty('--font', texts.font());
  document.title = texts.text('ui:page.title');
}

const parts = ({ script }) => (script === 'ds' ? ['ui', 'ds', 'story', 'quiz'] : ['ui', 'story', 'quiz']);

/** The words of the story, behind the page. When they fail, the player only hears of it once the game waits for them. */
async function fetchWords() {
  speechless = false;
  try {
    await texts.need(...parts(store.options));
  } catch (error) {
    console.error(error);
    speechless = true;
  }
}

function notice(id) {
  $('notice').textContent = id ? texts.text(id) : '';
}

async function setLanguage(id) {
  try {
    await texts.choose(id);
    store.setOption('language', id);
    assets.want(BASE); // some have words in them
    showPage();
    notice();
  } catch (error) {
    console.error(error);
    notice('ui:page.failed');
  }
}

// --- Options and the file of saved games --------------------------------------

function applyOptions() {
  sound.set(store.options, store.options.volume);
}

async function setOption(name, value) {
  store.setOption(name, value);
  applyOptions();
  if (name !== 'script') return;
  try {
    await texts.need(...parts(store.options));
    notice();
  } catch (error) {
    console.error(error);
    notice('ui:page.failed');
  }
}

function exportSaves() {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([store.export()], { type: 'application/json' }));
  link.download = `ayanami-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** Ask for a file and read it in. `done(good)`: was it one of ours? Not called when the player picks none. */
function importSaves(done) {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
  input.addEventListener('change', async () => {
    const good = store.import(await input.files[0].text());
    if (good) {
      engine.options = store.options;
      applyOptions();
      await texts.need(...parts(store.options)).catch(console.error);
      if (store.options.language) await setLanguage(store.options.language);
    }
    done(good);
  });
  input.click();
}

/** Full screen, for the settings. An iPhone does not have it. A browser only allows it during a click or a key press. */
const fullscreen = document.fullscreenEnabled ? {
  get on() { return Boolean(document.fullscreenElement); },
  async set(on) {
    if (on === this.on) return;
    try {
      await (on ? document.documentElement.requestFullscreen() : document.exitFullscreen());
      // Otherwise Esc leaves full screen and never reaches the game. Held down, it still does. Only Chrome and Edge have this.
      if (on) await navigator.keyboard?.lock?.(['Escape']);
    } catch (error) {
      console.error(error);
    }
  },
} : null;

// --- Starting -------------------------------------------------------------------

async function prepare() {
  const found = await Promise.all([
    json('assets/manifest.json'),
    ...SCRIPTS.map((name) => json(`data/scripts_${name}.json`)),
    ...[...TABLES, 'quiz'].map((name) => json(`data/${name}.json`)),
  ]);
  const [manifest, rei, asuka, title, test, extra, ...tables] = found;
  const data = {
    scripts: { rei: { ...rei, ...extra }, asuka: { ...asuka, ...extra }, title, battle: test },
    ...Object.fromEntries([...TABLES, 'quiz'].map((name, i) => [name, tables[i]])),
  };
  store = new Store(data, () => localStorage);
  const languages = await texts.start(store.options.language);
  fetchWords();

  sound = new Sound((id) => assets.get(id));
  assets = new Assets(manifest, {
    decodeSound: (bytes) => sound.decode(bytes),
    onFail: () => { $('problem').hidden = false; },
    renew: () => json('assets/manifest.json'),
    always: BASE,
    language: () => texts.language().id,
  });
  const game = {
    data, texts, store, languages, over: null, idle: () => engine.frame - lastInput,
    language: () => texts.language().id, setLanguage, setOption, fullscreen, exportSaves, importSaves,
    player: new Player(sound, assets, () => store.options),
  };
  engine = new Engine(data, {
    sound,
    assets,
    texts,
    options: store.options,
    album: store,
    mind: new Mind(data, texts),
    movie: (name, size) => new Movie(name, size, assets, sound),
    pictures,
    quiz: (player) => quiz(player, store),
    always: BASE,
  }, {
    onLine(text, language) {
      line = { text, language };
      if (!engine.hurrying) tell();
    },
  });
  game.engine = engine;
  stage = new Stage($('canvas'), assets, game);
  controls = new Controls($('menu'), game, (effect) => sound.play('menu', effect));
  applyOptions();
  assets.want(BASE);
}

function begin() {
  sound.context.resume();
  $('start').hidden = true;
  notice();
  engine.start('title', 'main');
  running = true;
  lastInput = engine.frame;
  stage.resize();
  clock = performance.now();
  requestAnimationFrame(render);
}

function stop(error) {
  console.error(error);
  running = false;
  engine.close();
  controls.sync(null);
  $('loading').hidden = $('next').hidden = true;
  $('start').hidden = false;
  notice('ui:page.stopped');
  $('begin').focus();
}

// --- Frames -------------------------------------------------------------------------

function render(now) {
  if (!running) return;
  // After a pause, catch up by at most a few frames instead of racing through the scene.
  if (now - clock > FRAME * 5) clock = now - FRAME;
  let moved = false;
  try {
    for (; now - clock >= FRAME - 1; clock += FRAME) {
      let frames = 0;
      do engine.tick(); while (++frames < HURRY && engine.hurrying);
      const { screen } = engine;
      if (screen) SCREENS[screen.kind].update?.(screen, stage.game);
      waited = engine.view.loading ? waited + 1 : 0;
      moved = true;
    }
    // A fast screen asks for more frames than the game has. Only what the mouse lights up need not wait for the next one.
    if (moved || stage.game.over !== drawnOver) {
      stage.draw(engine);
      drawnOver = stage.game.over;
    }
    show();
  } catch (error) {
    stop(error);
    return;
  }
  if (engine.finished) begin();
  else requestAnimationFrame(render);
}

function show() {
  const { screen } = engine;
  controls.sync(screen);
  const next = $('next');
  if (next.hidden !== Boolean(screen)) {
    next.hidden = Boolean(screen);
    if (!screen) next.focus({ preventScroll: true, focusVisible: false });
  }
  $('loading').hidden = waited < SHOW_LOADING;
  if (speechless && engine.view.loading) $('problem').hidden = false;
  else if (!assets.failed) $('problem').hidden = true;
}

// --- Input ----------------------------------------------------------------------------

const touched = () => { if (engine) lastInput = engine.frame; };
for (const type of ['pointerdown', 'pointermove', 'keydown']) addEventListener(type, touched, { passive: true });

$('next').addEventListener('click', () => engine.press());
$('begin').addEventListener('click', begin);
$('retry').addEventListener('click', () => {
  $('problem').hidden = true;
  assets.retry();
  if (speechless) fetchWords();
});

addEventListener('keydown', (event) => {
  if (!running) return;
  if (event.key === 'Escape') {
    if (event.isComposing) return; // it belongs to the Japanese keyboard then
    if (event.repeat || back()) event.preventDefault();
    return;
  }
  if (engine.screen) {
    controls.key(event);
    return;
  }
  // Buttons handle these keys themselves. A held key must not race through the dialogue.
  if (event.key !== 'Enter' && event.key !== ' ') return;
  if (event.repeat) event.preventDefault();
  else if (event.target === document.body) engine.press();
});

$('screen').addEventListener('contextmenu', (event) => {
  if (!running || event.target.matches('input[type="text"]')) return;
  if (engine.hurry) { // on a Mac, a click with Ctrl held. The player means the button.
    event.preventDefault();
    event.target.closest('button')?.click();
  } else if (back() || engine.screen) event.preventDefault();
});

/** Esc and a right click: back out of the menu that is open, or else pause the story. */
function back() {
  if (controls.cancel()) return true;
  if (!$('problem').hidden || !engine.pause()) return false;
  sound.play('menu', EFFECT.decide);
  return true;
}

function tell() {
  $('line').lang = line.language;
  $('line').textContent = line.text;
}

/** Skip text while Ctrl is held. It has to be held in a scene: in a menu it may be a Mac's way to click right. */
function hurry(on) {
  clearTimeout(holding);
  if (on) holding = setTimeout(() => { engine.hurry = !engine.screen; }, HOLD);
  else if (engine?.hurry) {
    engine.hurry = false;
    if (line) tell();
  }
}
addEventListener('keydown', ({ key, repeat }) => { if (running && !(key === 'Control' && repeat)) hurry(key === 'Control'); }, true);
addEventListener('keyup', ({ key }) => { if (key === 'Control') hurry(false); }, true);
for (const type of ['blur', 'wheel']) addEventListener(type, () => hurry(false), { passive: true });

new ResizeObserver(() => { if (running) stage.resize(); }).observe($('canvas'));

// The game stops with the tab: frames pause on their own, sound and movies need telling.
document.addEventListener('visibilitychange', () => {
  if (!running) return;
  const films = engine.paused ? [] : engine.films; // the pause menu holds them already
  if (document.hidden) {
    sound.context.suspend();
    films.forEach((film) => film.pause());
  } else {
    sound.context.resume();
    films.forEach((film) => film.resume());
  }
});

// Nothing is saved by itself, as in the original. Leaving on a day that is not saved asks first.
addEventListener('beforeunload', (event) => {
  if (running && engine.unsaved) event.preventDefault();
});

prepare().then(() => {
  showPage();
  $('arriving').hidden = true;
  $('main').hidden = false;
  $('begin').focus({ focusVisible: false });
}, (error) => {
  console.error(error);
  $('arriving').hidden = true;
  $('offline').hidden = false;
});

export { controls, engine, stage, store }; // for tools/check_page.mjs and the browser's console
