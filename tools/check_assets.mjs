// Tests web/js/assets.js with files that only exist here: what it keeps, what it drops, and what happens on a bad line.
//   node tools/check_assets.mjs
import assert from 'node:assert/strict';
import { Assets } from '../web/js/assets.js';

const MB = 2 ** 20;
const rest = (ms = 5) => new Promise((done) => { setTimeout(done, ms); });
let faults = {}; // address: answers to give before the real one: a status, 'offline', or 'broken' for a file cut short
let asked = [];
globalThis.fetch = async (url, { signal } = {}) => {
  asked.push(url);
  await rest(1);
  signal?.throwIfAborted();
  const fault = faults[url]?.shift();
  if (fault === 'offline') throw new TypeError('Failed to fetch');
  return { ok: typeof fault !== 'number', status: fault ?? 200, arrayBuffer: async () => (fault === 'broken' ? 'broken' : url) };
};
const { setTimeout: later } = globalThis;
globalThis.setTimeout = (go, ms, ...more) => later(go, ms / 100, ...more); // the pauses between tries

/** Sounds of a given size in megabytes. */
function made(sizes, always, renewed = {}, language = undefined) {
  let fails = 0;
  const manifest = Object.fromEntries(Object.keys(sizes).map((id) => [id, { src: `${id}.mp3` }]));
  const assets = new Assets(manifest, {
    always,
    language,
    onFail() { fails++; },
    renew: async () => ({ ...manifest, ...renewed }),
    async decodeSound(from) {
      if (from === 'broken') throw new Error('cannot be decoded');
      return { length: (sizes[from.replace(/(\.new)?\.mp3$/, '')] * MB) / 4, numberOfChannels: 1 };
    },
  });
  return { assets, fails: () => fails };
}
async function until(done) {
  for (let i = 0; i < 400; i++) { if (done()) return; await rest(100); }
  throw new Error('It never came');
}

const tests = {
  async 'what every scene needs stays, the rest makes room'() {
    const sizes = { frame: 1, ...Object.fromEntries(Array.from({ length: 10 }, (_, n) => [`s${n}`, 50])) };
    const { assets } = made(sizes, ['frame']);
    for (const id of Object.keys(sizes)) { assets.want([id]); await until(() => assets.ready(id)); }
    assert.ok(assets.ready('frame'));
    assert.ok(!assets.ready('s0'), 'the oldest is gone');
    assert.ok(assets.ready('s9') && assets.ready('s6'));
  },
  async 'a file that fails is asked for again'() {
    const { assets, fails } = made({ a: 1, b: 1, c: 1 });
    faults = { 'a.mp3': ['offline', 503], 'b.mp3': ['broken'], 'c.mp3': [500, 500, 'offline'] };
    assets.want(['a', 'b', 'c']);
    await until(() => ['a', 'b', 'c'].every((id) => assets.ready(id)));
    assert.equal(fails(), 0);
  },
  async 'when it keeps failing the player is told, and can try again'() {
    const { assets, fails } = made({ a: 1 });
    faults = { 'a.mp3': Array(4).fill('offline') };
    assets.want(['a']);
    await until(() => assets.failed);
    assert.equal(fails(), 1);
    assert.ok(!assets.ready('a'));
    assets.retry();
    await until(() => assets.ready('a'));
    assert.ok(!assets.failed);
  },
  async 'a file fetched ahead of time may fail without a word'() {
    const { assets, fails } = made({ a: 1 });
    faults = { 'a.mp3': ['offline'] };
    assets.want(['a'], { soon: true });
    await rest(300);
    assert.equal(fails(), 0);
    assert.ok(!assets.failed);
    assets.want(['a']);
    await until(() => assets.ready('a'));
  },
  async 'a file that fails ahead of time just when the game starts to wait for it is asked for again'() {
    const { assets, fails } = made({ a: 1 });
    faults = { 'a.mp3': ['offline', 503] };
    assets.want(['a'], { soon: true });
    assets.want(['a']);
    await until(() => assets.ready('a'));
    assert.equal(fails(), 0);
  },
  async 'a file the server does not have stops nothing'() {
    const { assets, fails } = made({ a: 1, b: 1 });
    faults = { 'a.mp3': [404, 404], 'b.mp3': [404, 404] };
    assets.want(['a']);
    assets.want(['b'], { soon: true });
    await until(() => assets.ready('a') && assets.ready('b'));
    assert.equal(assets.get('a'), undefined);
    assert.equal(fails(), 0);
  },
  async 'after an update of the game a file is found under its new name'() {
    const { assets, fails } = made({ a: 1 }, [], { a: { src: 'a.new.mp3' } });
    faults = { 'a.mp3': [404] };
    assets.want(['a']);
    await until(() => assets.ready('a'));
    assert.equal(assets.get('a').src, 'a.new.mp3');
    assert.equal(fails(), 0);
  },
  async 'what the game no longer waits for is stopped, and can be asked for later'() {
    const { assets, fails } = made({ a: 1 });
    faults = { 'a.mp3': Array(3).fill('offline') };
    assets.want(['a']);
    await rest(300);
    assets.leave(['a']);
    await rest(3000);
    assert.ok(!assets.ready('a') && !assets.failed);
    assert.equal(fails(), 0);
    assets.want(['a']);
    await until(() => assets.ready('a'));
  },
  async 'what was given up can be asked for again at once'() {
    const { assets, fails } = made({ a: 1 });
    faults = {};
    assets.want(['a']);
    assets.leave(['a']);
    assets.want(['a']);
    await until(() => assets.ready('a'));
    assert.equal(fails(), 0);
  },
  async 'what the game waits for comes before what it may need'() {
    const { assets } = made(Object.fromEntries(Array.from({ length: 40 }, (_, n) => [`f${n}`, 1])));
    faults = {};
    asked = [];
    assets.want(Array.from({ length: 39 }, (_, n) => `f${n}`), { soon: true });
    assets.want(['f39']);
    await until(() => assets.ready('f39'));
    assert.ok(asked.indexOf('f39.mp3') < 10, `it was number ${asked.indexOf('f39.mp3')}`);
  },
  async 'a picture with words comes in the language of the game'() {
    faults = {};
    let language = 'en';
    const { assets } = made({ a: 1, 'a.en': 1, b: 1, film: 1, 'film.en': 1, film_sound: 1 }, [], {}, () => language);
    assets.want(['a', 'b', 'film']);
    await until(() => assets.ready('a') && assets.ready('b') && assets.ready('film') && assets.get('film_sound'));
    assert.deepEqual(['a', 'b', 'film'].map((id) => assets.get(id).src), ['a.en.mp3', 'b.mp3', 'film.en.mp3']);
    assert.equal(assets.source('a'), 'a.en.mp3');
    language = 'ja';
    assert.ok(!assets.ready('a'));
    assert.equal(assets.get('a').src, 'a.en.mp3', 'the old one stays until the new one is here');
    await until(() => assets.ready('a'));
    assert.equal(assets.get('a').src, 'a.mp3');
  },
  async 'a name without a file is reported once and never waited for'() {
    const { assets } = made({ a: 1 });
    assert.ok(assets.ready('nothing'));
    assert.ok(assets.ready('nothing'));
    assert.equal(errors.filter((line) => line.includes('nothing')).length, 1);
  },
};

const errors = [];
const { error: report } = console;
console.error = (line) => { errors.push(String(line)); };
let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try {
    await test();
    console.log(`ok    ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n      ${error.stack.split('\n').slice(0, 4).join('\n      ')}`);
  }
}
console.error = report;
console.log(`${Object.keys(tests).length - failed} ok, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
