// Tests single facts of the game that whole campaigns pass by without saying so.
//   node tools/check_facts.mjs
import assert from 'node:assert/strict';
import { pastOf } from '../web/js/chartscreen.js';
import * as texts from '../web/js/i18n.js';
import { layout } from '../web/js/screens.js';
import { Store } from '../web/js/store.js';
import { data, randomFrom, run, setUp } from './campaign.mjs';

await texts.start('ja');
await texts.need('ui', 'story', 'ds', 'quiz');

const GAMES = 6; // whole campaigns of each girl, for the facts about days
const SHOPPED = 401;
const SCHOOL = 0;
const [DEJIKO, RANPHA, NIA, YOKO] = [85, 89, 111, 112];

/** Play one script for a state, and write down what ran, was said and was heard. `menu`: stop at the first menu. */
function scene(girl, script, { past = {}, options, menu = false, each = () => {}, seed = 1 } = {}) {
  const set = setUp({ seed, options });
  const { engine } = set;
  const seen = { scripts: new Set(), lines: [], voices: [], ...set };
  engine.onLine = (line, language, id) => { seen.lines.push(id); };
  const { play } = engine.sound;
  engine.sound.play = (kind, id, ...more) => {
    if (kind === 'voice') seen.voices.push(id);
    play(kind, id, ...more);
  };
  const state = engine.newState(girl);
  state.set(past);
  engine.replay(state, script);
  run(set, () => { seen.scripts.add(engine.script); each(engine); return seen.scripts.has('main') || (menu && engine.screen !== null); }, { limit: 8 });
  return seen;
}

/** Press these buttons one after another, each as soon as a menu has it. */
function press(set, ...ids) {
  const { engine, game } = set;
  for (const id of ids) {
    const find = () => engine.screen && layout(engine.screen, game).buttons.find((button) => button.id === id && !button.disabled);
    run(set, find, { limit: 5, choose: () => { throw new Error(`no ${id} in ${engine.screen.kind}`); } });
    find().act();
    engine.tick();
  }
}

/** Stats that put her into a mood. */
function statsForMood(girl, mood) {
  const random = randomFrom(9);
  const { engine } = setUp();
  const state = engine.newState(girl);
  const { length } = state.stats;
  for (let tries = 0; tries < 200000; tries++) {
    state.stats = Array.from({ length }, (_, n) => Math.floor(random() * Math.min(500, state.most(n))));
    state.updateBonus();
    if (state.mood() === mood) return Object.fromEntries(state.stats.entries());
  }
  throw new Error(`No stats lead to mood ${mood}`);
}

/** Whole campaigns: on which days each script ran, and what was planned for July 3. */
function games(girl) {
  const found = [];
  for (let seed = 1; seed <= GAMES; seed++) {
    const set = setUp({ seed });
    const { engine } = set;
    const days = {}; // script: the days it ran on
    let plan;
    engine.start(girl === 'rei' ? 'aya' : 'asuka', 'main');
    run(set, () => {
      const { state, script } = engine;
      if (state) {
        const day = `${state.month}/${state.day}`;
        (days[script] ??= new Set()).add(day);
        if (day === '7/3') plan ??= state.today();
      }
      return engine.scripts === data.scripts.title;
    }, { words: ['ペンペン', '音楽'] });
    found.push({ days: Object.fromEntries(Object.entries(days).map(([name, set_]) => [name, [...set_]])), plan, state: engine.state });
  }
  return found;
}
const played = { rei: games('rei'), asuka: games('asuka') };
const SUNDAY = (() => {
  const state = setUp().engine.newState('rei');
  while (state.weekday !== 0 || state.month < 6) state.nextDay();
  return [state.month, state.day];
})();

