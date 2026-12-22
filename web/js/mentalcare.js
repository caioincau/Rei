// The word conversations: the player gives Rei a word, she asks what it is, and what she learns turns up
// later in scenes and phone messages. The questions are data/mentalcare.json, the messages data/talk.json.

import { NONE } from './state.js';

const SUGGESTIONS = 150; // the first 99 are topics, so one time in three she suggests nothing
const LAST_TOPIC = 99;
const TRIES = 5;
const STEPS = 6;
export const WORD = { left: 0, typed: 1, suggested: 2, unknown: 3 };

/** Two spellings are the same word whatever their width, capitals, spaces and long marks. */
const plain = (word) => word.normalize('NFKC').toLowerCase().replace(/[\s\u30fc\u002d\u2010\u2015\u007e\u301c]/g, '');

export class Mind {
  #data;
  #texts;

  constructor(data, texts) {
    this.#data = data;
    this.#texts = texts;
  }

  /** A word is a topic's number or what the player typed. */
  name(word) { return typeof word === 'number' ? this.#spellings(word)[0] : word; }

  #spellings(topic) { return this.#texts.text(`word:${topic}`).split('\n'); }

  topic(word) {
    if (typeof word === 'number') return word;
    if (!word) return null;
    const wanted = plain(word);
    for (let topic = 1; topic <= this.#data.mentalcare.topics; topic++) {
      if (this.#spellings(topic).some((spelling) => plain(spelling) === wanted)) return topic;
    }
    return null;
  }

  *enter(engine) {
    const offered = 1 + engine.below(SUGGESTIONS);
    const suggested = offered <= LAST_TOPIC ? offered : null;
    const typed = yield* engine.menu('word', { suggested, mind: this });
    if (typed === null) return { result: WORD.left, word: null };
    if (typed === suggested) return { result: WORD.suggested, word: suggested };
    return { result: WORD.typed, word: this.topic(typed) ?? typed };
  }

  /** She asks until she knows what the word is. Gives the choices made, or null when the player leaves. */
  *converse(engine, word) {
    const { lists, questions, root } = this.#data.mentalcare;
    const said = this.name(word);
    const first = { id: 'question:root', list: root };
    const asked = [first];
    const path = [];
    while (true) {
      const { id, list, node } = asked.at(-1);
      const pc = node?.pc_voice !== undefined && engine.options.voices === 'pc';
      yield* this.#ask(engine, pc ? `${id}@pc` : id, { said }, pc ? node.pc_voice : node?.voice);
      const { choices } = lists[list];
      const back = choices.length;
      const labels = choices.map((_, n) => ({ id: `choice:${list}.${n}`, label: this.#texts.text(`choice:${list}.${n}`) }));
      labels.push({ id: 'ui:button.cancel', label: this.#texts.text('ui:button.cancel') });
      const n = yield* engine.menu('choice', { x: 125, y: 140, start: -1, cancel: back, choices: labels, columns: labels.length > 7 ? 2 : 1 });
      if (n === back) {
        asked.pop();
        path.pop();
        if (asked.length === 0) return null;
        continue;
      }
      path.push(n);
      const next = choices[n];
      if (next === null) {
        yield* this.#ask(engine, `answer:${list}`, { said, ...this.#chosen(asked, path) });
        return this.#full(path);
      }
      const node2 = questions[next];
      if (node2.mood) {
        yield* this.#ask(engine, `answer:mood${next}.${engine.state.mood()}`, { said });
        return this.#full(path);
      }
      if (node2.family && this.#hurts(engine.state, node2.family)) {
        const { favour } = node2.family;
        engine.state.flags.family = 1;
        yield* this.#ask(engine, `answer:family.${engine.state.shown(15) >= favour ? 0 : 1}`, { said });
        return this.#full(path);
      }
      asked.push({ id: `question:${next}`, list: node2.list, node: node2 });
    }
  }

  #hurts(state, { mood }) { return state.mood() === mood && !state.flags.family; }

  #full(path) { return [...path, ...new Array(STEPS).fill(NONE)].slice(0, STEPS); }

  /** {topic1} to {topic6}: how she puts each choice. Ids, so that a sentence and its pieces are in one language. */
  #chosen(asked, path) {
    return Object.fromEntries(path.map((n, step) => {
      const id = `choice:${asked[step].list}.${n}`;
      return [`topic${step + 1}`, { id: this.#texts.has(`${id}.word`) ? `${id}.word` : id }];
    }));
  }

  /** The lists a finished path went through, for #chosen. */
  #asked(path) {
    const { lists, questions, root } = this.#data.mentalcare;
    const asked = [];
    for (let list = root, step = 0; list !== undefined && path[step] !== undefined && path[step] !== NONE; step++) {
      asked.push({ list });
      list = questions[lists[list].choices[path[step]]]?.list;
    }
    return asked;
  }

  *#ask(engine, id, values, voice) {
    engine.view.window.open = true;
    if (voice !== undefined) yield* engine.playVoice(`voice${voice}`);
    yield* engine.op0a(id, values);
    if (id.startsWith('answer')) yield* engine.op0b();
  }

  /** A line she says about a word she learned, and what the player answers. Null when nothing fits. */
  talk(state) {
    const { column, patterns } = this.#data.talk;
    if (state.words.length === 0) return null;
    for (let i = 0; i < TRIES; i++) {
      const { word, path } = state.pick(state.words);
      const row = patterns.findIndex((pattern) => pattern.every((choice, step) => choice === NONE || choice === path[step]));
      if (row < 0) continue;
      const id = `talk:${row}.${column[state.mood()]}`;
      const asked = this.#asked(path);
      const values = { said: this.name(word), surname: state.surname ?? this.#texts.text('ui:player.surname'), ...this.#chosen(asked, path.slice(0, asked.length)) };
      return { her: this.#texts.text(`${id}.her`, values), you: this.#texts.text(`${id}.you`, values) };
    }
    return null;
  }
}
