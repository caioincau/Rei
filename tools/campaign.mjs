// Plays the game without a browser, pressing its real buttons at random, and reports anything that goes wrong.
//   node tools/campaign.mjs [games] [first seed]   whole campaigns of both girls
//   node tools/campaign.mjs endings                every ending by its rules, and its script to the end
//   node tools/campaign.mjs album                  every scene of the album: does it show its picture?
//   node tools/campaign.mjs flowchart              every scene of the flowchart: does it say something and end?
//   node tools/campaign.mjs scripts [seed]         each script on its own, with a made-up past, in both versions
//   node tools/campaign.mjs quiz [levels] [seed]   the quiz, level after level

import { existsSync, readFileSync } from 'node:fs';
import { pastOf } from '../web/js/chartscreen.js';
import { Engine } from '../web/js/engine.js';
import * as texts from '../web/js/i18n.js';
import { Mind } from '../web/js/mentalcare.js';
import { Player } from '../web/js/player.js';
import { quiz } from '../web/js/quiz.js';
import { layout, pictures } from '../web/js/screens.js';
import { OPTIONS as VALUES, Store } from '../web/js/store.js';

const ROOT = new URL('..', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, ROOT)));
globalThis.fetch = async (url) => ({ ok: true, json: async () => read(url) });
globalThis.document ??= { documentElement: {} };

const manifest = read('dist/assets/manifest.json');
const scripts = Object.fromEntries(['rei', 'asuka', 'title', 'battle', 'extra'].map((name) => [name, read(`data/scripts_${name}.json`)]));
export const data = {
  scripts: {
    rei: { ...scripts.rei, ...scripts.extra },
    asuka: { ...scripts.asuka, ...scripts.extra },
    title: scripts.title,
    battle: scripts.battle,
  },
  ...Object.fromEntries(['rules', 'items', 'endings', 'album', 'flowchart', 'mentalcare', 'talk', 'battle', 'quiz', ...(existsSync(new URL('data/replays.json', ROOT)) ? ['replays'] : [])].map((name) => [name, read(`data/${name}.json`)])),
};

/** A random number maker that gives the same numbers for the same seed. */
export function randomFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const missing = new Set();
const pressed = new Set(); // every kind of button that was used, for the report
const check = (name) => {
  if (!name) throw new Error('A file without a name');
  if (!(name in manifest)) missing.add(name);
  return true;
};

export const OPTIONS = Object.fromEntries(Object.entries(VALUES).map(([name, values]) => [name, values[0]]));

function memory() {
  const kept = new Map();
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, String(value)), removeItem: (key) => kept.delete(key) };
}

/** The game with everything it needs, but no screen and no speakers. */
export function setUp({ seed = 1, options = {}, storage = memory() } = {}) {
  const random = randomFrom(seed);
  const playing = {};
  const store = new Store(data, () => storage);
  Object.assign(store.options, options);
  const shown = new Set();
  const sound = {
    play(kind, id) { check(id); playing[kind] = id; },
    playing: (kind) => (['bgm', 'player'].includes(kind) ? playing[kind] : undefined),
    stop(kind) { playing[kind] = undefined; },
    stopAll() { playing.bgm = undefined; },
    time: () => 0,
    fade() {},
    hold() {},
    release() {},
  };
  const assets = { want: (ids) => ids.forEach(check), ready: check, get: (id) => (id in manifest ? manifest[id] : undefined), leave() {} };
  const engine = new Engine(data, {
    options: store.options,
    texts,
    sound,
    assets,
    album: { see: (picture, again) => { shown.add(picture); store.see(picture, again); }, visit: (script) => store.visit(script) },
    mind: new Mind(data, texts),
    pictures,
    movie: (name) => { check(name); return { done: true, stop() {}, pause() {}, resume() {} }; },
    quiz: (player) => quiz(player, store),
  }, { random });
  const game = {
    data, texts, store, engine, languages: [], over: null, idle: () => 0, language: () => 'ja',
    setLanguage() {}, setOption: (name, value) => store.setOption(name, value), exportSaves() {}, importSaves() {},
    player: new Player(sound, assets, () => store.options),
  };
  return { engine, store, game, random, shown };
}

