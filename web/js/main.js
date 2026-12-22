// The game in its page: loading, sound, input and the frame clock. What is in front of it is front.js.

import { Assets, json } from './assets.js';
import { Controls } from './controls.js';
import { Engine } from './engine.js';
import { data, failed, notice, page, ready, setLanguage as setPageLanguage, showGame, store } from './front.js';
import * as texts from './i18n.js';
import { Mind } from './mentalcare.js';
import { Movie } from './movie.js';
import { EFFECT } from './parts.js';
import { Player } from './player.js';
import { quiz } from './quiz.js';
import { pictures, SCREENS } from './screens.js';
import { Sound } from './sound.js';
import { coarse, gestures, landscape, phone } from './touch.js';
import { BASE, Stage } from './ui.js';

const FRAME = 1000 / 60;
const SHOW_LOADING = 20; // frames without the files a scene waits for
const HURRY = 6; // frames of the story in one, while the player skips text
const HOLD = 250; // ms until a held Ctrl skips text: it also begins most of the browser's own shortcuts
// index.html names what the page starts with too, so that all of it is asked for at once. tools/check_dist.py compares them.
const TABLES = ['rules', 'items', 'endings', 'album', 'flowchart', 'mentalcare', 'talk', 'battle', 'replays', 'quiz'];
const SCRIPTS = ['rei', 'asuka', 'battle', 'extra']; // of the story. They come behind the page: the title has its own
const $ = (id) => document.getElementById(id);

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
let untilMenu = false; // text is skipped until a menu opens: the button for it was tapped
let beside = ''; // what the buttons beside the picture show
let line = null; // the last one on the stage, for screen readers
let storyless = false; // the story did not come

// --- The story and its language ---------------------------------------------

const parts = ({ script }) => (script === 'ds' ? ['ui', 'ds', 'story', 'quiz'] : ['ui', 'story', 'quiz']);

async function fetchScripts() {
  if (data.scripts.rei) return;
  const [rei, asuka, battle, extra] = await Promise.all(SCRIPTS.map((name) => json(`data/scripts_${name}.json`, { priority: 'low' })));
  Object.assign(data.scripts, { rei: { ...rei, ...extra }, asuka: { ...asuka, ...extra }, battle });
}

/** The story, its scripts and its words, behind the page. When it fails, the player only hears of it once the game waits for it. */
async function fetchStory() {
  storyless = false;
  try {
    await Promise.all([fetchScripts(), texts.need(...parts(store.options))]);
  } catch (error) {
    console.error(error);
    storyless = true;
  }
}

/** The words for a change of the script. When they fail, the game offers to try again where it waits for them. */
async function fetchWords() {
  try {
    await texts.need(...parts(store.options));
    if (data.scripts.rei) storyless = false;
    return true;
  } catch (error) {
    console.error(error);
    storyless = true;
    return false;
  }
}

async function setLanguage(id) {
  await setPageLanguage(id);
  assets.want(BASE); // some have words in them
}

// --- Options and the file of saved games --------------------------------------

function applyOptions() {
  sound.set(store.options, store.options.volume);
}

async function setOption(name, value) {
  store.setOption(name, value);
  applyOptions();
  if (name !== 'script') return;
  notice((await fetchWords()) ? undefined : 'ui:page.failed');
}

function exportSaves() {
  const name = `ayanami-${new Date().toISOString().slice(0, 10)}.json`;
  // A page in an Android app cannot download what it made itself. The app asks where to put the file and writes it.
  const app = globalThis.AyanamiRaisingProjectApp;
  if (app) {
    app.saveFile(name, 'application/json', store.export());
    return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([store.export()], { type: 'application/json' }));
  link.download = name;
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
      await fetchWords();
      if (store.options.language) await setLanguage(store.options.language);
    }
    done(good);
  });
  input.click();
}

/** Full screen, for the settings and for a phone. An iPhone does not have it. A browser only allows it during a click, a tap or a key press. */
const fullscreen = document.fullscreenEnabled ? {
  keep: false, // a phone leaves it by itself for another app or the back gesture. The next touch brings it back, unless the player turned it off
  get on() { return Boolean(document.fullscreenElement); },
  async set(on) {
    this.keep = on && phone;
    if (on === this.on) return;
    try {
      await (on ? document.documentElement.requestFullscreen({ navigationUI: 'hide' }) : document.exitFullscreen());
      if (this.keep) await screen.orientation?.lock?.('landscape').catch(() => {}); // where that is refused, style.css turns the game
      // Otherwise Esc leaves full screen and never reaches the game. Held down, it still does. Only Chrome and Edge have this.
      if (on) await navigator.keyboard?.lock?.(['Escape']);
    } catch (error) {
      console.error(error);
    }
  },
} : null;

// --- Starting -------------------------------------------------------------------

