// Everything the game remembers about one girl: a save is this and nothing else.
// The rules were read from the PS2 program (notes/ps2_opcode_meanings.md, notes/game_rules.md).

const YEAR = 2023; // the calendar starts in April 2023, which sets the weekdays
const START = { rei: [4, 2], asuka: [6, 10] };
export const MONEY = { start: 20000, most: 999999 };
const MOST_ITEMS = 144;
const ROOM_SLOTS = 8;
const STATS = 24;
const AVERAGES = { 21: [0, 1], 22: [2, 3], 23: [4, 5] };
const CAPPED = 12; // the abilities, whose highest value the options can raise; the others keep the PS2's
const VERSION = 2;

// Until version 2, a script that named a saved value in a register wrote the value's number into the place the
// value named. So nothing was counted, the story's stage was never kept, and stray numbers lie about in such a save.
// These are the values written that way: how often she did each thing (0 to 23) and saw each scene of the park and
// the sea (24 to 30), the story's stage (31 and 46), the week's counts (33, 34, 45, 52), her best ability a week ago (41).
const MISPLACED = [...new Array(32).keys(), 33, 34, 41, 45, 46, 52];
// The stage is set by events of list 0, so the calendar tells it: event: [saved value, stage]. Asuka's story begins at one.
const STAGES = {
  rei: { 1: [31, 3], 2: [31, 4], 3: [31, 5], 4: [31, 6], 5: [31, 7], 7: [31, 8], 8: [31, 3], 9: [31, 10], 11: [31, 12], 12: [31, 13], 13: [31, 14], 14: [31, 15], 15: [31, 16] },
  asuka: { 0: [46, 6], 6: [46, 7], 10: [46, 8], 11: [46, 9], 14: [46, 10], 17: [31, 12], 24: [46, 13], 25: [31, 14], 26: [46, 15], 29: [46, 16] },
};

export const NONE = -1; // a word path is six choices, and this fills it up

export class State {
  #tables;

  /** `tables`: rules, items and endings from data/. `saved` continues a game, otherwise a new one starts. */
  constructor(tables, girl, { saved, random = Math.random } = {}) {
    this.#tables = tables;
    this.random = random;
    this.cap = 500;
    if (saved) {
      Object.assign(this, structuredClone(saved));
      if (this.version < VERSION) this.#mend();
    } else {
      const { stats, dates } = tables.rules[girl];
      const [month, day] = START[girl];
      Object.assign(this, {
        version: VERSION,
        girl,
        surname: null, // null: the usual name, in the player's language
        firstname: null,
        gold: MONEY.start,
        stats: stats.map(([start]) => start),
        outfit: 1,
        room: new Array(ROOM_SLOTS).fill(0),
        items: [],
        flags: {},
        values: {},
        week: new Array(7).fill(null), // weekday: { activity, locked }
        words: [], // what she learned: { word, path }
        drawn: dates.drawn.map(({ days }) => this.pick(days)),
      });
      this.setDate(month, day);
    }
    this.bonus = new Array(STATS).fill(0);
    this.changes = new Array(STATS).fill(0);
    this.updateBonus();
  }

