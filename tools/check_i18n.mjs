// Tests web/js/i18n.js with the real texts and with a made-up language that only exists here.
//   node tools/check_i18n.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const real = (path) => JSON.parse(readFileSync(new URL(path, root)));
const index = real('data/lang/index.json');
index.languages.push({ id: 'xx', label: 'Test', parts: ['ui', 'story'], font: 'Test Sans' });
index.languages.push({ id: 'yy', label: 'Test with English', parts: ['ui', 'story'], font: 'Test Sans', rest: 'en' });

const lang = 'data/lang/';
const made = {
  [`${lang}index.json`]: index,
  [`${lang}xx-ui.json`]: { 'ui:menu.save': 'Keep', 'ui:price': '{price} coins, {unknown}' },
  [`${lang}xx.json`]: { 'scr_la001:1': 'Rei: Fine.', 'as_monday:42': 'Me: A schedule.', 'scr_la001:2': ['Me: First.', 'Me: Then, {firstname}.'],
    'answer:9': 'So {said} is {topic1}.', 'answer:10': '{said}. {topic1}, {said}... {said}, {surname}.', 'answer:11': '¿{said}? ¡{topic1}!',
    'choice:0.0.word': 'food' },
  [`${lang}yy-ui.json`]: { 'ui:menu.save': 'Keep' },
  [`${lang}yy.json`]: { 'scr_la001:1': 'Rei: Fine.', 'scr_da12:2': '', 'answer:9': 'So {said} is {topic1}.', 'choice:0.0.word': 'food' },
};
let offline = false;
let slow = null; // a file that arrives last
const asked = [];
globalThis.fetch = async (url) => {
  asked.push(url);
  if (offline) throw new TypeError('offline');
  if (url === slow) await new Promise((done) => { setTimeout(done, 30); });
  return { ok: true, json: async () => made[url] ?? real(url) };
};
const silent = console.error;
const i18n = await import(new URL('web/js/i18n.js', root));
const { choose, font, language, languageOf, need, pages, start, text, type, wrap } = i18n;
const ja = { ...real('data/lang/ja.json'), ...real('data/lang/ja-ui.json') };
const ds = real('data/lang/ja-ds.json');

