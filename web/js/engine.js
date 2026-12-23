// The game: runs the compiled scripts with one girl's state. Every handler is a generator, and each `yield`
// waits one frame at 60 a second. What the instructions do is in notes/ps2_opcode_meanings.md.
//
// It draws nothing itself. `view` says what is on the stage, and `view.screens` which menus are open: the
// last one that is `active` waits for `answer`. screens.js turns a menu into buttons and a picture.

import { NONE, State } from './state.js';

const FRAMES_PER_STEP = 3; // of typing
const FADE = 40;
const GLANCE = 30; // frames each page stays while the player hurries
const NO_GIRL = [0xffff, -1];
const LOOK_AHEAD = { script: 70, called: 25, choice: 12, again: 8 }; // instructions whose files are fetched early
const MOST_AT_ONCE = 5000;
const LOGGED = 200; // pages of text the log keeps
const CALL_ENTRY = 0x42;
const ENDING_SONG = 17;
const DS_SONG = 'ds_zend';
const DS_ENDINGS = ['scr_da32', 'scr_ds22'];

const COMPARE = [
  (a, b) => a === b, (a, b) => a !== b, (a, b) => a <= b,
  (a, b) => a < b, (a, b) => a >= b, (a, b) => a > b,
];
const OPERATE = [
  (a, b) => b, (a, b) => a + b, (a, b) => a - b,
  (a, b) => a * b, (a, b) => Math.trunc(a / b), (a, b) => a % b,
];

// The registers the menus fill.
const R = { command: 10, scheduled: 11, choice: 12, weekday: 13, town: 14, shop: 15, item: 16, said: 18, word: 19, title: 20, saved: 21, used: 22 };
export const SHOP = { left: 0, chosen: 1, full: 2, poor: 3 };
const SHOPS = ['hand', 'game', 'matk', 'tsut', 'anim', 'sphi', 'dinr', 'event', 'goods', 'dress'];
const GIRLS = ['rei', 'asuka'];
const FILES = { aya: 'rei', asuka: 'asuka', title: 'title', battle: 'battle' };
const WORLD = { rei: 'aya', asuka: 'asuka' };

/** The size of the DS's cut-ins, in PS2 units: like the pictures they stand for. */
export const CUT_IN = { width: 328, height: 245 };
const CUT_IN_AT = [320, 212]; // the DS has one place for them
const mapFilm = (n) => `ds_radar${String(n).padStart(3, '0')}`;

const FACE = { x: 20, y: 310 }; // where a portrait is until a script gives it a place

/** The picture behind a fighter's numbers. */
export const statusPanel = (kind) => `b_stts${String(kind).padStart(2, '0')}`;

const emptyView = () => ({
  background: null,
  nextBackground: null, // fades in over `background` as `mix` goes from 0 to 1
  room: null, // when `background` is her room: { girl, room }, as it was when it came on the stage
  nextRoom: null, // the same for `nextBackground`
  mix: 0,
  backgroundAlpha: 1,
  behind: true, // the background is behind the battle objects
  girl: null,
  girlAlpha: 1,
  calendar: null, // { month, day, weekday }
  event: null, // { x, y, large, picture, next, mix, alpha }
  faces: new Map(),
  window: { open: false, type: 0, x: 30, y: 260, text: '', shown: 0, waiting: false, since: 0 },
  objects: new Map(),
  status: new Map(),
  movie: null,
  map: null, // a film of the DS battle view's map: { name, last, since, film }
  item: null, // the card of something she wants
  tone: { colour: 0, alpha: 0 },
  screens: [],
  loading: false,
});

export class Engine {
  #pressed = false;
  #registers = new Array(64).fill(0);
  #callers = [];
  #targets = [];
  #choices = [];
  #choiceAt = { x: 125, y: 140 };
  #words = new Array(8).fill(null); // { word, path } or { text }
  #slots = new Map();
  #event = { x: 0, y: 0 };
  #skipping = false; // a battle movie the player does not want
  #program;
  #pause = null; // the program of the pause menu, which runs instead of the game's
  #left = false; // the player leaves a scene of the album before its end
  #away = false; // `unsaved` of the game that waits while the album plays something
  #theme = null; // the song a staff roll of the album is shown with, instead of the player's setting
  #due = null; // the song that begins as soon as its file is here
  #chart; // the scripts that are on the flowchart
  #savedOn = null; // the day of the last save

  /**
   * `data`: { scripts: { rei, asuka, title, battle }, rules, items, endings, album, flowchart, mentalcare, talk, battle }.
   *   Of the scripts only the title's have to be here at the start.
   * `parts`, all of them replaceable in tests:
   *   sound, assets, texts (i18n.js), options, mind (mentalcare.js);
   *   album, which keeps what was seen: see(picture, again), visit(script);
   *   movie(name, { width, height }): starts one, { done, stop() };
   *   pictures(screen, engine): what a menu needs before it opens, and by { kind: 'room', state } her room;
   *   quiz(engine): the quiz, a generator;
   *   always: the pictures no scene can do without.
   */
  constructor(data, parts, { random = Math.random, onLine = () => {} } = {}) {
    Object.assign(this, { data, ...parts, random, onLine });
    this.view = emptyView();
    this.frame = 0;
    this.finished = false;
    this.hurry = false; // main.js sets it while the player holds the key that skips text
    this.state = null;
    this.values = {};
    this.log = []; // what was said in this game, the newest last: { text, language }
    this.playerVoices = new Set(data.rules.player_voices);
    this.#chart = new Set(Object.values(data.flowchart).flat().flatMap(({ scenes, groups }) => scenes ?? groups.flatMap((group) => group.scenes)).map(({ script }) => script));
  }

  // --- Starting -------------------------------------------------------------

  /** Begin at a script: `world` is a file name as the scripts use it (aya, asuka, title). `again`: for the album. */
  start(world, script, again = false) {
    this.#stopMovie();
    this.#stopMap();
    this.view = emptyView();
    this.replaying = again;
    this.#pause = null;
    this.#jump(world, script);
    this.#program = this.#run();
    this.finished = false;
  }

  /** Play one scene for the album, for the state given. It ends instead of going on. */
  replay(state, script, from = 0) {
    this.state = state;
    this.#useNames();
    this.start(WORLD[state.girl], script, true);
    this.line = from;
    this.#registers[R.weekday] = state.weekday;
    this.#away = false;
  }