  get rules() { return this.#tables.rules[this.girl]; }

  /** Be as a scene of the album needs it: 
   * { flags, values, stats, items, words, date, outfit, activity }, from data/replays.json or data/flowchart.json. */
  set({ flags = {}, values = {}, stats = {}, items = [], words = [], date, outfit = this.outfit, activity }) {
    Object.assign(this.flags, flags);
    Object.assign(this.values, values);
    Object.assign(this.stats, stats);
    this.items.push(...items);
    for (const { word, path } of words) this.learn(word, path);
    if (date) this.setDate(...date);
    this.outfit = outfit;
    if (activity !== undefined) this.plan(this.weekday, activity, true);
    this.updateBonus();
  }

  /**
   * Put a game saved before version 2 right, as far as it can be: the counts begin again at nothing, which is what
   * the scripts read in them all along, and the stage is the one the events up to today leave. The values a script
   * writes by their number stay: a stray number may lie on one of them, and nothing tells it from a right one.
   */
  #mend() {
    for (const n of MISPLACED) delete this.values[n];
    const stages = STAGES[this.girl];
    const { drawn, fixed } = this.rules.dates;
    const time = (month, day) => Date.UTC(month < 4 ? YEAR + 1 : YEAR, month - 1, day);
    const today = time(this.month, this.day);
    const past = [...drawn.map(({ event }, i) => [...event, ...this.drawn[i]]), ...fixed]
      .filter(([group, event, month, day]) => group === 0 && stages[event] && time(month, day) <= today)
      .sort((a, b) => time(a[2], a[3]) - time(b[2], b[3]));
    for (const event of [0, ...past.map(([, n]) => n)]) {
      if (stages[event]) this.values[stages[event][0]] = stages[event][1];
    }
    this.version = VERSION;
  }

  save() {
    const { version, girl, surname, firstname, gold, stats, outfit, room, items, flags, values, week, words, drawn, month, day } = this;
    return structuredClone({ version, girl, surname, firstname, gold, stats, outfit, room, items, flags, values, week, words, drawn, month, day });
  }

  below(n) { return Math.floor(this.random() * n); }

  pick(list) { return list[this.below(list.length)]; }

  // --- Dates ----------------------------------------------------------------

  get year() { return this.month < 4 ? YEAR + 1 : YEAR; }

  get weekday() { return new Date(Date.UTC(this.year, this.month - 1, this.day)).getUTCDay(); }

  setDate(month, day) { Object.assign(this, { month, day }); }

