// The game's words: which languages there are, every text by its id, and where lines break.
// A language is an entry in data/lang/index.json and its text files. Nothing here knows a language by name.

import { json } from './assets.js';

const FOLDER = 'data/lang/';
const FILES = { ui: '-ui', story: '', ds: '-ds', quiz: '-quiz' }; // a part of the text, and what its file is called

const files = new Map(); // file name: a promise of its texts
let languages; // the first one is the original. One marked `complete` lacks nothing, others take what they lack from the one named in `rest`, else from the original
let state = { language: null, parts: ['ui'], layers: [] }; // layers: where to look, in order, as [language, texts]
let queue = Promise.resolve();
let wanted = state.parts; // the parts `need` asked for last

function read(language, part) {
  const file = `${FOLDER}${language.id}${FILES[part]}.json`;
  if (!files.has(file)) {
    // The interface shows first. The rest is large and comes behind the pictures.
    files.set(file, json(file, { priority: part === 'ui' ? 'auto' : 'low' }).catch((error) => {
      files.delete(file); // so the next try asks for it again
      throw error;
    }));
  }
  return files.get(file);
}

/** The languages the game needs for one: itself, then those that have what it lacks. */
function sources(language) {
  const all = [...new Set([language, languages.find(({ id }) => id === language.rest), languages[0]])].filter(Boolean);
  const whole = all.findIndex(({ complete }) => complete);
  return whole < 0 ? all : all.slice(0, whole + 1);
}

/** Change language or parts once their files are here. One change at a time; one that fails changes nothing. */
function update(change) {
  const done = queue.then(async () => {
    const next = { ...state, ...change };
    next.layers = await Promise.all(sources(next.language).flatMap((language) => (
      next.parts.filter((part) => language.parts.includes(part)).map(async (part) => [language, await read(language, part)]))));
    state = next;
  });
  queue = done.catch(() => {});
  return done;
}

/** Load the list of languages, then the interface in `saved`, else in the device's language, which is the first one the browser
    prefers. A device in a language the game does not have gets the one marked `fallback`. */
export async function start(saved, preferred = navigator.languages) {
  ({ languages } = await json(`${FOLDER}index.json`));
  const named = (tag) => languages.find(({ id }) => id === tag) ?? languages.find(({ id }) => id === tag?.split('-')[0]);
  await update({ language: named(saved) ?? named(preferred[0]) ?? languages.find(({ fallback }) => fallback) ?? languages[0] });
  return languages;
}

export const language = () => state.language;

/** The language whose pictures the game shows: a translation with a `rest` has none of its own. */
export const pictures = () => state.language.rest ?? state.language.id;

export const choose = (id) => update({ language: languages.find((entry) => entry.id === id) });

/** Have these parts ready: 'ui', 'story', 'quiz', 'ds'. The first part that has a text decides, so the DS version's
    script is need('ui', 'ds', 'story') and the PS2's need('ui', 'story'). */
export function need(...parts) {
  wanted = parts;
  return update({ parts });
}

/** Are they here? */
export const ready = () => wanted.every((part) => state.parts.includes(part));

/** The font for text in a language, as CSS. The original's is always there too, for names that stay as they are. */
export function font(id = state.language.id) {
  return [...new Set([languages.find((entry) => entry.id === id), languages[0]])].map((entry) => entry.font).join(', ');
}

// A translation leaves out what it does not have. "" is an empty page.
const find = (id, layers = state.layers) => layers.find(([, texts]) => id in texts);

/** Where to look for a line. Other texts that go into it, as values { id }, have to be in its language:
    when the translation lacks one of them, or the line, all of it is in the next language that has it. */
function layersFor(id, values, layers = state.layers) {
  const found = find(id, layers);
  const line = found && [found[1][id]].flat().join('\n');
  const mixed = found && Object.entries(values).some(([name, value]) => {
    const part = value?.id !== undefined && line.includes(`{${name}}`) && find(value.id, layers);
    return part && part[1][value.id] && part[0] !== found[0];
  });
  return mixed ? layersFor(id, values, layers.filter(([from]) => from !== layers[0][0])) : layers;
}

/** The pages of a line: nearly always one, but the DS says a few PS2 lines in two, and so may a translation.
    `values` fills a text's {places}, with a string or with another text, { id }; a place without a value stays as it is. */