const tests = {
  async 'the first visit follows the device, in English when the game lacks its language, later ones the choice'() {
    for (const [saved, browser, expected] of [
      [undefined, ['en-GB', 'ja'], 'en'], [null, ['ja-JP', 'en'], 'ja'], [null, ['fr', 'ja-JP'], 'en'], [null, ['fr-CA', 'de'], 'en'], [undefined, [], 'en'],
      ['ja', ['en'], 'ja'], ['en', ['ja'], 'en'], ['gone', ['ja'], 'ja'],
    ]) {
      await start(saved, browser);
      assert.equal(language().id, expected, `${saved} ${browser}`);
    }
  },
  async 'the title screen loads the interface only'() {
    asked.length = 0;
    await start('ja', []);
    assert(!asked.some((url) => url.endsWith('ja.json')));
  },
  async 'a language is only a list entry and its files'() {
    await start('xx', []);
    await need('ui', 'story');
    assert.equal(text('ui:menu.save'), 'Keep');
    assert.equal(text('scr_la001:1'), 'Rei: Fine.');
    assert.equal(languageOf('scr_la001:1'), 'xx');
    assert.equal(font(), `Test Sans, ${index.languages[0].font}`);
    assert.equal(font('ja'), index.languages[0].font);
  },
  async 'a translation shows the pictures of the language it takes the rest from'() {
    for (const [id, expected] of [['yy', 'en'], ['xx', 'xx'], ['en', 'en'], ['ja', 'ja']]) {
      await choose(id);
      assert.equal(i18n.pictures(), expected, id);
    }
    await choose('xx');
  },
  async 'a complete translation comes without the Japanese, and the words of the story after the interface'() {
    const again = await import(`${new URL('web/js/i18n.js', root)}?complete`);
    asked.length = 0;
    await again.start('en', []);
    assert(again.ready());
    const coming = again.need('ui', 'ds', 'story', 'quiz');
    assert(!again.ready());
    assert.equal(again.text('ui:menu.save'), real('data/lang/en-ui.json')['ui:menu.save']);
    await coming;
    assert(again.ready());
    assert.deepEqual(asked.filter((url) => url.includes('/ja')), []);
    for (const part of ['ja', 'ja-ui', 'ja-ds', 'ja-quiz']) for (const id of Object.keys(real(`data/lang/${part}.json`))) assert(again.languageOf(id) === 'en' && again.has(id), id);
  },
  'what it lacks comes from the Japanese'() {
    assert.equal(text('ui:menu.load'), 'Load');
    assert.equal(text('scr_la001:0', { surname: 'A' }), ja['scr_la001:0'].replace('{surname}', 'A'));
    assert.equal(languageOf('scr_la001:0'), 'ja');
  },
  'places are filled, unknown ones stay'() {
    assert.equal(text('ui:price', { price: 0 }), '0 coins, {unknown}');
    assert.deepEqual(pages('scr_la001:2', { firstname: '$&' }), ['Me: First.', 'Me: Then, $&.']);
  },
  'a sentence and the texts that go into it are in one language'() {
    const [there, missing] = [{ topic1: { id: 'choice:0.0.word' }, said: 'tea' }, { topic1: { id: 'choice:0.1' }, said: 'tea' }];
    assert.equal(text('answer:9', there), 'So tea is food.');
    assert.equal(languageOf('answer:9', there), 'xx');
    const original = ja['answer:9'].replace(/\{(\w+)\}/g, (place, name) => ({ said: 'tea', topic1: ja['choice:0.1'] })[name] ?? place);
    assert.equal(text('answer:9', missing), original);
    assert.equal(languageOf('answer:9', missing), 'ja');
  },
  'a word that opens a translated sentence gets a capital letter'() {
    assert.equal(text('answer:10', { said: 'tea', topic1: { id: 'choice:0.0.word' }, surname: 'de Wit' }), 'Tea. Food, tea... tea, de Wit.');
    assert.equal(text('answer:9', { said: 'tea' }), 'So tea is {topic1}.');
    assert.equal(text('answer:11', { said: 'tea', topic1: { id: 'choice:0.0.word' } }), '¿Tea? ¡Food!'); // also behind the marks that open one in Spanish
  },
  async 'or from the language it names, and then the Japanese is not fetched'() {
    const again = await import(`${new URL('web/js/i18n.js', root)}?rest`);
    const en = { ...real('data/lang/en.json'), ...real('data/lang/en-ui.json') };
    asked.length = 0;
    await again.start('yy', []);
    await again.need('ui', 'story');
    assert.deepEqual(asked.filter((url) => url.includes('/ja')), []);
    assert.equal(again.text('ui:menu.save'), 'Keep');
    assert.equal(again.text('ui:menu.load'), en['ui:menu.load']);
    assert.equal(again.text('scr_la001:0', { surname: 'A' }), en['scr_la001:0'].replaceAll('{surname}', 'A'));
    assert.equal(again.languageOf('scr_la001:0'), 'en');
    assert.equal(again.text('scr_da12:2'), ''); // an empty page of its own
    assert.equal(again.text('answer:9', { topic1: { id: 'choice:0.0.word' }, said: 'tea' }), 'So tea is food.');
    const missing = { topic1: { id: 'choice:0.1' }, said: 'tea' };
    assert.equal(again.languageOf('answer:9', missing), 'en');
    assert.equal(again.text('answer:9', missing), en['answer:9'].replace('{said}', 'tea')); // the English has no {topic1}
  },
  'an empty page stays empty, and an unknown id is reported'() {
    assert.equal(ja['scr_da12:2'], '');
    assert.equal(text('scr_da12:2'), '');
    let said = 0;
    console.error = () => { said++; };
    assert.equal(text('nothing:0'), 'nothing:0');
    console.error = silent;
    assert.equal(said, 1);
  },
  async 'the DS script changes the lines that differ, but a translation comes before Japanese'() {
    await choose('ja');
    await need('ui', 'ds', 'story');
    for (const id of Object.keys(ja)) assert.deepEqual(pages(id), [ds[id] ?? ja[id]].flat(), id);
    await choose('xx');
    assert.equal(text('as_monday:42'), 'Me: A schedule.');
    assert.equal(text('as_monday:44'), ds['as_monday:44']);
    await need('ui', 'story');
    assert.equal(text('as_monday:44'), ja['as_monday:44']);
  },
  async 'changes made at the same time all count, the last choice wins'() {
    await start('ja', []);
    slow = `${lang}xx-ui.json`;
    await Promise.all([choose('xx'), need('ui', 'quiz'), choose('en')]);
    assert.equal(language().id, 'en');
    assert.equal(text('quiz:genre.0'), real('data/lang/en-quiz.json')['quiz:genre.0']);
  },
  async 'without a connection everything stays as it was, and a second try works'() {
    const again = await import(`${new URL('web/js/i18n.js', root)}?fresh`);
    await again.start('ja', []);
    offline = true;
    await assert.rejects(again.choose('xx'));
    await assert.rejects(again.need('ui', 'story'));
    assert(!again.ready());
    assert.equal(again.language().id, 'ja');
    assert.equal(again.text('ui:menu.save'), 'Save');
    offline = false;
    await again.choose('xx');
    assert.equal(again.text('ui:menu.save'), 'Keep');
    await again.need('ui', 'story');
    assert(again.ready());
  },
  'Japanese lines break where the PS2 breaks them'() {
    let same = 0;
    let all = 0;
    for (const [id, line] of Object.entries(ja)) {
      if (!/^[^.]+:\d+$/.test(id) || /^(word|stat):/.test(id)) continue;
      const shown = line.replaceAll('{surname}', '名無').replaceAll('{firstname}', '次郎');
      const ours = wrap(shown, 450, (string) => em(string) * 20);
      const theirs = ps2Lines(shown, 450, 20);
      assert.equal(ours.join(''), shown.replaceAll('\n', ''), id);
      assert(ours.length <= theirs.length, id);
      all++;
      if (ours.join('\n') === theirs.join('\n')) same++;
    }
    // The rest: the PS2 goes back one letter too far at an opening bracket, and splits a run of ！.
    assert(all - same <= 40, `${all - same} of ${all} lines break elsewhere`);
    return `${same} of ${all} the same`;
  },
  'other languages keep their words whole'() {
    const width = (string) => string.length;
    assert.deepEqual(wrap('Rei: I will go to school today.', 12, width), ['Rei: I will ', 'go to school ', 'today.']);
    assert.deepEqual(wrap('Аянами: Сегодня я иду в школу.', 15, width), ['Аянами: Сегодня ', 'я иду в школу.']);
    assert.deepEqual(wrap("don't stop “now”, please", 9, width), ["don't ", 'stop ', '“now”, ', 'please']);
    assert.deepEqual(wrap('one two — three', 7, width), ['one ', 'two — ', 'three']); // a dash does not start a line
    assert.deepEqual(wrap('self-made man', 7, width), ['self-', 'made ', 'man']);
    assert.deepEqual(wrap('Unbelievable', 5, width), ['Unbel', 'ievab', 'le']);
    assert.deepEqual(wrap('NERV本部へ', 5, width), ['NERV本', '部へ']);
    assert.deepEqual(wrap('a\n\nb', 5, width), ['a', '', 'b']);
    assert.deepEqual(wrap('', 5, width), ['']);
    assert.deepEqual(wrap('ab', 0, width), ['a', 'b']);
    assert.deepEqual(wrap('10\u00a0000 yen', 6, width), ['10\u00a0000 ', 'yen']);
  },
  'typing takes one wide letter or two narrow ones at a time'() {
    const steps = (string) => { let n = 0; for (let at = 0; at < string.length; n++) at = type(string, at); return n; };
    assert.equal(steps('綾波「はい」'), 6);
    assert.equal(steps('Аянами: Да.'), 6);
    assert.equal(steps('𠮷a'), 2);
    assert.equal(type('ab', 2), 2);
  },
};