  nextDay() { this.setDate(...this.#dayAfter(1)); }

  #dayAfter(days) {
    const date = new Date(Date.UTC(this.year, this.month - 1, this.day + days));
    return [date.getUTCMonth() + 1, date.getUTCDate()];
  }

  /**
   * The six days ahead, Monday to Saturday, as the schedule shows them:
   * { month, day, weekday, holiday, activity, locked, choices }. What is planned already stays.
   */
  weekAhead() {
    const { calendar } = this.#tables.rules;
    return [1, 2, 3, 4, 5, 6].map((weekday) => {
      const [month, day] = this.#dayAfter(weekday - this.weekday);
      const on = ([m, d]) => m === month && d === day;
      const date = 100 * month + day; // a vacation may end in a later month than it began, never in a later year
      const vacation = calendar.vacations.some(([from, to]) => date >= 100 * from[0] + from[1] && date <= 100 * to[0] + to[1]);
      const holiday = calendar.holidays.some(on);
      const usual = vacation ? 'vacation' : holiday ? 'holiday' : weekday === 6 ? 'saturday' : 'weekday';
      const kind = holiday && !vacation ? 'holiday' : weekday === 6 ? 'saturday' : usual;
      const plan = this.week[weekday];
      return {
        month,
        day,
        weekday,
        holiday,
        kind,
        marked: calendar.marked.some(on), // Christmas Eve, Valentine's Day and White Day
        activity: plan?.activity ?? calendar.usual[usual],
        locked: plan?.locked ?? false,
        choices: [...this.rules.activities[kind], ...(this.mood() === this.#tables.rules.sick.mood ? calendar.sick : [])],
      };
    });
  }

  /** The number of today's event in a group, or 0. The dates drawn for this game come before the fixed ones. */
  event(group) {
    const { drawn, fixed } = this.rules.dates;
    const today = (month, day) => {
      const date = new Date(Date.UTC(this.year, month - 1, day)); // a day past the end of a month runs into the next
      return date.getUTCMonth() + 1 === this.month && date.getUTCDate() === this.day;
    };
    const found = drawn.find(({ event }, i) => event[0] === group && today(...this.drawn[i]));
    if (found) return found.event[1];
    return fixed.find(([g, , month, day]) => g === group && today(month, day))?.[1] ?? 0;
  }

  // --- Stats ----------------------------------------------------------------

  most(stat) { return stat < CAPPED ? this.cap : this.rules.stats[stat][1]; }

  /** A stat as the game counts it: her own and what her outfit and room add. */
  stat(n) { return this.stats[n] + this.bonus[n]; }

  /** A stat as the screens show it. */
  shown(n) { return Math.min(this.most(n), Math.max(0, this.stat(n))); }

  #average() {
    for (const [n, pair] of Object.entries(AVERAGES)) {
      const [a, b] = pair.map((stat) => this.shown(stat));
      this.stats[n] = Math.trunc((a + b) / 2);
    }
  }

  add(stat, amount) {
    if (amount !== 0) this.stats[stat] = Math.min(this.most(stat), Math.max(0, this.stats[stat] + amount));
    this.#average();
  }

  updateBonus() {
    this.bonus.fill(0);
    for (const item of [this.outfitItem(), ...this.room]) {
      if (item > 0) for (const [stat, amount] of this.#tables.items[item].stats) this.bonus[stat] += amount;
    }
    this.#average();
  }

  clearChanges() { this.changes.fill(0); }

  changeByItem(item) {
    this.clearChanges();
    for (const [stat, amount] of this.#tables.items[item].stats) this.changes[stat] += amount;
  }

  /** Apply the list of changes, and tell what it did to the shown stats: [stat, before, after]. */
  applyChanges() {
    const before = this.stats.map((_, n) => this.shown(n));
    this.changes.forEach((amount, n) => this.add(n, amount));
    this.updateBonus();
    return before.map((value, n) => [n, value, this.shown(n)]).filter(([, a, b]) => a !== b);
  }

  /** Stats 0 to 11 from high to low; equal ones keep their order. */
  #ranked(stats = 12) {
    return Array.from({ length: stats }, (_, n) => n).sort((a, b) => this.stat(b) - this.stat(a) || a - b);
  }

  /** The number of the highest stat of 0 to 11 or, with `second`, of the next highest. */
  highest(second) { return this.#ranked()[second ? 1 : 0]; }

  favourite() {
    return [0, 1, 2, 3].reduce((best, n) => (this.stat(15 + n) > this.stat(15 + best) ? n : best), 0);
  }

  mood() {
    const { sick, moods } = this.#tables.rules;
    if (this.shown(sick.stat) > this.shown(sick.over)) return sick.mood;
    return moods.find(({ stats, flag }) => (
      stats.every(([stat, low, high]) => this.shown(stat) >= low && this.shown(stat) <= high)
      && (!flag || this.flags[flag[this.girl]])))?.mood ?? 1;
  }

  // --- Money, things, clothes, room -----------------------------------------

  pay(amount) { this.gold = Math.min(MONEY.most, Math.max(0, this.gold - amount)); }

  price(item) { return this.#tables.items[item].price; }

  owns(item) { return this.items.includes(item); }

  get full() { return this.items.length >= MOST_ITEMS; }

  take(item) { if (!this.full) this.items.push(item); }

  outfitItem(outfit = this.outfit) { return this.rules.outfits[outfit]?.item ?? 0; }

  wear(item) {
    const [outfit] = Object.entries(this.rules.outfits).find(([, entry]) => entry.item === item) ?? [];
    if (outfit) this.outfit = Number(outfit);
  }

  /** Her picture in an outfit and mood; 0 means today's. */
  picture(outfit = 0, mood = 0) {
    const { pictures } = this.rules.outfits[outfit || this.outfit];
    return pictures[(mood || this.mood()) - 1] ?? pictures[0];
  }

  hasOwnPicture() { return this.rules.outfits[this.outfit].own.includes(this.mood()); }

  /** What a shop sells today. Animate has other goods in summer and in December. */
  stock(shop) {
    const shelf = this.rules.shops[shop];
    if (!Array.isArray(shelf[0])) return shelf;
    const season = this.#tables.rules.anime_shop.find(([, month, first, last]) => (
      month === this.month && this.day >= first && this.day <= last));
    return shelf[season?.[0] ?? 0];
  }

  /** The clothes she can change into: her uniform first, then what she got. */
  wardrobe() {
    const clothes = new Set(Object.values(this.rules.outfits).map(({ item }) => item).filter(Boolean));
    const uniform = this.outfitItem(1);
    return [uniform, ...new Set(this.items.filter((item) => clothes.has(item) && item !== uniform))];
  }

  /** Something she would like, that she does not have and that can still be bought; null for nothing. */
  wish() {
    const { wish } = this.#tables.rules;
    if (this.full) return null;
    const lists = wish[this.mood()] ?? wish[2];
    const first = this.below(lists.length);
    for (const i of lists.keys()) {
      const open = lists[(first + i) % lists.length].filter((item) => !this.owns(item));
      if (open.length) return this.pick(open);
    }
    return null;
  }

  // --- The week -------------------------------------------------------------

  plan(weekday, activity, locked = false) { this.week[weekday] = { activity, locked }; }

  clearWeek() { this.week.fill(null); }

  today() { return this.weekday === 0 ? 0 : this.week[this.weekday]?.activity ?? 0; }

  // --- Words ----------------------------------------------------------------

  learn(word, path) {
    this.words = this.words.filter((entry) => entry.word !== word);
    this.words.push({ word, path: [...path, ...new Array(6).fill(NONE)].slice(0, 6) });
  }

  /** The words whose choices begin as `path` says. */
  known(path = []) {
    return this.words.filter((entry) => fits(entry.path, path));
  }

  // --- Endings --------------------------------------------------------------

  /** The number of her ending: the first rule that fits. */
  ending() {
    const { rules } = this.#tables.endings[this.girl];
    const top = (stats) => {
      const most = Math.max(...stats.map((n) => this.stat(n)));
      return new Set(stats.filter((n) => this.stat(n) === most));
    };
    const all = Array.from({ length: 12 }, (_, n) => n);
    const first = top(all);
    return rules.find(({ mood, highest, least }) => {
      if (mood !== 0 && mood !== this.mood()) return false;
      const marked = (...marks) => all.filter((n) => marks.includes(highest[n]));
      const among = (stats, best) => stats.length === 0 || stats.some((n) => best.has(n));
      const rest = all.filter((n) => highest[n] !== '1');
      return among(marked('1', '*'), first)
        && among(marked('2', '*'), top(rest))
        && Object.entries(least).every(([stat, value]) => this.stat(Number(stat)) >= value);
    }).ending;
  }

  /** The ending of the PC version, by its own table: a number, or a script of its own. */
  pcEnding() {
    const { stats, rows, columns, highest } = this.#tables.endings.pc.rules;
    const value = (name) => {
      if (name === 'mood') return this.mood();
      if (typeof name === 'number') return this.stat(name);
      const parts = stats[name];
      return Math.trunc(parts.reduce((sum, n) => sum + this.shown(n), 0) / parts.length);
    };
    const tests = { '=': (a, b) => a === b, '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b };
    const side = (x) => (typeof x === 'string' ? value(x) : x);
    const row = rows.find((entry) => entry.if.every(([a, test, b]) => tests[test](value(a), side(b))));
    if (row) return row.ending;
    const best = Object.keys(highest).reduce((a, b) => (value(b) > value(a) ? b : a));
    const [will, social] = Object.entries(columns).map(([name, least]) => value(name) > least);
    return highest[best][will ? (social ? 0 : 1) : (social ? 2 : 3)];
  }
}

/** Does a word's path begin as `wanted` says? NONE fits everything. */
export const fits = (path, wanted) => wanted.every((choice, step) => choice === NONE || choice === path[step]);