const pick = (random, list) => list[Math.floor(random() * list.length)];
const kindOf = (id) => id.replace(/\d+$/, 'N');

/** How likely a player is to press a button; the others count 1. A campaign must not end in the title or stand still. */
const LIKING = {
  commands: { schedule: 9, title: 0, load: 0, option: 0.2, save: 0.3 },
  schedule: { ok: 6, exit: 0.3 },
  load: { exit: 4 },
  album: { exit: 20 },
  videos: { exit: 20 },
  flowchart: { exit: 40 },
  music: { exit: 10 },
};

/** Press one of the buttons of a menu, or type something first. */
export function pressOne({ engine, game, random }, { likes = {}, words = [] } = {}) {
  const { screen } = engine;
  for (const field of layout(screen, game).fields ?? []) if (field.type === 'text' && words.length && random() < 0.7) field.change(pick(random, words));
  const { buttons } = layout(screen, game);
  const open = buttons.filter(({ disabled }) => !disabled);
  const weight = ({ id }) => likes[`${screen.kind}.${id}`] ?? likes[`${screen.kind}.${kindOf(id)}`] ?? LIKING[screen.kind]?.[id] ?? 1;
  let left = random() * open.reduce((sum, button) => sum + weight(button), 0);
  const button = open.find((one) => (left -= weight(one)) < 0);
  if (!button) throw new Error(`Nothing to press in ${screen.kind}: ${buttons.map(({ id }) => id).join(' ')}`);
  pressed.add(`${screen.kind}${screen.dialog ? '.dialog' : ''}.${kindOf(button.id)}`);
  game.over = button.id;
  button.act();
  return button;
}

/** What the player has to read must be in the light, with every word and every portrait in its place. */
function readable({ view, screen }) {
  const { window, tone, faces, screens } = view;
  if (window.open && window.waiting) {
    if (tone.alpha > 0 && !screens.some(({ kind }) => kind === 'change')) throw new Error('A line in the dark');
    if (/\{\w+\}/.test(window.text)) throw new Error(`Nothing filled in: ${window.text}`);
    for (const { name, x, y } of faces.values()) if (!Number.isFinite(x + y)) throw new Error(`The portrait ${name} has no place`);
  }
  if (screen?.kind === 'commands' && window.open) throw new Error(`A line left over the room: ${window.text}`);
  if (screen && new Set(screens.map(({ kind }) => kind)).size < screens.length) throw new Error(`Open twice: ${screens.map(({ kind }) => kind)}`);
}

/** Go on until `done()`, pressing buttons and the key for the next line. */
export function run(set, done, { limit = 20, choose = pressOne, ...how } = {}) {
  const { engine } = set;
  const until = performance.now() + 1000 * limit;
  let ticks = 0;
  while (!engine.finished && !done()) {
    if (++ticks % 4096 === 0 && performance.now() > until) throw new Error(`Too slow: ${ticks} frames`);
    readable(engine);
    if (engine.screen) choose(set, how);
    else engine.press();
    engine.tick();
  }
  return ticks;
}

const place = (engine, error) => {
  const { state } = engine;
  error.message = `${state?.girl ?? ''} ${state?.month}/${state?.day} ${engine.script}:${engine.line - 1}: ${error.message}`;
  return error;
};

/** A whole campaign: from the choice of the girl to the title. */
export function play(girl, seed, options, how) {
  const set = setUp({ seed, options });
  const { engine } = set;
  const ran = new Set();
  engine.start(girl === 'rei' ? 'aya' : 'asuka', 'main');
  let last = '';
  try {
    const ticks = run(set, () => {
      ran.delete(engine.script);
      ran.add(engine.script);
      if (Number.isNaN(engine.state?.gold)) throw new Error('No money');
      if (engine.screen?.kind === 'commands' && engine.view.tone.alpha > 0) throw new Error('The room is dark');
      last = `${engine.state?.month}/${engine.state?.day}`;
      return engine.scripts === data.scripts.title;
    }, how);
    const ending = [...ran].filter((name) => /^(scr_d[as]\d|pc_d)/.test(name));
    return { girl, seed, ticks, last, ending, seen: set.shown, ran, state: engine.state, store: set.store };
  } catch (error) {
    throw place(engine, error);
  }
}