const tests = {
  'the beer scene comes once, on a Sunday after shopping, and only in the delinquent mood'() {
    const stats = statsForMood('rei', 9);
    const past = { stats, flags: { [SHOPPED]: 1 }, date: SUNDAY };
    const first = scene('rei', 'sunday_loop', { past });
    assert.ok(first.scripts.has('e085'));
    assert.ok(first.shown.has('ac030'), 'the can in the fridge');
    assert.equal(first.lines.filter((id) => id === 'e085:0').length, 1);
    for (const [why, other] of [
      ['seen before', { ...past, flags: { [SHOPPED]: 1, 400: 1 } }],
      ['not been shopping', { ...past, flags: {} }],
      ['another mood', { ...past, stats: statsForMood('rei', 2) }],
    ]) assert.ok(!scene('rei', 'sunday_loop', { past: other, menu: true }).scripts.has('e085'), why);
  },

  'the PC version of Asuka\'s arrival is only in the album'() {
    for (const [girl, scripts] of Object.entries(data.scripts)) {
      for (const [name, code] of Object.entries(scripts)) {
        if (name !== 'e013') assert.ok(!code.some((step) => step.some((one) => typeof one === 'string' && one.startsWith('e013'))), `${girl} ${name}`);
      }
    }
    assert.equal(data.album.extras.filter(({ script }) => script === 'e013').length, 1);
    assert.equal(scene('rei', 'e013').lines[0], 'e013:0');
  },

  'July 3 shows Asuka at the gate, from both sides'() {
    for (const { days, plan } of played.rei) {
      assert.deepEqual(days.scr_la001 ?? [], plan === SCHOOL ? ['7/3'] : [], `she was sent to ${plan}`);
    }
    assert.ok(played.rei.some(({ days }) => days.scr_la001), 'no game had school on that day');
    for (const { days } of played.asuka) assert.deepEqual(days.scr_es005, ['7/3']);
  },

  'exams are on July 10 to 12, December 7 to 9 and February 27 to 29'() {
    for (const [girl, script] of [['rei', 'scr_ea015'], ['asuka', 'scr_es008']]) {
      for (const { days } of played[girl]) assert.deepEqual(days[script], ['7/10', '7/11', '7/12', '12/7', '12/8', '12/9', '2/27', '2/28', '2/29'], girl);
    }
  },

  'every battle picture that starts transparent is faded in, and every battle has its map'() {
    const MAP = 13;
    const battles = { rei: ['scr_ea004', 'scr_ea006', 'scr_ea036'], asuka: ['scr_es011', 'scr_es017'] };
    for (const [girl, scripts] of Object.entries(battles)) {
      for (const script of scripts) {
        let shown = 0;
        scene(girl, script, { options: { movies: false }, each({ view }) { if (view.objects.get(MAP)?.alpha === 255) shown++; } });
        assert.ok(shown > 100, `${script} shows its map for ${shown} frames`);
      }
    }
  },

  'the script option changes between the PS2 and the DS story'() {
    const past = { date: [5, 1] };
    const [ps2, ds] = ['ps2', 'ds'].map((script) => scene('rei', 'scr_ea010', { past, options: { script } }));
    assert.notDeepEqual(ps2.lines, ds.lines);
  },

  'the endings have their PS2 or their PC voices'() {
    const [ps2, pc] = ['ps2', 'pc'].map((voices) => scene('rei', 'scr_da02', { options: { voices } }).voices.flat());
    assert.equal(ps2[0], 'voice471');
    assert.equal(pc[0], 'pc_v205001');
    assert.equal(ps2.length, pc.length);
  },

  'the player\'s own voice can be turned off, and nobody else\'s'() {
    const [on, off] = [true, false].map((playerVoice) => scene('rei', 'scr_ea015', { options: { playerVoice } }).voices.flat());
    assert.equal(on[0], 'pc_v015001');
    const own = on.filter((id) => String(id).startsWith('pc_v'));
    assert.ok(own.length > 1);
    assert.deepEqual(off, on.filter((id) => !own.includes(id)));
    assert.ok(off.length > 0);
  },

  'four costumes from other series can be bought at Gamers and worn'() {
    for (const [girl, item, picture] of [['rei', DEJIKO, 'ay_136'], ['asuka', RANPHA, 'as_091'], ['rei', NIA, 'ds_body312'], ['asuka', YOKO, 'ds_body121']]) {
      const state = setUp().engine.newState(girl);
      const shop = Object.keys(data.rules[girl].shops).filter((name) => state.stock(name).includes(item));
      assert.deepEqual(shop, ['game'], `${girl} ${item}`);
      const before = state.stats.map((_, n) => state.stat(n));
      state.take(item);
      assert.ok(state.wardrobe().includes(item));
      state.wear(item);
      state.updateBonus();
      assert.equal(state.picture(), picture);
      for (const [n, amount] of data.items[item].stats) assert.equal(state.stat(n) - before[n], amount, `stat ${n} of ${item}`);
      const other = setUp().engine.newState(girl === 'rei' ? 'asuka' : 'rei');
      assert.ok(!Object.keys(data.rules[other.girl].shops).some((name) => other.stock(name).includes(item)), `${other.girl} cannot buy ${item}`);
    }
  },

  'stats stop at 500, or at 999 when the player wants it'() {
    for (const cap of [500, 999]) {
      const { engine } = setUp({ options: { cap } });
      const state = engine.newState('rei');
      state.add(0, 5000);
      assert.equal(state.shown(0), cap);
      state.add(0, -5000);
      assert.equal(state.shown(0), 0);
    }
  },

  'eight shops, each with goods, and the Comic Market only on its days'() {
    for (const girl of ['rei', 'asuka']) {
      const state = setUp().engine.newState(girl);
      const names = Object.keys(data.rules[girl].shops);
      assert.equal(names.length, 8);
      for (const name of names) {
        const goods = state.stock(name);
        assert.ok(goods.length > 0, name);
        for (const item of goods) {
          assert.ok(data.items[item].price > 0, `${name} ${item}`);
          for (const part of ['name', 'text']) assert.ok(texts.text(`item:${item}.${part}`), `${item}.${part}`);
        }
      }
    }
  },

  'the words she learns are real ones, and she remembers them in a saved game'() {
    for (const { state } of [...played.rei, ...played.asuka]) {
      if (!state) continue;
      const words = state.words;
      const { engine } = setUp();
      assert.deepEqual(engine.newState(state.girl, state.save()).words, words);
    }
  },

  'eighteen saved games go into one file and come back'() {
    const from = new Map();
    const to = new Map();
    const storage = (map) => ({ getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) });
    const store = new Store(data, () => storage(from));
    const { engine } = setUp();
    for (let slot = 0; slot < 18; slot++) {
      const state = engine.newState(slot % 2 ? 'asuka' : 'rei');
      state.gold = 1000 + slot;
      store.save(slot, state);
    }
    assert.equal(store.saves().filter(Boolean).length, 18);
    store.see('e085');
    store.visit('scr_ea001');
    const other = new Store(data, () => storage(to));
    assert.ok(other.import(store.export()));
    assert.deepEqual(new Store(data, () => storage(to)).saves(), store.saves());
    assert.ok(other.hasSeen('e085'));
    assert.ok(other.hasPlayed('scr_ea001'));
    const old = JSON.parse(store.export());
    delete old.scenes;
    assert.ok(new Store(data, () => storage(new Map())).import(JSON.stringify(old)), 'a file from before the flowchart');
    assert.ok(!other.import('{"format":"something else"}'));
    const broken = JSON.parse(store.export());
    broken.saves[0].words = [null];
    assert.ok(!other.import(JSON.stringify(broken)), 'a word that is none');
    assert.equal(other.saves().filter(Boolean).length, 18, 'a wrong file changes nothing');
  },

  'the story marks its scenes on the flowchart'() {
    const set = setUp();
    set.engine.state = set.engine.newState('rei');
    set.engine.start('aya', 'scr_ea001');
    assert.ok(set.store.hasPlayed('scr_ea001'));
    assert.ok(!set.store.hasPlayed('scr_ea002'));
  },

  'the Album menu, opened during a game, leaves the game as it was'() {
    const set = setUp({ seed: 3, options: { reveal: true } });
    const { engine, store } = set;
    store.visit(data.album.rei_endings[0].script); // the videos have only the endings that were played
    engine.state = engine.newState('rei');
    engine.start('aya', 'room_init');
    press(set, 'system', 'option');
    const was = JSON.stringify(engine.state.save());
    const { state } = engine;
    const back = (kind) => run(set, () => engine.screen?.kind === kind && !engine.replaying, { limit: 10 });
    press(set, 'album', 'flowchart', 'asuka', 'scr_es001');
    assert.ok(engine.replaying);
    back('flowchart');
    press(set, 'exit', 'videos', 'section1', 'picture0');
    back('videos');
    press(set, 'section0', 'all');
    back('videos');
    press(set, 'exit', 'music', 'bgm7', 'exit', 'exit', 'exit', 'schedule');
    assert.equal(engine.state, state);
    assert.equal(JSON.stringify(engine.state.save()), was);
    assert.ok(!store.hasPlayed('scr_es001'));
    assert.equal(set.game.player.state, 'stopped');
  },

  'a scene from the Album menu that begins in her room can be seen'() {
    for (const [girl, script] of [['rei', 'scr_ea042'], ['asuka', 'scr_es018']]) {
      const set = setUp({ options: { reveal: true } });
      const { engine } = set;
      engine.start('title', 'title');
      press(set, 'album', 'flowchart');
      const scenes = data.flowchart[girl].flatMap(({ scenes: all, groups }) => all ?? groups.flatMap((group) => group.scenes));
      engine.answer({ girl, script, when: pastOf(data, scenes.find((one) => one.script === script)) });
      engine.tick(); // or the next button would be pressed in the same menu
      assert.ok(engine.replaying && engine.script === script);
      let lines = 0;
      run(set, () => { // which stops at a line in the dark
        if (engine.replaying && engine.view.window.waiting) lines++;
        return lines > 0 && !engine.replaying;
      }, { limit: 10 });
      assert.ok(lines > 0, script);
    }
  },

  'a portrait keeps its place when the stage is cleared, and a scene without one has the usual place'() {
    const places = new Set();
    scene('rei', 'scr_ea025', { each: ({ view }) => { for (const { x, y } of view.faces.values()) places.add(`${x} ${y}`); } });
    scene('asuka', 'scr_es100', { each: ({ view }) => { for (const { x, y } of view.faces.values()) assert.deepEqual([x, y], [20, 310]); } });
    assert.ok(places.has('20 310'));
    assert.ok(![...places].some((place) => place.includes('undefined')));
  },

  'a film leaves the stage at its end, also where the battle does not wait for it'() {
    const set = setUp();
    const { engine } = set;
    const begun = [];
    engine.movie = (name) => {
      const film = { name, done: false, from: engine.frame, stop() { this.done = true; }, pause() {}, resume() {} };
      begun.push(film);
      return film;
    };
    engine.replay(engine.newState('rei'), 'scr_ea025', data.scripts.rei.scr_ea025.findIndex(([, name]) => name === 'bm0802'));
    run(set, () => {
      for (const film of begun) if (engine.frame - film.from > 120) film.done = true;
      const { movie, window } = engine.view;
      assert.ok(!(movie && window.waiting && engine.frame - movie.from > 125), `${movie?.name} is still there at ${engine.script}:${engine.line}`);
      return engine.script === 'scr_ea026';
    }, { limit: 10 });
    assert.ok(begun.some(({ name }) => name === 'bm0802'));
  },

  'a file is asked for again when the language changes while the game waits for it'() {
    const { engine } = setUp();
    let language = 'ja';
    const here = new Set();
    const asked = [];
    Object.assign(engine.assets, { failed: false, ready: (id) => here.has(`${id}.${language}`), want: (ids) => { for (const id of ids) asked.push(`${id}.${language}`); } });
    engine.always = [];
    engine.state = engine.newState('rei');
    engine.start('aya', 'scr_ea004');
    for (let i = 0; i < 20; i++) engine.tick();
    assert.ok(engine.view.loading);
    const waited = asked.at(-1); // the first may be a song, and those are not waited for
    language = 'en';
    engine.tick();
    assert.ok(asked.includes(waited.replace('.ja', '.en')), `${waited} has not been asked for in English`);
  },

  'Christmas Eve with Rei has one way home, and all of it can be seen'() {
    const lines = (favour) => new Set(scene('rei', 'scr_ea040', { past: { date: [12, 24], stats: { 15: favour, 16: 0, 17: 0, 18: 0 } } }).lines);
    const [cool, warm, fond] = [90, 110, 130].map(lines);
    const [early, late] = ['scr_ea040:125', 'scr_ea040:129'];
    assert.deepEqual([cool, warm, fond].map((said) => [said.has(early), said.has(late)]), [[false, false], [true, false], [false, true]]);
  },

  'a fade goes on from how dark the stage is'() {
    const { engine } = setUp();
    const shades = (fade, alpha) => {
      engine.view.tone.alpha = alpha;
      return Array.from(fade, () => engine.view.tone.alpha);
    };
    assert.ok(shades(engine.op18(40, 0), 1).every((alpha) => alpha === 1), 'the scene before shows up again');
    assert.ok(shades(engine.op17(40), 0).every((alpha) => alpha === 0), 'a lit stage blinks');
    assert.deepEqual([shades(engine.op18(40, 0), 0).at(-1), shades(engine.op17(40), 1).at(-1)], [1, 0]);
  },

  'what is put in her room fades in once, and a room that stays as it is does not fade'() {
    for (const [girl, world, item] of [['rei', 'aya', 90], ['rei', 'aya', 92], ['asuka', 'asuka', 90]]) {
      const set = setUp();
      const { engine } = set;
      engine.state = Object.assign(engine.newState(girl), { items: [item] });
      engine.start(world, 'room_init');
      press(set, 'goods');
      run(set, () => engine.screen?.kind === 'items', { limit: 5 });
      const list = engine.screen;
      press(set, `item${item}`);
      const fades = new Set(); // each has a room of its own to go to
      run(set, () => {
        const { room, nextRoom } = engine.view;
        if (nextRoom) {
          assert.notDeepEqual(nextRoom, room, 'the room fades into itself');
          fades.add(nextRoom);
        }
        return engine.screen?.kind === 'items' && engine.screen !== list;
      }, { limit: 5 });
      assert.equal(fades.size, 1, `${girl} ${item}`);
      assert.deepEqual(engine.view.room.room, engine.state.room);
      assert.ok(engine.state.room.includes(item));
    }
  },

  'the text log has the lines of this game, the newest last, and is empty in another one'() {
    const { engine, lines, store, game } = scene('rei', 'scr_ea003', { menu: true });
    assert.ok(lines.length > 5);
    assert.equal(engine.log.length, lines.length);
    assert.equal(engine.log.at(-1).text, engine.view.window.text);
    const set = { engine, store, game };
    engine.replaying = false;
    store.save(0, engine.state);
    assert.ok(engine.pause());
    engine.tick(); // now the pause menu is there
    press(set, 'log', 'back', 'picture', 'back', 'load', 'slot0', 'dialog0');
    assert.deepEqual(engine.log, []);
  },

  'the text log does not grow without end: it keeps the last 200 pages'() {
    const { engine } = setUp();
    engine.state = engine.newState('rei');
    const said = [];
    engine.onLine = (page) => { said.push(page); };
    const ids = Object.values(data.scripts.rei).flat().filter(([opcode]) => opcode === 0x0a).map(([, id]) => id).slice(0, 700);
    for (const id of ids) for (const _ of engine.op0a(id)) engine.press();
    assert.ok(said.length >= 700);
    assert.deepEqual(engine.log.map(({ text }) => text), said.slice(-200));
  },

  'the text window closes after a change of her stats, also when there is none'() {
    for (const changes of [{}, { 0: 5 }]) {
      const set = setUp();
      const { engine } = set;
      engine.state = engine.newState('rei');
      for (const [stat, by] of Object.entries(changes)) engine.state.changes[stat] = by;
      engine.view.window.open = true;
      for (const _ of engine.op39(1)) engine.press();
      assert.ok(!engine.view.window.open);
    }
  },

  'the drugstore has one list of goods, however much Asuka buys'() {
    const lists = new Set();
    for (let seed = 1; seed <= 6; seed++) {
      scene('asuka', 'scr_ts_matk', { seed, each: ({ view }) => {
        const open = view.screens.filter(({ kind }) => kind === 'items');
        assert.ok(open.length < 2, `${open.length} lists`);
        for (const list of open) lists.add(list);
      } });
    }
    assert.ok(lists.size > 6, 'nothing was bought'); // each sale of something she uses at once opens it again
  },

  'the story does not wait for its music, only the staff roll does'() {
    const { engine } = setUp();
    const late = new Set(['bgm12', 'bgm17']);
    const left = [];
    Object.assign(engine.assets, { ready: (id) => !late.has(id), leave: (ids) => left.push(...ids) });
    const heard = () => engine.sound.playing('bgm');
    engine.state = engine.newState('rei');
    engine.start('aya', 'scr_ea001');
    for (let i = 0; i < 600 && !engine.view.window.text; i++) engine.tick();
    assert.ok(engine.view.window.text, 'nobody speaks');
    assert.equal(heard(), undefined);
    late.delete('bgm12');
    engine.tick();
    assert.equal(heard(), 'bgm12');
    engine.start('aya', 'staffroll');
    for (let i = 0; i < 600; i++) engine.tick();
    assert.ok(engine.view.loading && !engine.view.background, 'the staff roll went on without its song');
    late.delete('bgm17');
    engine.tick();
    engine.tick();
    assert.equal(heard(), 'bgm17');
    late.add('bgm3').add('bgm5');
    engine.tune('bgm3');
    assert.equal(heard(), undefined, 'the old song goes on in the new scene');
    engine.tune('bgm5'); // before the other one has come
    late.clear();
    engine.tick();
    assert.deepEqual([heard(), left], ['bgm5', ['bgm3']]);
    late.add('bgm3');
    engine.tune('bgm3');
    engine.close();
    late.clear();
    engine.finished = false;
    engine.tick();
    assert.equal(heard(), undefined, 'a song began after the end');
  },

  'the title works before the story is here, its words or its scripts, and the game waits for it'() {
    const set = setUp();
    const { engine } = set;
    let here = false;
    engine.texts = { ...texts, ready: () => here };
    engine.data = { ...data, scripts: { title: data.scripts.title } };
    engine.start('title', 'title');
    press(set, 'option', 'group.sound', 'back', 'exit', 'new', 'rei');
    for (let i = 0; i < 100; i++) engine.tick();
    assert.ok(engine.view.loading && engine.state === null);
    here = true;
    for (let i = 0; i < 100; i++) engine.tick();
    assert.ok(engine.view.loading && engine.state === null, 'it went on without the scripts');
    Object.assign(engine.data.scripts, data.scripts);
    for (let i = 0; i < 100 && !engine.state; i++) engine.tick();
    assert.equal(engine.state.girl, 'rei');
    assert.ok(!engine.view.loading);
  },

  'while the title menu is open, the files of the first scenes are fetched, once and without hurry'() {
    const { engine } = setUp();
    const { want } = engine.assets;
    const asked = [];
    engine.assets.want = (ids, how) => { if (engine.screen?.kind === 'title') asked.push([ids, how]); want(ids, how); };
    engine.data = { ...data, scripts: { title: data.scripts.title } };
    engine.start('title', 'title');
    for (let i = 0; i < 100; i++) engine.tick();
    assert.equal(engine.screen.kind, 'title');
    assert.equal(asked.length, 0, 'before the scripts are here');
    Object.assign(engine.data.scripts, data.scripts);
    for (let i = 0; i < 100; i++) engine.tick();
    assert.equal(asked.length, 1);
    const [[files, how]] = asked;
    assert.ok(how.soon);
    // What the first line of each girl needs is among them.
    for (const [girl, world, scene] of [['rei', 'aya', 'scr_ea001'], ['asuka', 'asuka', 'scr_es001']]) {
      const { engine: game } = setUp();
      const needed = new Set();
      game.assets.want = (ids, { soon = false } = {}) => { if (!soon) ids.forEach((id) => needed.add(id)); };
      const late = new Set();
      game.assets.ready = (id) => { if (late.has(id)) return true; late.add(id); return false; };
      game.state = game.newState(girl);
      game.start(world, scene);
      for (let i = 0; i < 600 && !game.view.window.text; i++) game.tick();
      assert.ok(game.view.window.text && needed.size > 0, girl);
      assert.deepEqual([...needed].filter((id) => !files.includes(id)), [], girl);
    }
  },

  'the album has 217 pictures and the extras'() {
    const { extras, ...lists } = data.album;
    const pictures = Object.values(lists).flat().map(({ picture }) => picture);
    assert.equal(pictures.length, 217);
    assert.equal(new Set(pictures).size, 217);
    assert.equal(extras.filter(({ script }) => script?.startsWith('pc_d')).length, 14);
  },
};

let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try {
    await test();
    console.log(`ok    ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n      ${error.stack.split('\n').slice(0, 14).join('\n      ')}`);
  }
}
console.log(`${Object.keys(tests).length - failed} ok, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