  /** Would the player lose a day by leaving now? */
  get unsaved() { return this.replaying ? this.#away : !this.finished && this.state !== null && this.#today() !== this.#savedOn; }

  #today() { return `${this.state.girl} ${this.state.month} ${this.state.day}`; }

  #jump(world, script) {
    const file = FILES[world];
    if (GIRLS.includes(file) && this.state?.girl !== file) this.state = this.newState(file);
    this.scripts = this.data.scripts[file];
    this.#callers.length = 0;
    this.#enter(script, 0);
  }

  newState(girl, saved) {
    const state = new State(this.data, girl, { saved, random: this.random });
    state.cap = this.options.cap;
    return state;
  }

  #enter(name, line) {
    const code = this.scripts[name];
    if (!code) throw new Error(`There is no script ${name}`);
    Object.assign(this, { script: name, code, line });
    if (!this.replaying && this.#chart.has(name)) this.album.visit(name);
  }

  #go(target) {
    if (typeof target === 'number') {
      this.line = target;
    } else {
      const [name, line] = target.split(':');
      this.#enter(name, Number(line));
    }
  }

  #call(target) {
    if (target === undefined) return;
    this.#callers.push([this.script, this.line]);
    this.#go(target);
  }

  // --- Running --------------------------------------------------------------

  press() { this.#pressed = true; }

  tick() {
    if (this.finished) return;
    this.#beginSong();
    if (this.#pause) {
      if (this.#pause.next().done) this.#pause = null;
    } else {
      this.frame++;
      this.#animate();
      this.finished = this.#program.next().done;
    }
    this.#pressed = false;
  }

  close() {
    this.finished = true;
    this.#silence();
    this.view.movie?.stop();
    this.view.movie = null;
  }

  // One press does one thing, so reading it uses it up.
  #take() {
    const pressed = this.#pressed;
    this.#pressed = false;
    return pressed;
  }

  /** The menu that is waiting for an answer. */
  get screen() { return this.view.screens.findLast((screen) => screen.active) ?? null; }

  answer(value) { if (this.screen) this.screen.answer = value; }

  // --- Pausing and hurrying ---------------------------------------------------

  /** Is the story on? Not the title and what is opened from it, except what the album plays. */
  get #story() { return !this.finished && (this.replaying || this.scripts !== this.data.scripts.title); }

  /** Does the story go on by itself now, as fast as it can be followed? main.js then runs several frames in one. */
  get hurrying() { return this.hurry && this.#story && !this.paused && !this.screen; }

  get paused() { return this.#pause !== null; }

  /** The films that are on. */
  get films() { return [this.view.movie, this.view.map?.film].filter(Boolean); }

  /** Is there a story to hold, and is it not held already? */
  get pausable() { return this.#story && !this.paused; }

  /** Hold the story where it is, with the pause menu over it. False when that is not possible now. */
  pause() {
    if (!this.pausable) return false;
    this.#pause = this.#hold();
    return true;
  }

  *#hold() {
    const { screen: under, films, replaying } = this;
    if (under) under.active = false; // its buttons wait too
    this.sound.hold();
    for (const film of films) film.pause();
    const menu = yield* this.#open('pause', { replaying });
    while (true) {
      const answer = yield* this.#ask(menu);
      if (answer === 'options') {
        yield* this.#options();
      } else if (answer === 'log') {
        yield* this.#menu('log', { lines: this.log });
      } else if (answer === 'picture') {
        yield* this.#menu('picture');
      } else if (answer === 'load') {
        if (!(yield* this.#load(null))) continue;
        for (const film of films) film.stop();
        this.#silence();
        this.#program = this.#run(); // from where the saved game goes on
        return;
      } else if (answer === 'leave') {
        this.#shut(menu);
        if (this.view.tone.alpha < 1) yield* this.op18(FADE, 0);
        for (const film of films) film.stop();
        this.#silence();
        if (replaying) {
          this.#left = true;
        } else {
          this.state = null;
          this.start('title', 'title');
        }
        return;
      } else {
        break;
      }
    }
    this.#shut(menu);
    if (under) under.active = true;
    this.sound.release();
    for (const film of films) film.resume();
  }

  /** Until the player presses. */
  *#turn() {
    let left = GLANCE;
    do yield; while (!this.#take() && !(this.hurrying && --left <= 0));
  }

  *#run() {
    yield* this.#need(...this.always ?? []);
    for (let run = 1; ; run++) {
      if (run % MOST_AT_ONCE === 0) yield; // a script that goes round in circles must not hang the page
      const instruction = this.code[this.line];
      if (!instruction) throw new Error(`${this.script} ran past its end at ${this.line}`);
      const [opcode, ...args] = instruction;
      this.#lookAhead();
      this.line++;
      const handler = this[`op${opcode.toString(16).padStart(2, '0')}`];
      if (!handler) throw new Error(`Instruction 0x${opcode.toString(16)} in ${this.script} is not known`);
      if ((yield* handler.apply(this, args)) === 'end') break;
    }
    yield* this.op18(FADE, 0);
  }

  *#wait(frames) {
    for (let i = 0; i < frames; i++) yield;
  }

  *#ramp(frames, set) {
    for (let i = 1; i <= frames; i++) {
      set(i / frames);
      yield;
    }
    set(1);
  }

  /** Wait until pictures and sounds are there. */
  *#need(...names) { yield* this.#fetch(names, () => false); }

  /** True when they are there, false when `leave()` said not to wait any longer. */
  *#fetch(names, leave) {
    const wanted = names.filter((name) => name && !this.assets.ready(name));
    if (wanted.length === 0) return true;
    let left = false;
    while (!left && !wanted.every((name) => this.assets.ready(name))) {
      if (!this.assets.failed) this.assets.want(wanted); // each time, because another language has files of its own
      this.view.loading = true;
      yield;
      left = leave();
    }
    if (left) this.assets.leave(wanted);
    this.view.loading = false;
    return !left;
  }

  /** The page starts before the story is here, its scripts and its words, because the title does not need them. */
  get #storyHere() { return Boolean(this.data.scripts.rei) && this.texts.ready(); }
  *#untilStory() {
    while (!this.#storyHere) {
      this.view.loading = true;
      yield;
    }
    this.view.loading = false;
  }

  // --- Files a script will need ----------------------------------------------

  #ahead = { code: null, line: 0 };

  #lookAhead() {
    const { code, line } = this;
    if (this.#ahead.code === code && line >= this.#ahead.line && line < this.#ahead.line + LOOK_AHEAD.again) return;
    this.#ahead = { code, line };
    const files = new Set(this.#files(code, line, LOOK_AHEAD.script));
    files.delete(null);
    files.delete('ROOM');
    this.assets.want([...files], { soon: true });
  }

  /** The files a new game begins with, for each girl: her `main` first calls her first scene. */
  #firstFiles() {
    return GIRLS.flatMap((girl) => {
      const scripts = this.data.scripts[girl];
      const [, target] = scripts.main.find(([opcode]) => opcode === 0x05);
      const [name, line] = target.split(':');
      return this.#files(scripts[name], Number(line), LOOK_AHEAD.script, { scripts });
    });
  }

  /** What the next instructions show and play, as far as it is known now. */
  #files(code, line, count, { nested = false, scripts = this.scripts } = {}) {
    const files = [];
    const follow = (target, steps) => {
      const [name, at] = typeof target === 'number' ? [null, target] : target.split(':');
      files.push(...this.#files(name ? scripts[name] : code, Number(at), steps, { nested: true, scripts }));
    };
    const choices = [];
    for (let i = 0; i < count && line < code.length; i++) {
      const [opcode, ...args] = code[line++];
      switch (opcode) {
        case 0x00: case 0x01: case 0x02: case 0x06: return files;
        case 0x04: if (typeof args[0] === 'number') line = args[0]; else return files; break;
        case 0x05: if (!nested) follow(args[0], LOOK_AHEAD.called); break;
        case 0x0d: case 0x0e: files.push(args[0]); break;
        case 0x13: files.push(args[2]); break;
        case 0x14: files.push(args[2][(this.state?.mood() ?? 1) - 1] ?? args[2][0]); break;
        case 0x19: files.push(this.#song(args[0])); break;
        case 0x1b: if (!this.hurrying) files.push(`se${args[0]}`); break;
        case 0x1c: if (!this.hurrying) files.push(...[this.#voice(...args)].flat()); break;
        case 0x23: case 0x24: files.push(args[1]); break;
        case 0x87: case 0x8e: files.push(this.#picture(args[1])); break;
        case 0xa5: if (this.#ds && args[0] >= 0) files.push(mapFilm(args[0])); break;
        case 0x3d: choices.push(args[2]); break;
        case 0x3e:
          if (!nested) for (const target of choices) follow(target, LOOK_AHEAD.choice);
          return files;
        case 0x45: files.push(args[0]); break;
        case 0x67: if (this.options.movies && !this.hurrying) files.push(this.#film(args[0]), args[0]); break;
        case 0x81: files.push(statusPanel(args[1])); break;
        default:
      }
    }
    return files.filter(Boolean);
  }

  #animate() {
    const { status, objects, movie } = this.view;
    if (movie?.done) this.#stopMovie(); // two battles start a film and never wait for its end
    for (const [slot, panel] of status) {
      panel.slide = Math.min(1, Math.max(0, panel.slide + (panel.closing ? -1 : 1) / 20));
      if (panel.closing && panel.slide === 0) status.delete(slot);
      for (const key of ['hp', 'atk', 'dfn']) {
        const [now, target] = panel[key];
        panel[key][0] = now + Math.sign(target - now) * Math.min(2, Math.abs(target - now));
      }
    }
    for (const object of objects.values()) {
      for (const [key, change] of Object.entries(object.changes)) {
        const t = Math.min(1, (this.frame - change.start) / change.frames);
        object[key] = change.from + (change.to - change.from) * t;
        if (t === 1) delete object.changes[key];
      }
    }
  }

  // --- Menus ----------------------------------------------------------------

  /** Open a menu. It stays on the stage, answered or not, until `#shut`. */
  *#open(kind, content = {}) {
    const screen = { kind, active: false, answer: undefined, since: this.frame, ...content };
    yield* this.#need(...this.pictures(screen, this));
    screen.since = this.frame;
    this.view.screens.push(screen);
    return screen;
  }

  /** `meanwhile()` runs with every frame until the player answers. */
  *#ask(screen, meanwhile = () => {}) {
    Object.assign(screen, { answer: undefined, active: true, asked: this.frame });
    while (screen.answer === undefined) {
      meanwhile();
      yield;
    }
    screen.active = false;
    this.#pressed = false;
    return screen.answer;
  }

  #shut(screen) {
    this.view.screens = this.view.screens.filter((other) => other !== screen);
  }

  *#menu(kind, content) {
    const screen = yield* this.#open(kind, content);
    const answer = yield* this.#ask(screen);
    this.#shut(screen);
    return answer;
  }

  #find(kind) { return this.view.screens.find((screen) => screen.kind === kind); }

  // --- Flow -----------------------------------------------------------------

  *op00() {
    if (this.#callers.length === 0) return 'end';
    const [script, line] = this.#callers.pop();
    this.#enter(script, line);
  }
  *op06() { return yield* this.op00(); }
  *op01(world, script) {
    if (this.replaying) return 'end';
    this.#jump(world, script);
  }
  *op02(script) {
    this.#callers.length = 0;
    this.#enter(script, 0);
  }
  *op04(target) { this.#go(target); }
  *op05(target) { this.#call(target); }
  *op03(count) { yield* this.#wait(count * 5); }
  *op27() { yield* this.#turn(); }
  *op1d() {}
  *op21() {}
  *op33() {}

  *op47(register, value) { this.#registers[register] = value; }
  *op48(register, other) { this.#registers[register] = this.#registers[other]; }
  *op49(register, a, operation, b) { this.#registers[register] = OPERATE[operation](this.#registers[a], b); }
  *op4a(register, a, operation, b) { yield* this.op49(register, a, operation, this.#registers[b]); }
  *op4b(register, test, value, target) { if (COMPARE[test](this.#registers[register], value)) this.#go(target); }
  *op4c(register, test, other, target) { yield* this.op4b(register, test, this.#registers[other], target); }
  *op4e(register, low, high) { this.#registers[register] = low + this.#below(high - low); }

  *op3f() { this.#targets = []; }
  *op40(n, target) { this.#targets[n] = target; }
  *op41(register) { if (this.#targets[this.#registers[register]] !== undefined) this.#go(this.#targets[this.#registers[register]]); }
  *op42(register) { this.#call(this.#targets[this.#registers[register]]); }
  *op43(count) { this.#go(this.#targets[this.#below(count)]); }
  *op44(count) { this.#call(this.#targets[this.#below(count)]); }
  *op5f(percent, target) { if (this.#chance(percent)) this.#go(target); }
  *op60(percent, target) { if (this.#chance(percent)) this.#call(target); }
  *op6a(month, day, target) { if (this.state.month === month && this.state.day === day) this.#go(target); }

  #below(n) { return Math.floor(this.random() * n); }
  #chance(percent) { return this.#below(256) % 101 < percent; }

  // --- Her state ------------------------------------------------------------

  #useNames() {
    this.values.surname = this.state.surname ?? this.texts.text('ui:player.surname');
    this.values.firstname = this.state.firstname ?? this.texts.text('ui:player.firstname');
  }

  /** Everything that can be filled into a line, as it is now. */
  #filled() {
    const { state } = this;
    if (state) {
      this.#useNames();
      this.values.outfit = this.texts.text(`item:${state.outfitItem()}.name`);
    }
    this.values.gold = state?.gold ?? 0;
    for (let n = 0; n < 4; n++) this.values[`number${n}`] = this.#registers[n];
    for (const n of this.#words.keys()) this.values[`word${n}`] = this.#spoken(n);
    this.values.said = this.values.word0;
    return this.values;
  }

  #setItem(item) {
    this.#registers[R.item] = item;
    this.values.item = this.texts.text(`item:${item}.name`);
    this.values.price = this.state.price(item);
  }

  *op4f(flag, value) { this.state.flags[flag] = value; }
  *op50(register, flag) { this.#registers[register] = this.state?.flags[flag] ?? 0; }
  *op51(flag, value, target) { if ((this.state?.flags[flag] ?? 0) === value) this.#go(target); }
  *op5a(register, n) { this.#registers[register] = this.state.values[n] ?? 0; }
  *op5b(n, value) { this.state.values[n] = value; }
  *op5c(register, other) { this.#registers[register] = this.state.values[this.#registers[other]] ?? 0; }
  *op5d(register, other) { this.state.values[this.#registers[register]] = this.#registers[other]; }

  *op63() { this.state.clearChanges(); }
  *op64(stat, _, a, b) { this.state.changes[stat] += b - this.#below(Math.abs(b - a) + 1); }
  *op65() { this.state.applyChanges(); }

  *op39(announced) {
    if (!announced) {
      yield* this.#open('status', { state: this.state });
      return;
    }
    const changed = this.state.applyChanges().filter(([stat]) => stat <= 12);
    for (const rising of [true, false]) {
      const changes = changed.filter(([, before, after]) => (after > before) === rising);
      if (changes.length) yield* this.#announce(changes, rising ? 'ui:status.up' : 'ui:status.down');
    }
    this.view.window.open = false; // also when nothing changed
  }
  *op3a() { this.#shut(this.#find('status')); }

  /** Bars with the old values that move to the new ones, and a line for each. */
  *#announce(changes, id) {
    const bars = yield* this.#open('change', { t: 0, bars: changes.map(([stat, from, to]) => ({ stat, from, to, most: this.state.most(stat) })) });
    const lines = changes.map(([stat, from, to]) => this.texts.text(id, { stat: this.texts.text(`stat:${stat}`), amount: Math.abs(to - from) }));
    this.view.window.open = true;
    for (let i = 0; i < lines.length; i += 4) {
      yield* this.#say(lines.slice(i, i + 4).join('\n'), this.texts.languageOf(id), id, () => { bars.t = Math.min(1, bars.t + 1 / 30); });
      yield* this.op0b();
    }
    this.#shut(bars);
  }

  *op52(register, stat) { this.#registers[register] = this.state.shown(stat); }
  *op53(stat, register) { this.state.add(stat, this.#registers[register]); }
  *op59(register) { this.#registers[register] = this.state.mood(); }
  *op61(register, second) { this.#registers[register] = this.state.highest(second === 1); }
  *op62(register) { this.#registers[register] = this.state.favourite(); }

  *op54(month, day) { Object.assign(this.#registers, { [month]: this.state.month, [day]: this.state.day }); }
  *op46() {
    this.state.nextDay();
    this.#registers[R.weekday] = this.state.weekday;
    if (this.view.calendar) yield* this.op2b();
  }
  *op93(month, day) { this.state.setDate(month, day); }
  *op92(girl) {
    this.state = this.newState(GIRLS[girl]);
    this.#registers[R.weekday] = 0; // a story begins as on a Sunday, whatever day a game was left on for this one
    this.log = [];
    this.#words.fill(null);
  }
  *op90(register) {
    const { options, state } = this;
    let ending = state.ending();
    if (state.girl === 'rei' && options.voices === 'pc') {
      const other = state.pcEnding();
      if (typeof other === 'string') {
        // It takes the place of the call through the jump table, and comes back behind it.
        const call = this.code.findIndex(([opcode], line) => line >= this.line && opcode === CALL_ENTRY);
        this.#callers.push([this.script, call + 1]);
        this.#go(`${other}:0`);
        return;
      }
      ending = other;
    }
    this.#registers[register] = ending - 1;
  }

  *op4d(register) { this.#registers[register] = this.state.today(); }
  *op6b(weekday, activity) { this.state.plan(weekday, activity, true); }
  *op6c(register, weekday) { this.#registers[register] = this.state.week[weekday]?.activity ?? 0; }
  *op6d() { this.state.clearWeek(); }

  *op55(register) { this.#registers[register] = this.state.outfitItem(); }
  *op56(register) {
    this.state.wear(this.#registers[register]);
    this.state.updateBonus();
  }
  *op57(register, slot) { this.#registers[register] = this.state.room[slot]; }
  *op58(slot, register) {
    this.state.room[slot] = this.#registers[register];
    this.state.updateBonus();
  }
  *op66(register, group) { this.#registers[register] = this.state.event(group); }
  *op75(hundreds) { this.state.pay(-100 * hundreds); }
  *op76(register) { this.#registers[register] = Math.trunc(this.state.gold / 100); }
  *op77(register) { this.state.changeByItem(this.#registers[register]); }
  *op78(register) { this.state.take(this.#registers[register]); }
  *op79(register, item) { this.#registers[register] = this.state.owns(item) ? 1 : 0; }
  *op7a(register) { this.state.pay(this.state.price(this.#registers[register])); }
  *op94(register) { this.#registers[register] = this.state.hasOwnPicture() ? 0 : 1; }
  *op96() {} // the PS2 marks a route as finished here, and unlocks nothing with it

  // Hers and the PC version's: something she wishes for.
  *opa0(register) {
    const item = this.state.wish();
    this.#registers[register] = item === null ? 0 : 1;
    if (item !== null) this.#setItem(item);
  }
  *opa1(shown) {
    if (shown && !this.values.item) this.#setItem(this.state.wish()); // played again, the scene has no walk through town before it
    this.view.item = shown ? this.#registers[R.item] : null;
  }
  *opa2(register) { this.#registers[register] = this.state.gold >= this.state.price(this.#registers[R.item]) ? 1 : 0; }
  *opa3(flag, register) { this.state.flags[flag] = this.#registers[register]; }
  *opa4(target) { if (this.options.script !== 'ds') this.#go(target); }

  // --- Pictures -------------------------------------------------------------

  /** A fade goes on from how dark the stage is now, so that one which is dark already does not light up first. */
  *op17(frames) {
    const { tone } = this.view;
    const from = tone.alpha;
    yield* this.#ramp(frames, (t) => { tone.alpha = from * (1 - t); });
    yield* this.#wait(3);
  }
  *op18(frames, colour) {
    const { tone } = this.view;
    const from = tone.alpha;
    tone.colour = colour;
    yield* this.#ramp(frames, (t) => { tone.alpha = from + (1 - from) * t; });
    yield* this.#wait(3);
  }

  /** "ROOM" is her room as she has it. */
  *#needBackground(name) {
    yield* this.#need(...(name === 'ROOM' ? this.pictures({ kind: 'room', state: this.state }, this) : [name]));
  }

  /** What the stage keeps of her room, because the scripts put something into it before they show it again. */
  #room(name) { return name === 'ROOM' ? { girl: this.state.girl, room: [...this.state.room] } : null; }

  /** Is this her room as it is on the stage already, with the same girl or nobody in it? Then nothing has to fade. */
  #stays(name, girl) {
    const { background, backgroundAlpha, room, girl: here } = this.view;
    return name === 'ROOM' && background === name && backgroundAlpha === 1 && here === girl
      && room.girl === this.state.girl && room.room.every((item, slot) => item === this.state.room[slot]);
  }

  #seen(picture) { this.album.see(picture, this.replaying); }

  *#crossfade(name) {
    yield* this.#needBackground(name);
    const room = this.#room(name);
    Object.assign(this.view, { nextBackground: name, nextRoom: room });
    yield* this.#ramp(FADE, (t) => { this.view.mix = t; });
    Object.assign(this.view, { background: name, room, nextBackground: null, nextRoom: null, mix: 0, backgroundAlpha: 1 });
  }

  *op0d(name) {
    yield* this.#needBackground(name);
    Object.assign(this.view, { background: name, room: this.#room(name), backgroundAlpha: 1 });
    this.#seen(name);
  }
  *op0e(name) {
    this.#seen(name);
    yield* this.#crossfade(name);
  }
  *op0f() { yield* this.#ramp(FADE, (t) => { this.view.backgroundAlpha = t; }); }
  *op10() { yield* this.#ramp(FADE, (t) => { this.view.backgroundAlpha = 1 - t; }); }
  *op11() { Object.assign(this.view, { background: null, room: null }); }
  *op97(front) { this.view.behind = front !== 1; }

  *#girl(outfit, mood) {
    const picture = this.state.picture(outfit, mood);
    yield* this.#need(picture);
    return picture;
  }
  *op1f(outfit = 0, mood = 0) { Object.assign(this.view, { girl: yield* this.#girl(outfit, mood), girlAlpha: 1 }); }
  *op20() { this.view.girl = null; }

  *op45(name, outfit, calendar) {
    const { view } = this;
    yield* this.#needBackground(name);
    const girl = NO_GIRL.includes(outfit) ? null : yield* this.#girl(outfit, 0);
    const room = this.#room(name);
    this.#seen(name);
    if (!view.background || view.tone.alpha > 0) { // many scenes end faded out, with their picture still there
      Object.assign(view, { background: name, room, backgroundAlpha: 1, girl, girlAlpha: 1 });
      view.tone.colour = 0;
      yield* this.#ramp(60, (t) => { view.tone.alpha = 1 - t; });
    } else if (!this.#stays(name, girl)) {
      const [from, to] = [view.girl ? 1 : 0, girl ? 1 : 0];
      view.girl = girl ?? view.girl;
      Object.assign(view, { nextBackground: name, nextRoom: room });
      yield* this.#ramp(FADE, (t) => {
        view.mix = t;
        view.girlAlpha = from + (to - from) * t;
      });
      Object.assign(view, { background: name, room, nextBackground: null, nextRoom: null, mix: 0, backgroundAlpha: 1, girl, girlAlpha: 1 });
    }
    if (calendar === 1) yield* this.op2b();
    else view.calendar = null;
  }

  *op22(x, y) { this.#event = { x: x - 320, y: y - 240 }; }
  *op23(large, picture) {
    yield* this.#need(picture);
    this.#seen(picture);
    this.view.event = { ...this.#event, large: large === 1, picture, next: null, mix: 0, alpha: 0 };
    yield* this.#ramp(20, (t) => { this.view.event.alpha = t; });
  }
  *op24(large, picture) {
    const { event } = this.view;
    if (!event) {
      yield* this.op23(large, picture);
      return;
    }
    yield* this.#need(picture);
    this.#seen(picture);
    event.next = picture;
    yield* this.#ramp(FADE, (t) => { event.mix = t; });
    Object.assign(event, { picture, next: null, mix: 0 });
  }
  *op25() {
    const { event } = this.view;
    if (event) yield* this.#ramp(20, (t) => { event.alpha = 1 - t; });
    this.view.event = null;
  }

  *op12(slot, x, y) { this.#slots.set(slot, { x, y }); }
  *op13(slot, type, name) {
    yield* this.#need(name);
    this.view.faces.set(slot, { ...(this.#slots.get(slot) ?? FACE), type, name, since: this.frame });
  }
  *op14(slot, type, names) { yield* this.op13(slot, type, names[this.state.mood() - 1] ?? names[0]); }
  *op15(slot) { this.view.faces.delete(slot); }
  *op16() { this.view.faces.clear(); }

  *op2b() {
    const { month, day, weekday } = this.state;
    this.view.calendar = { month, day, weekday };
  }
  *op2c() { this.view.calendar = null; }
  *op2d() { if (this.view.calendar) yield* this.op2b(); }

  *op26() {
    const { tone, loading } = this.view;
    this.#stopMovie();
    this.#stopMap();
    this.view = { ...emptyView(), tone, loading }; // the places of the portraits stay
  }

  // --- Text -----------------------------------------------------------------

  *op07(x, y) { Object.assign(this.view.window, { x, y }); }
  *op08(type) { this.view.window.type = type; }
  *op09() { Object.assign(this.view.window, { open: true, text: '', shown: 0, waiting: false }); }
  *op0c() { this.view.window.open = false; }

  *op0a(id, more) {
    const values = { ...this.#filled(), ...more };
    for (const [n, page] of this.texts.pages(id, values).entries()) {
      if (n > 0) yield* this.op0b();
      yield* this.#say(page, this.texts.languageOf(id, values), id);
    }
    while (this.sound.playing('voice')) {
      if (this.hurrying || this.#take()) this.sound.stop('voice');
      yield;
    }
  }

  *#say(page, language, id, each = () => {}) {
    const { window } = this.view;
    Object.assign(window, { open: true, text: page, language, shown: 0, waiting: false });
    this.onLine(page, language, id);
    this.log.push({ text: page, language });
    if (this.log.length > LOGGED) this.log.shift();
    for (let t = 1; window.shown < page.length; t++) {
      if (this.hurrying || this.#take()) window.shown = page.length;
      else if (t % FRAMES_PER_STEP === 0) window.shown = this.texts.type(page, window.shown);
      each();
      yield;
    }
  }

  *op0b() {
    const { window } = this.view;
    Object.assign(window, { waiting: true, since: this.frame });
    yield* this.#turn();
    window.waiting = false;
  }

  // --- Choices --------------------------------------------------------------

  *op3c() { this.#choices = []; }
  *op3b(x, y) { this.#choiceAt = { x, y }; }
  *op3d(n, id, target) { this.#choices[n] = { id, label: this.texts.text(id, this.#filled()), target }; }
  *op3e(start, cancel) {
    const choices = this.#choices.filter(Boolean);
    const n = yield* this.#menu('choice', { ...this.#choiceAt, start, cancel, choices });
    this.#registers[R.choice] = n;
    this.#go(choices[n].target);
  }

  // --- Sound and movies -----------------------------------------------------

  *op19(track) {
    const song = this.#song(track);
    if (track === ENDING_SONG) yield* this.#need(song); // the staff roll keeps time with it
    this.tune(song);
  }
  /** Change the music. The story does not wait for it: on a slow line the song begins a little later. */
  tune(song) {
    if (!song || this.#tune === song) return;
    this.#hush();
    this.#due = song;
    this.assets.want([song]);
    this.#beginSong();
  }
  /** The song that plays, or is on its way. */
  get #tune() { return this.#due ?? this.sound.playing('bgm'); }
  #beginSong() {
    if (!this.#due || !this.assets.ready(this.#due)) return;
    this.sound.play('bgm', this.#due);
    this.#due = null;
  }
  #hush() {
    if (this.#due) this.assets.leave([this.#due]);
    this.#due = null;
    this.sound.stop('bgm');
  }
  #silence() {
    this.#hush();
    this.sound.stopAll();
  }
  #song(track) { return track === ENDING_SONG && this.#dsSong() ? DS_SONG : `bgm${track}`; }
  /** The DS ends with another song. By itself it plays after the DS's own endings and with the DS script. */
  #dsSong() {
    const { script } = this.options;
    const theme = this.#theme ?? this.options.theme;
    return theme === 'refrain'
      || (theme === 'route' && (script === 'ds' || this.#callers.some(([name]) => DS_ENDINGS.includes(name))));
  }
  *op1a() { this.#hush(); }
  *op1b(effect) {
    if (this.hurrying) return;
    yield* this.#need(`se${effect}`);
    this.sound.play('se', `se${effect}`);
  }
  *op1c(voice, other) {
    const id = this.#voice(voice, other);
    if (id) yield* this.playVoice(id);
  }
  /** The recording of a line, or null when the player does not want to hear it. */
  #voice(voice, other) {
    const wanted = other !== undefined && this.options.voices === 'pc' ? other : voice;
    if (!this.options.playerVoice && this.playerVoices.has(wanted)) return null;
    if (typeof wanted !== 'number') return wanted;
    const again = this.options.script === 'ds' ? this.data.rules.ds_voices[wanted] : undefined; // the DS recorded some again
    return again ?? `voice${wanted}`;
  }
  /** `id`: a recording, or several that belong together. */
  *playVoice(id) {
    if (this.hurrying) return;
    const [first, ...more] = [id].flat();
    yield* this.#need(first, ...more);
    this.sound.play('voice', first, 0, more);
  }
  *op1e() { this.sound.stop('se'); }

  *op67(name, width, height) {
    this.#skipping = !this.options.movies || this.hurrying;
    this.#stopMovie(); // the one before may still run
    if (this.#skipping) return;
    const film = this.#film(name);
    yield* this.#need(film, name); // the DS's film has the sound of the PS2's
    this.view.movie = this.movie(film, film === name ? { width, height } : { ...CUT_IN, sound: `${name}_sound` });
  }
  *op68() { this.#stopMovie(); }
  *op69(skippable) {
    if (this.#skipping) return;
    const { movie } = this.view;
    while (movie && !movie.done && !this.hurrying && !(skippable && this.#take())) yield;
    this.#stopMovie();
  }
  #stopMovie() {
    this.view.movie?.stop();
    this.view.movie = null;
  }

  // --- Battle ---------------------------------------------------------------

  get #ds() { return this.options.battle === 'ds'; }
  /** The DS has its own drawing of most battle pictures and films. */
  #picture(name) { return (this.#ds && this.data.battle.pictures[name]) || name; }
  #film(name) { return (this.#ds && this.data.battle.movies[name]) || name; }

  /** A film of the DS's map, whose `last` frames go on repeating at its end. -1 is no film. */
  *opa5(n, last) {
    if (!this.#ds) return;
    const name = n < 0 ? null : mapFilm(n);
    yield* this.#need(name);
    this.#stopMap();
    this.view.map = name && { name, last, since: this.frame, film: null };
    if (name && this.assets.get(name)?.blob) this.view.map.film = this.movie(name, { last });
  }
  #stopMap() { this.view.map?.film?.stop(); }

  *op80() { this.view.status.clear(); }
  *op81(slot, kind) {
    yield* this.#need('b_status', statusPanel(kind));
    this.view.status.set(slot, { kind, slide: 0, closing: false, blink: null, hp: [0, 0], atk: [0, 0], dfn: [0, 0] });
  }
  *op82(slot, kind) {
    const panel = this.view.status.get(slot);
    if (panel) panel.blink = { kind, from: this.frame };
  }
  *op83(slot, value) { this.#setStatus(slot, 'hp', value); }
  *op84(slot, value) { this.#setStatus(slot, 'atk', value); }
  *op85(slot, value) { this.#setStatus(slot, 'dfn', value); }
  *op86(slot) {
    const panel = this.view.status.get(slot);
    if (panel) panel.closing = true;
  }
  #setStatus(slot, key, value) {
    const panel = this.view.status.get(slot);
    if (panel) panel[key][1] = value;
  }

  /** `solid`: 1 shows it at once; 0 starts it transparent, for a fade. */
  *op87(id, original, x, y, z, solid, pair) {
    const name = this.#picture(original);
    if (name.startsWith('ds_cut')) [x, y] = CUT_IN_AT;
    yield* this.#need(name);
    this.view.objects.set(id, { name, x, y, z, pair, alpha: solid === 1 ? 255 : 0, since: this.frame, changes: {} });
  }
  *op88(id, animation) {
    const object = this.view.objects.get(id);
    if (object) Object.assign(object, { animation, since: this.frame });
  }
  #change(id, key, to, frames) {
    const object = this.view.objects.get(id);
    if (!object) return;
    if (frames > 0) object.changes[key] = { from: object[key], to, frames, start: this.frame };
    else object[key] = to;
  }
  *op89(id, alpha, frames) { this.#change(id, 'alpha', alpha, frames); }
  *op8a(id, frames, on, off) { yield* this.op99(id, frames, on, off); }
  *op8b(id, _, x, y, z, frames) {
    this.#change(id, 'x', x, frames);
    this.#change(id, 'y', y, frames);
    this.#change(id, 'z', z, 0);
  }
  *op8c(id, x, y, frames) {
    const object = this.view.objects.get(id);
    if (object) object.shake = { x: x / 10, y: y / 10, from: this.frame, until: this.frame + frames };
  }
  *op99(id, frames, on, off) {
    const object = this.view.objects.get(id);
    if (object) object.blink = { on, period: on + off, from: this.frame, until: this.frame + frames };
  }
  *op8d(id) { this.view.objects.delete(id); }
  *op8e(id, original) {
    const name = this.#picture(original);
    yield* this.#need(name);
    const object = this.view.objects.get(id);
    if (!object) return;
    object.next = { name, from: this.frame };
    yield* this.#wait(20);
    Object.assign(object, { name, next: null, since: this.frame });
  }
  *op8f() {
    this.view.objects.clear();
    this.#stopMap();
    this.view.map = null;
    this.view.status.clear();
    this.view.window.type = 0;
    yield* this.#wait(10);
  }

  // --- The room's menus -----------------------------------------------------

  *op28() {
    this.view.window.open = false; // Rei's change into her uniform leaves it open; Asuka's does not
    yield* this.#open('commands', { state: this.state });
  }
  *op2a() { this.#registers[R.command] = yield* this.#ask(this.#find('commands')); }
  *op29() { this.#shut(this.#find('commands')); }

  *op2e() { yield* this.#open('schedule', { state: this.state, days: this.state.weekAhead() }); }
  *op30() {
    const screen = this.#find('schedule');
    const decided = yield* this.#ask(screen);
    if (decided) for (const { weekday, activity, locked } of screen.days) this.state.plan(weekday, activity, locked);
    this.#registers[R.scheduled] = decided ? 1 : 0;
  }
  *op2f() { this.#shut(this.#find('schedule')); }

  *op31(event) {
    let map = this.#find('town');
    if (!map) {
      map = yield* this.#open('town', { state: this.state });
      this.view.tone.alpha = 1;
      yield* this.op17(FADE);
    }
    map.event = event === 1;
    this.#registers[R.town] = yield* this.#ask(map);
  }
  *op32() {
    this.#shut(this.#find('town'));
    this.view.tone.alpha = 1;
  }

  *op34() {}
  *op38() {}
  *op35(kind) {
    const { state } = this;
    this.#shut(this.#find('items')); // there is only one list, and Asuka's drugstore opens it again after a sale
    const shop = SHOPS[kind];
    const items = shop === 'goods' ? [...new Set(state.items)] : shop === 'dress' ? state.wardrobe() : state.stock(shop);
    yield* this.#open('items', { state, shop, items, own: kind >= 8, page: 0, chosen: null });
  }
  *op37() {
    const { state } = this;
    const screen = this.#find('items');
    const item = yield* this.#ask(screen);
    screen.chosen = item;
    if (item === null) {
      this.#registers[R.shop] = SHOP.left;
      return;
    }
    this.#setItem(item);
    this.#registers[R.used] = state.room.includes(item) ? 1 : 0;
    this.#registers[R.shop] = screen.own ? SHOP.chosen
      : state.full ? SHOP.full
        : state.gold < state.price(item) ? SHOP.poor : SHOP.chosen;
  }
  *op36() { this.#shut(this.#find('items')); }

  // --- Words ----------------------------------------------------------------

  /** What fills {wordN}: a line from the scripts, a word the player typed, or the name of a topic. */
  #spoken(n) {
    const entry = this.#words[n];
    if (!entry) return '';
    return entry.text ?? this.mind.name(entry.word);
  }

  *op5e(what) {
    const { state } = this;
    if (what === 2) {
      const { result, word } = yield* this.mind.enter(this);
      this.#registers[R.word] = result;
      this.#words[0] = word === null ? null : { word, path: [] };
      return;
    }
    const key = what === 0 ? 'surname' : 'firstname';
    const usual = this.texts.text(`ui:player.${key}`);
    const name = yield* this.#menu('name', { key, value: state[key] ?? usual });
    state[key] = name && name !== usual ? name : null;
  }
  // What mentalcare.js and quiz.js build their own conversations from.
  open(kind, content) { return this.#open(kind, content); }
  ask(screen) { return this.#ask(screen); }
  shut(screen) { this.#shut(screen); }
  menu(kind, content) { return this.#menu(kind, content); }
  need(...names) { return this.#need(...names); }
  take() { return this.#take(); }
  below(n) { return this.#below(n); }

  *op6e(register, n) { this.#registers[register] = this.mind.topic(this.#words[n]?.word) ?? 0; }
  *op6f() {
    const learned = yield* this.mind.converse(this, this.#words[0].word);
    this.#registers[R.said] = learned ? 1 : 0;
    if (learned) {
      this.#words[0].path = learned;
      if (!this.replaying) this.state.learn(this.#words[0].word, learned);
    }
  }

  #fits(entry, path) { return entry?.path && path.every((choice, step) => choice === NONE || choice === entry.path[step]); }
  *op70(n, ...rest) {
    const target = rest.pop();
    if (this.#fits(this.#words[n], rest)) this.#go(target);
  }
  *op71(n, ...path) {
    const known = this.state.known(path);
    this.#words[n] = known.length ? known[this.#below(known.length)] : null;
  }
  *op72(n) { yield* this.op71(n); }
  *op73(n, not, id, target) {
    const same = this.#spoken(n) === (id ? this.texts.text(id) : '');
    if (same !== (not === 1)) this.#go(target);
  }
  *op74(n, id) { this.#words[n] = { text: this.texts.text(id, this.#filled()) }; }
  *op9a(hers, yours) {
    const lines = this.mind.talk(this.state);
    this.#words[hers] = lines && { text: lines.her };
    this.#words[yours] = lines && { text: lines.you };
  }

  // --- Title, saves, album --------------------------------------------------

  /** 0 the makers' marks, 1 the opening, 2 to 4 the title and, on the PS2, a menu for each girl. */
  *op7b(part, seconds) {
    if (part < 2) {
      yield* this.#watch(part === 0 ? 'ci' : this.options.opening === 'ds' ? 'ds_op' : 'eva_op');
      return;
    }
    const screen = yield* this.#open('title', { seconds });
    this.view.tone.alpha = 0;
    this.state = null; // the day that was given up is not asked about again
    let ahead = false;
    const lookAhead = () => { // so that a new game begins at once
      if (ahead || !this.#storyHere) return;
      ahead = true;
      this.assets.want(this.#firstFiles(), { soon: true });
    };
    while (true) {
      const answer = yield* this.#ask(screen, lookAhead);
      if (answer !== 'options') yield* this.#untilStory();
      if (typeof answer === 'number') {
        this.#registers[R.title] = answer;
        this.state = null;
        break;
      }
      if (answer === 'load' && (yield* this.#load(null))) return;
      if (answer === 'album') yield* this.#gallery();
      if (answer === 'options') yield* this.#options();
      if (answer === 'quiz') yield* this.quiz(this);
      if (answer === 'quiz') yield* this.op19(15);
    }
    this.#shut(screen);
  }

  *op7c(girl) { yield* this.#album({ section: girl * 2, page: 0 }); }

  /** A movie on its own, until it ends or the player presses, which also works while it loads. */
  *#watch(name) {
    this.#pressed = false;
    if (!(yield* this.#fetch([name], () => this.#take() || this.#left))) return;
    this.#pressed = false;
    const movie = this.movie(name, { width: 640, height: 448 });
    this.view.movie = movie;
    while (!movie.done && !this.#take()) yield;
    this.#stopMovie();
  }

  /** The Album menu: the album itself, the videos, the flowchart and the music player. */
  *#gallery() {
    const screen = yield* this.#open('gallery');
    while (true) {
      const answer = yield* this.#ask(screen);
      if (!answer) break;
      if (answer === 'music') yield* this.#music();
      else yield* this.#album({}, answer);
    }
    this.#shut(screen);
  }

  /** The player has its own channel, so what played before it waits. */
  *#music() {
    const song = this.#tune;
    this.#hush();
    yield* this.#menu('music', { song });
    this.tune(song);
  }

  /** The album, or another list of scenes: `kind` is album, videos or flowchart. It answers with one scene or several. */
  *#album(content, kind = 'album') {
    const screen = yield* this.#open(kind, { section: 0, page: 0, ...content });
    while (true) {
      const answer = yield* this.#ask(screen);
      if (!answer) break;
      yield* this.#show([answer].flat());
    }
    this.#shut(screen);
  }

  /**
   * Play scenes one after another in a game of their own, and then everything is back as it was. A scene is
   * { girl, script, when, theme }, where `when` is what it needs and `theme` the song of a staff roll, or { movie }.
   */
  *#show(scenes) {
    const { state, view, scripts, script, code, line, values, log } = this;
    const [callers, registers, words, slots] = [this.#callers, this.#registers, this.#words, this.#slots];
    const song = this.#tune;
    this.#hush();
    this.#away = this.unsaved;
    this.replaying = true;
    this.#left = false;
    this.log = [];
    for (const scene of scenes) {
      if (this.#left) break;
      if (scene.movie) {
        this.view = emptyView();
        yield* this.#watch(scene.movie);
        continue;
      }
      // Lit, because many scenes begin in her room and never fade in: the dark would hide even their words.
      Object.assign(this, { state: this.newState(scene.girl), values: {}, view: emptyView() });
      this.#callers = [];
      this.#slots = new Map();
      this.#registers = new Array(64).fill(0);
      this.#words = new Array(8).fill(null);
      this.#useNames();
      this.state.set(scene.when ?? {});
      this.#registers[R.weekday] = this.state.weekday;
      this.#theme = scene.theme ?? null;
      this.#jump(WORLD[scene.girl], scene.script);
      this.line = scene.when?.from ?? 0;
      const run = this.#run();
      while (!this.#left && !run.next().done) yield;
      this.#stopMovie();
      this.#stopMap();
      this.#silence();
    }
    this.#theme = null;
    this.#left = false;
    Object.assign(this, { state, view, scripts, script, code, line, values, log, replaying: false });
    [this.#callers, this.#registers, this.#words, this.#slots] = [callers, registers, words, slots];
    this.tune(song);
  }

  *#options() {
    const screen = yield* this.#open('options');
    while ((yield* this.#ask(screen)) === 'album') {
      yield* this.#untilStory();
      yield* this.#gallery();
    }
    this.#shut(screen);
    if (this.state) this.state.cap = this.options.cap;
  }
  *op7d() { yield* this.#options(); }

  /** Pick a saved game and go on with it. `girl`: only hers, null for all. */
  *#load(girl) {
    const saved = yield* this.#menu('load', { girl });
    this.#registers[R.saved] = saved ? 1 : 0;
    if (!saved) return false;
    this.state = this.newState(saved.girl, saved);
    this.#registers[R.weekday] = this.state.weekday; // the pause menu loads on any day of the game it leaves
    this.log = [];
    this.#savedOn = this.#today();
    this.#hide();
    this.#jump(WORLD[saved.girl], 'room_init');
    return true;
  }
  /** The stage goes dark behind a menu that fills it. */
  #hide() {
    this.view = { ...emptyView(), tone: { colour: 0, alpha: 1 } };
  }
  *op7e() {
    this.#hide();
    yield* this.#load(null);
  }
  *op7f() {
    this.#hide();
    const saved = yield* this.#menu('save', { state: this.state });
    if (saved) this.#savedOn = this.#today();
    this.#registers[R.saved] = saved ? 1 : 0;
  }
  /** After an ending the PS2 saves what the album has. Here that is kept as soon as it is seen. */
  *op98() { this.#registers[R.saved] = 1; }
}