// --- The runs -----------------------------------------------------------------------

let failed = 0;
const fail = (error) => {
  failed++;
  console.log(error.stack ? error.stack.split('\n').slice(0, 5).join('\n') : error);
};
const WORDS = ['テスト', 'ペンペン', '大学生', 'ネルフ', '本', 'ラーメン', '音楽', '海'];

function campaigns(games, from) {
  const scriptsRun = new Set();
  for (let seed = from; seed < from + games; seed++) {
    for (const girl of ['rei', 'asuka']) {
      const random = randomFrom(seed * 7919);
      const options = Object.fromEntries(Object.entries(VALUES).map(([name, values]) => [name, pick(random, values)]));
      // Each player has things they like to do; that takes them to other events and endings.
      const favourites = Object.fromEntries(Array.from({ length: 3 }, () => [`schedule.activity${Math.floor(random() * 24)}`, 12]));
      try {
        const { ticks, last, ending, seen, ran, state, store } = play(girl, seed, options, { likes: favourites, words: WORDS });
        ran.forEach((name) => scriptsRun.add(`${girl} ${name}`));
        console.log(`${girl} ${seed}: ended ${last} with ${ending.join(' ') || 'no ending'}, ${ran.size} scripts, ${seen.size} pictures, ${state?.words.length} words, ${state?.gold} yen, ${store.saves().filter(Boolean).length} saves, ${Math.round(ticks / 3600)} min`);
      } catch (error) {
        fail(error);
      }
    }
  }
  const total = Object.keys(data.scripts.rei).length + Object.keys(data.scripts.asuka).length;
  console.log(`${scriptsRun.size} of ${total} scripts ran.`);
}

const FINALE = { rei: 'scr_ea061', asuka: 'scr_es083' };
const ENDING = 0x90;

/** Stats that lead to a wanted ending, found by trying. */
function statsFor(state, wantedEnding, find, random) {
  const amounts = [0, 0, 60, 120, 160, 190, 210, 250, 310, 350, 420];
  const usual = [...state.stats];
  for (let tries = 0; tries < 60000; tries++) {
    const base = pick(random, amounts);
    state.stats = usual.map((_, n) => Math.min(state.most(n), random() < 0.5 ? base : pick(random, amounts)));
    if (random() < 0.7) state.stats[12] = 0;
    if (find() === wantedEnding) return true;
  }
  return false;
}

function endings() {
  const pc = data.endings.pc.rules;
  const pcAll = new Set([...pc.rows.map(({ ending }) => ending), ...Object.values(pc.highest).flat()]);
  const lists = [
    ...['rei', 'asuka'].map((girl) => ({ girl, voices: 'ps2', all: [...new Set(data.endings[girl].rules.map(({ ending }) => ending))] })),
    { girl: 'rei', voices: 'pc', all: [...pcAll] },
  ];
  for (const { girl, voices, all } of lists) {
    const reached = [];
    const never = [];
    for (const ending of all) {
      const set = setUp({ seed: 5, options: { voices } });
      const { engine, random } = set;
      try {
        engine.start(girl === 'rei' ? 'aya' : 'asuka', FINALE[girl]);
        const { state } = engine;
        const flags = [...new Set(data.rules.moods.flatMap(({ flag }) => (flag ? [flag[girl]] : [])))];
        const find = voices === 'pc' ? () => state.pcEnding() : () => state.ending();
        let found = statsFor(state, ending, find, random);
        if (!found) {
          for (const flag of flags) state.flags[flag] = 1;
          found = statsFor(state, ending, find, random);
        }
        if (!found) {
          never.push(ending);
          continue;
        }
        engine.line = engine.code.findIndex(([opcode]) => opcode === ENDING);
        const ran = new Set();
        run(set, () => { ran.add(engine.script); return engine.scripts === data.scripts.title; });
        const played = [...ran].filter((name) => /^(scr_d[as]\d|pc_d)/.test(name)); // a scene about the two of them may follow
        const right = typeof ending === 'string' ? ending : data.endings[girl].scripts[ending - 1];
        if (played[0] !== right || played.length > 2) throw new Error(`Ending ${ending} should play ${right}, played ${played.join(' ') || 'none'}`);
        reached.push(ending);
      } catch (error) {
        fail(place(engine, error));
      }
    }
    console.log(`${girl}, ${voices} rules: ${reached.length} of ${all.length} endings reached and played to the end${never.length ? `; no stats found for ${never.join(' ')}` : ''}`);
  }
}

