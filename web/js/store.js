// What stays in the browser: options, 18 saved games, the pictures and scenes seen and the quiz records.
// All of it goes into one JSON file and comes back from one.

const FORMAT = 'ayanami-raising-project';
const VERSION = 1;
const PREFIX = `${FORMAT}.`;
const SLOTS = 18;

/** Every option with its values, the usual one first. */
export const OPTIONS = {
  bgm: ['middle', 'high', 'off', 'low'],
  se: ['middle', 'high', 'off', 'low'],
  voice: ['middle', 'high', 'off', 'low'],
  output: ['stereo', 'mono'],
  script: ['ps2', 'ds'],
  playerVoice: [true, false],
  voices: ['ps2', 'pc'],
  opening: ['ps2', 'ds'],
  battle: ['ps2', 'ds'],
  movies: [true, false],
  cap: [500, 999],
  theme: ['route', 'classic', 'refrain'],
  reveal: [false, true], // the flowchart shows what was not seen yet
  repeat: ['all', 'one', 'off'], // of the music player
};

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isWhole = (value) => Number.isSafeInteger(value) && value >= 0;
const isAmount = (value) => Number.isSafeInteger(value);
const isName = (value) => value === null || (typeof value === 'string' && value.length > 0 && value.length <= 20);

/** Is this a saved game the engine can go on with? A file from outside may hold anything. */
export function isSave(save, { rules, items }) {
  if (!isObject(save) || !['rei', 'asuka'].includes(save.girl)) return false;
  const { stats, outfits, dates } = rules[save.girl];
  const known = (item) => isWhole(item) && item in items;
  return (save.version === 1 || save.version === 2) // state.js puts a game of version 1 right when it goes on
    && isName(save.surname) && isName(save.firstname)
    && [save.gold, save.at].every(isWhole)
    && Number.isInteger(save.month) && save.month >= 1 && save.month <= 12
    && Number.isInteger(save.day) && save.day >= 1 && save.day <= 31
    && Array.isArray(save.stats) && save.stats.length === stats.length && save.stats.every(isAmount)
    && Object.hasOwn(outfits, save.outfit)
    && Array.isArray(save.room) && save.room.length === 8 && save.room.every(known)
    && Array.isArray(save.items) && save.items.length <= 144 && save.items.every(known)
    && [save.flags, save.values].every((group) => isObject(group) && Object.values(group).every(isAmount))
    && Array.isArray(save.week) && save.week.length === 7
    && save.week.every((day) => day === null || (isWhole(day.activity) && day.activity < 24 && typeof day.locked === 'boolean'))
    && Array.isArray(save.words) && save.words.every((entry) => (
      isObject(entry) && (isWhole(entry.word) || typeof entry.word === 'string') && Array.isArray(entry.path) && entry.path.length === 6 && entry.path.every(isAmount)))
    && Array.isArray(save.drawn) && save.drawn.length === dates.drawn.length
    && save.drawn.every((date) => Array.isArray(date) && date.length === 2 && date.every(isWhole));
}

const isList = (value) => Array.isArray(value) && value.every((entry) => typeof entry === 'string');
const isQuiz = (value) => isObject(value) && [value.level, value.cleared, value.failed, value.left].every(isWhole) && isObject(value.people)
  && Object.values(value.people).every((person) => isObject(person) && [person.played, person.passed, person.right, person.wrong].every(isWhole));

export class Store {
  #storage;
  #data;
  #album;
  #scenes; // the scripts of the flowchart that were played in the story
  blocked = false; // the browser keeps nothing

  /** `data`: rules and items, to check saved games with. */
  constructor(data, storage) {
    this.#data = data;
    this.#storage = storage;
    this.options = this.#checkOptions(this.#read('options'));
    const seen = this.#read('album');
    this.#album = new Set(isList(seen) ? seen : []);
    const scenes = this.#read('scenes');
    this.#scenes = new Set(isList(scenes) ? scenes : []);
    const quiz = this.#read('quiz');
    this.quiz = isQuiz(quiz) ? quiz : null;
    this.blocked = !this.#write('try', 1);
    this.#remove('try');
  }