const em = (string) => [...string].reduce((sum, letter) => sum + (/[\0-\xff]/.test(letter) ? 0.5 : 1), 0);

/** StrKinsokuLine from the PS2 program (0x195f70), step by step. */
function ps2Lines(string, width, size) {
  const notFirst = new Set('･:;?!\'">)]}｡.､｣ー…：；？！゛゜‐’”）〕］｝〉》」』】。．，、ぁぃぅぇぉっゃゅょァィゥェォッャュョ');
  const notLast = new Set('([{<｢‘“（〔［｛〈《「『【');
  const lines = [];
  for (const paragraph of string.split('\n')) {
    let rest = [...paragraph];
    while (em(rest.join('')) * size > width) {
      const mark = (n) => (notLast.has(rest[n]) ? 1 : 0) - (notFirst.has(rest[n]) ? 1 : 0);
      const good = (n) => mark(n - 1) <= 0 && mark(n) >= 0;
      let n = 0;
      let used = 0;
      while (used < width - size / 2) used += em(rest[n++]) * size;
      const back = (from, to) => { for (let k = from; k <= to; k++) if (good(n - k)) return n - k; return n; };
      if (mark(n) < 0 && mark(n + 1) >= 0 && used <= width) n++;
      else if (mark(n) < 0) n = back(1, 3);
      else if (mark(n - 1) > 0) n = back(2, 4);
      lines.push(rest.slice(0, n).join(''));
      rest = rest.slice(n);
      if (!rest.length) break;
    }
    if (rest.length || !paragraph) lines.push(rest.join(''));
  }
  return lines;
}

tests['a name on two rows breaks at its last dot'] = () => {
  const { nameRows } = i18n;
  assert.equal(nameRows('惣流・アスカ・ラングレー'), '惣流・アスカ・\nラングレー');
  assert.equal(nameRows('Asuka Langley Soryu'), 'Asuka Langley Soryu');
};

let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try {
    const note = await test();
    console.log(`ok    ${name}${note ? `: ${note}` : ''}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n      ${error.message.replaceAll('\n', '\n      ')}`);
  }
}
process.exit(failed ? 1 : 0);