async function prepare() {
  const [languages, manifest, title, ...tables] = await Promise.all([
    page,
    json('assets/manifest.json'),
    json('data/scripts_title.json'),
    ...TABLES.map((name) => json(`data/${name}.json`)),
  ]);
  data.scripts.title = title;
  TABLES.forEach((name, i) => { data[name] = tables[i]; });
  fetchStory();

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
  showGame(true);
  $('beside').hidden = false;
  assets.want(BASE); // the language may be another one since the page came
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
  $('loading').hidden = $('next').hidden = $('beside').hidden = true;
  if (phone) {
    landscape(false);
    fullscreen?.set(false);
  }
  showGame(false);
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
  if (screen && untilMenu) skip(false);
  showBeside(screen);
  $('loading').hidden = waited < SHOW_LOADING;
  if (storyless && engine.view.loading) $('problem').hidden = false;
  else if (!assets.failed) $('problem').hidden = true;
}

/** The buttons for a finger: one does what Escape does, the other skips text. */
function showBeside(screen) {
  const { way } = controls;
  const [out, pass] = [$('out'), $('skip')];
  const id = way === 'back' ? 'ui:page.back' : 'ui:page.menu';
  const now = [id, !way && !engine.pausable, Boolean(screen) || !engine.pausable, engine.hurry, texts.language().id].join();
  if (now === beside) return;
  beside = now;
  out.dataset.text = id;
  out.textContent = texts.text(id);
  out.hidden = !way && !engine.pausable;
  pass.hidden = Boolean(screen) || !engine.pausable;
  pass.setAttribute('aria-pressed', String(engine.hurry));
}

// --- Input ----------------------------------------------------------------------------

const touched = () => { if (engine) lastInput = engine.frame; };
for (const type of ['pointerdown', 'pointermove', 'keydown']) addEventListener(type, touched, { passive: true });

/** Go on with the story, or stop skipping it. */
function press() {
  if (untilMenu) skip(false);
  else engine.press();
}

$('next').addEventListener('click', press);
function play() {
  if (phone) {
    landscape(true);
    fullscreen?.set(true);
  }
  begin();
}
$('out').addEventListener('click', () => back());
$('skip').addEventListener('click', () => skip(!engine.hurry, true));
/** A tap that hit no button. */
function tapped(event) {
  if (!running) return;
  if (engine.screen) controls.beside(event);
  else press();
}
$('main').addEventListener('click', (event) => { // the black beside the picture, where the thumbs are
  if (coarse.matches && event.target === $('main')) tapped(event);
});
$('retry').addEventListener('click', () => {
  $('problem').hidden = true;
  assets.retry();
  if (storyless) fetchStory();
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
  return controls.cancel() || pause();
}

// Android's Back, in the app: it does what Escape does. Where that is nothing, as on the title, the app steps aside.
document.addEventListener('appback', (event) => { if (running && back()) event.preventDefault(); });

function pause() {
  if (!$('problem').hidden || !engine.pause()) return false;
  sound.play('menu', EFFECT.decide);
  return true;
}

const SWIPES = {
  down: () => controls.menu() || pause(),
  left: () => controls.turn(1),
  right: () => controls.turn(-1),
};
gestures($('main'), {
  touch: (event) => { if (running) controls.touch(event); },
  swipe: (way) => running && Boolean(SWIPES[way]?.()),
  /** In the story it skips text until the finger lifts. In a menu it goes back, unless the finger is on a button. */
  hold({ target }) {
    if (!running || $('beside').contains(target)) return false;
    if (engine.screen) return !controls.touched && back();
    if (!engine.pausable) return false;
    skip(true);
    return () => skip(false);
  },
  slow(event) {
    const button = event.target.closest('button');
    if (button) button.click();
    else tapped(event);
  },
});
addEventListener('pointerup', ({ pointerType }) => { // the first moment of a touch at which a browser allows these
  if (!running || pointerType !== 'touch') return;
  if (fullscreen?.keep && !fullscreen.on) fullscreen.set(true);
  if (sound.context.state !== 'running') sound.context.resume(); // a phone call stops it
}, true);

function tell() {
  $('line').lang = line.language;
  $('line').textContent = line.text;
}

/** Skip text from now on, or no longer. `once`: only until a menu opens. */
function skip(on, once = false) {
  untilMenu = on && once;
  if (!engine || engine.hurry === on) return;
  engine.hurry = on;
  if (!on && line) tell();
}

/** Skip text while Ctrl is held. It has to be held in a scene: in a menu it may be a Mac's way to click right. */
function hurry(on) {
  clearTimeout(holding);
  if (on) holding = setTimeout(() => skip(!engine.screen), HOLD);
  else skip(false);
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

prepare().then(() => ready(play), (error) => {
  console.error(error);
  failed();
});

export { controls, engine, stage, store }; // for tools/check_page.mjs and the browser's console