function album() {
  for (const [list, entries] of Object.entries(data.album)) {
    const girl = list.startsWith('asuka') ? 'asuka' : 'rei';
    const without = [];
    let good = 0;
    for (const { picture, script, movie } of entries) {
      const when = data.replays[picture];
      if (movie || !script) continue;
      let shows = false;
      for (let seed = 1; seed <= 10 && !shows; seed++) {
        const set = setUp({ seed });
        const { engine } = set;
        try {
          const state = engine.newState(girl);
          state.set(when ?? {});
          engine.replay(state, script, when?.from);
          run(set, () => false, { limit: 8 });
          shows = !picture || set.shown.has(picture);
        } catch (error) {
          fail(place(engine, error));
          break;
        }
      }
      if (shows) good++;
      else without.push(`${script}:${picture}${when === null ? ' (no button)' : ''}`);
    }
    console.log(`${list}: ${good} scenes show their picture; ${without.length} do not: ${without.join(' ')}`);
  }
}

/** With the day and the past the flowchart gives them, and always: many have chances of their own. */
function flowchart() {
  const TIMES = 5;
  for (const [girl, pages] of Object.entries(data.flowchart)) {
    const scenes = new Map(pages.flatMap(({ scenes: all, groups }) => all ?? groups.flatMap((group) => group.scenes)).map((scene) => [scene.script, scene]));
    for (const [script, scene] of scenes) {
      for (let seed = 1; seed <= TIMES; seed++) {
        const set = setUp({ seed });
        const { engine } = set;
        const when = pastOf(data, scene);
        let lines = 0;
        let last = '';
        try {
          const state = engine.newState(girl);
          state.set(when);
          engine.replay(state, script, when.from);
          run(set, () => {
            const { text } = engine.view.window;
            if (text && text !== last) lines++;
            last = text;
            return false;
          }, { limit: 12, words: WORDS });
          if (lines < 2) throw new Error(`${script} says nothing`);
          if (set.store.hasPlayed(script)) throw new Error(`${script} counts as seen after a replay`);
        } catch (error) {
          fail(place(engine, error));
          break;
        }
      }
    }
    console.log(`${girl}: ${scenes.size} scenes of the flowchart played ${TIMES} times`);
  }
}

function everyScript(first) {
  const LONG = 30000; // frames; a past that cannot happen may lock a scene in a loop
  let played = 0;
  const long = new Set();
  for (const girl of ['rei', 'asuka']) {
    for (const script of Object.keys(data.scripts[girl])) {
      if (script in scripts.extra && script.startsWith('scr_ds') !== (girl === 'asuka')) continue; // the other one's
      for (const version of ['ps2', 'ds']) {
        const seed = first + played++;
        const set = setUp({ seed, options: { script: version, battle: version, voices: seed % 2 ? 'pc' : 'ps2' } });
        const { engine, random } = set;
        const state = engine.newState(girl);
        state.set({
          stats: Object.fromEntries(Array.from({ length: 23 }, (_, n) => [n, Math.floor(random() * 420)])),
          flags: Object.fromEntries(Array.from({ length: 260 }, (_, n) => [n, random() < 0.3 ? 1 : 0])),
          outfit: Number(pick(random, Object.keys(data.rules[girl].outfits))),
          date: [1 + Math.floor(random() * 12), 1 + Math.floor(random() * 28)],
        });
        state.gold = 50000;
        engine.replay(state, script);
        let ticks = 0;
        try {
          run(set, () => ++ticks > LONG, { words: WORDS });
        } catch (error) {
          fail(place(engine, error));
        }
        if (ticks > LONG) long.add(`${girl}:${script}`);
      }
    }
  }
  console.log(`${played} scripts played, ${long.size} stopped after ${LONG} frames: ${[...long].join(' ')}`);
}