export function pages(id, values = {}) {
  const layers = layersFor(id, values);
  const found = find(id, layers);
  if (!found) {
    console.error(`No text has the id ${id}`);
    return [id];
  }
  const filled = (value) => (value?.id === undefined ? value : find(value.id, layers)?.[1][value.id]);
  const capital = (word) => word && word[0].toUpperCase() + word.slice(1);
  return [found[1][id]].flat().map((page) => page.replace(/\{(\w+)\}/g, (place, name, at) => {
    const word = filled(values[name]) ?? place;
    const opens = found[0] !== languages[0] && /^(said|topic\d)$/.test(name) && /(^|[^.][.!?] )[¿¡]*$/.test(page.slice(0, at)); // names stay as the player typed them
    return opens ? capital(word) : word;
  }));
}

/** Is there a text with this id? */
export const has = (id) => Boolean(find(id));

export const text = (id, values) => pages(id, values).join('\n');

/** The language a text is really in: another one than the player's while a translation is not complete. */
export const languageOf = (id, values = {}) => (find(id, layersFor(id, values))?.[0] ?? state.language).id;

/** Fill in a page: data-text="id" is an element's text, data-label="id" its spoken name, data-alt="id" what a picture shows.
    A picture with words in it has its files beside it, data-src and data-src-en: tools/build_web.py writes them. */
export function translate(root) {
  for (const element of root.querySelectorAll('[data-text], [data-label], [data-alt]')) {
    const { text: id, label, alt } = element.dataset;
    if (id) element.textContent = text(id);
    if (label) element.setAttribute('aria-label', text(label));
    if (alt) element.alt = text(alt);
    const from = languageOf(id ?? label ?? alt);
    if (from === state.language.id) element.removeAttribute('lang');
    else element.lang = from;
  }
  for (const picture of root.querySelectorAll('[data-src]:not([data-wait] *)')) {
    const file = picture.getAttribute(`data-src-${pictures()}`) ?? picture.dataset.src;
    if (picture.getAttribute('src') !== file) picture.src = file;
  }
}

// --- Lines --------------------------------------------------------------------

// The PS2 program's two lists: what may not start a line, and what may not end one. 々 and ― are ours.
const NO_START = new Set('･:;?!\'">)]}｡.､｣,％%々―ー…：；？！゛゜‐’”）〕］｝〉》」』】。．，、ぁぃぅぇぉっゃゅょァィゥェォッャュョ»');
const NO_END = new Set('([{<｢‘“（〔［｛〈《「『【«');
const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff01-\uff9f\uffe0-\uffe6\u{20000}-\u{3fffd}]/u;

/** May a line end between these two characters? Chinese and Japanese may break anywhere, other words stay whole. */
function breaks(before, after) {
  if (after === ' ') return false; // the space goes with the line it ends
  if (before === ' ') return after !== '–' && after !== '—';
  if (NO_START.has(after) || NO_END.has(before) || /\p{M}/u.test(after)) return false;
  return WIDE.test(before) || WIDE.test(after) || /[-–—]/.test(before);
}

/** A name for a box of two rows: one written with middle dots breaks after its last dot, not inside a word. */
export const nameRows = (name) => name.replace(/\u30fb(?=[^\u30fb]+$)/, '$&\n');

/** Split a text into lines no wider than `width`; `measure` gives the width of a string. A line keeps its last space.
    As on the PS2, one closing mark may stick out rather than take a word to the next line. */
export function wrap(string, width, measure) {
  const lines = [];
  for (const paragraph of string.split('\n')) {
    const letters = [...paragraph];
    const canEnd = (end) => end === letters.length || breaks(letters[end - 1], letters[end]);
    let start = 0;
    do {
      let end = start;
      for (let line = ''; end < letters.length; end++) {
        line += letters[end];
        if (letters[end] !== ' ' && measure(line) > width) break;
      }
      if (end < letters.length) {
        const full = Math.max(end, start + 1); // at least one letter, however narrow the space
        end = NO_START.has(letters[full]) && canEnd(full + 1) ? full + 1 : full;
        while (end > start && !canEnd(end)) end--;
        if (end === start) end = full; // one word longer than a line
      }
      lines.push(letters.slice(start, end).join(''));
      start = end;
    } while (start < letters.length);
  }
  return lines;
}

/** The place in a text after one more step of typing: one wide character, or two narrow ones. */
export function type(string, shown) {
  const next = string.codePointAt(shown);
  if (next === undefined) return shown;
  const after = shown + (next > 0xffff ? 2 : 1);
  return next < 0x530 && string.codePointAt(after) < 0x530 ? after + 1 : after;
}