  #read(key) {
    try {
      return JSON.parse(this.#storage().getItem(PREFIX + key));
    } catch (error) {
      console.error(error);
      return null;
    }
  }

  #write(key, value) {
    try {
      this.#storage().setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.error(error);
      return false;
    }
  }

  #remove(key) {
    try {
      this.#storage().removeItem(PREFIX + key);
    } catch { /* then nothing is there either */ }
  }

  // --- Options ---

  #checkOptions(saved) {
    const options = Object.fromEntries(Object.entries(OPTIONS).map(([name, values]) => (
      [name, values.includes(saved?.[name]) ? saved[name] : values[0]])));
    const volume = saved?.volume;
    options.volume = typeof volume === 'number' && volume >= 0 && volume <= 1 ? volume : 1;
    options.language = typeof saved?.language === 'string' ? saved.language : null;
    return options;
  }

  setOption(name, value) {
    this.options[name] = value;
    return this.#write('options', this.options);
  }

  // --- Saved games ---

  save(slot, state) { return this.#write(`save${slot}`, { ...state.save(), at: Date.now() }); }

  /** The saved game in a slot, or null. */
  load(slot) {
    const save = this.#read(`save${slot}`);
    return save && isSave(save, this.#data) ? save : null;
  }

  saves() { return Array.from({ length: SLOTS }, (_, slot) => this.load(slot)); }

  /** Add money to a saved game, for a prize. */
  reward(slot, amount, most) {
    const save = this.load(slot);
    return this.#write(`save${slot}`, { ...save, gold: Math.min(most, save.gold + amount) });
  }

  // --- Album and quiz ---

  hasSeen(picture) { return this.#album.has(picture); }

  /** A picture was on the stage. One that came up while the album played a scene `again` does not count as found. */
  see(picture, again = false) {
    if (again || this.#album.has(picture)) return;
    this.#album.add(picture);
    this.#write('album', [...this.#album]);
  }

  hasPlayed(script) { return this.#scenes.has(script); }

  visit(script) {
    if (this.#scenes.has(script)) return;
    this.#scenes.add(script);
    this.#write('scenes', [...this.#scenes]);
  }

  saveQuiz(quiz) {
    this.quiz = quiz;
    return quiz ? this.#write('quiz', quiz) : this.#remove('quiz');
  }

  // --- One file ---

  export() {
    return JSON.stringify({
      format: FORMAT, version: VERSION, options: this.options, saves: this.saves(), album: [...this.#album], scenes: [...this.#scenes], quiz: this.quiz,
    });
  }

  /** Replace everything with what a file holds. False when it is not one of ours; then nothing changes. The first files had no `scenes`. */
  import(string) {
    let file;
    try {
      file = JSON.parse(string);
    } catch {
      return false;
    }
    const { scenes = [] } = file ?? {};
    if (!isObject(file) || file.format !== FORMAT || file.version !== VERSION
      || !Array.isArray(file.saves) || file.saves.length !== SLOTS
      || !file.saves.every((save) => save === null || isSave(save, this.#data))
      || !isList(file.album) || !isList(scenes) || !(file.quiz === null || isQuiz(file.quiz))) return false;
    this.options = this.#checkOptions(file.options);
    this.#album = new Set(file.album);
    this.#scenes = new Set(scenes);
    this.quiz = file.quiz;
    const done = [
      this.#write('options', this.options), this.#write('album', file.album), this.#write('scenes', scenes),
      ...file.saves.map((save, slot) => (save ? this.#write(`save${slot}`, save) : (this.#remove(`save${slot}`), true))),
    ];
    this.saveQuiz(file.quiz);
    this.blocked = !done.every(Boolean);
    return true;
  }
}