function quizzes(levels, seed) {
  const storage = memory();
  const set = setUp({ seed, storage });
  const { engine, store, game, random } = set;
  store.save(3, engine.newState('rei'));
  store.saveQuiz({ level: 0, cleared: 0, failed: 0, left: 0, people: {} });
  const seen = { choice: 0, order: 0, won: 0, lost: 0, prize: 0 };
  const rounds = new Set();
  const clever = [0.85, 0.5, 0.15][seed % 3];
  let results = null;
  engine.start('title', 'main');
  /** Good, middling and poor players by the seed. They try every other button as well now and then. */
  const choose = (all, how) => {
    const { screen } = engine;
    if (screen.kind === 'quizplay' && !screen.dialog) {
      const { drawn: { round, order }, part, row } = screen;
      if (screen.left < 0 || screen.solved.filter(Boolean).length >= screen.level.right) throw new Error('The level should be over');
      if (part === 'question' && random() < clever) {
        rounds.add(round);
        seen[order ? 'order' : 'choice']++;
        const { buttons } = layout(screen, game);
        const next = order && row.length === 4 ? buttons.find(({ id }) => id === 'decide') : buttons.find(({ choice }) => choice === (order ? row.length : 0));
        return next.act();
      }
      if (random() < 0.98) for (let i = 0; i < 60 && engine.screen === screen; i++) engine.tick(); // thinking takes time
      if (engine.screen !== screen) return null;
    }
    if (screen.kind === 'quizresult' && results !== screen) {
      results = screen;
      seen[screen.won ? 'won' : 'lost']++;
    }
    if (screen.kind === 'prize' && !screen.dialog) seen.prize++;
    return pressOne(all, how);
  };
  const before = store.load(3).gold;
  try {
    run(set, () => seen.won + seen.lost >= levels && engine.screen?.kind === 'title', {
      limit: 45, choose,
      likes: {
        'title.quiz': 1, ...Object.fromEntries(['new', 'load', 'album', 'option'].map((id) => [`title.${id}`, 0])),
        'quiztitle.start': 20, 'quiztitle.reset': 0, 'quiztitle.help': 0.3, 'quizgenre.go': 20, 'quizplay.back': 0.1, 'quizplay.pass': 0.3,
      },
    });
  } catch (error) {
    fail(place(engine, error));
  }
  const { level, cleared, failed: lost, people } = store.quiz;
  console.log(`quiz: ${JSON.stringify(seen)}, ${rounds.size} rounds seen, now at level ${level + 1}, record ${cleared} cleared and ${lost} failed, ${Object.keys(people).length} people, ${store.load(3).gold - before} yen won`);
  if (cleared !== seen.won || lost !== seen.lost) fail(new Error('The record does not say what happened'));
  if (!new Store(data, () => storage).quiz) fail(new Error('The record cannot be read back'));
}

if (process.argv[1].endsWith('campaign.mjs')) {
  const [what = '4', ...more] = process.argv.slice(2);
  await texts.start('ja');
  await texts.need('ui', 'story', 'ds', 'quiz');
  if (what === 'endings') endings();
  else if (what === 'album') album();
  else if (what === 'flowchart') flowchart();
  else if (what === 'scripts') everyScript(Number(more[0] ?? 1));
  else if (what === 'quiz') quizzes(Number(more[0] ?? 40), Number(more[1] ?? 1));
  else campaigns(Number(what), Number(more[0] ?? 1));
  console.log(`${failed} failed. ${missing.size} assets missing: ${[...missing].slice(0, 20).join(' ')}`);
  if (more.includes('-v')) console.log([...pressed].sort().join(' '));
  process.exitCode = failed || missing.size ? 1 : 0;
}
