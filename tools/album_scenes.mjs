// Finds out what each scene of the album needs to show its picture: many ask for her abilities, her clothes or
// something that happened before. Writes data/replays.json, { picture: what to set before the scene, or null when
// nothing worked and there is no replay }. Pictures whose scene needs nothing are not in it.
//   node tools/album_scenes.mjs [seconds] [--all]   without --all it keeps what it found before

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { data, randomFrom, run, setUp } from './campaign.mjs';
import * as texts from '../web/js/i18n.js';

const ENDLESS = 60000; // frames; the longest scene takes a player who only presses on far fewer
const SEEDS = 10; // how often a setting is played: scenes have choices and chances of their own
const AMOUNTS = [0, 20, 40, 60, 80, 100, 120, 160, 200, 250, 300, 400, 500];
const READ = { flag: [0x50, 1], flag2: [0x51, 0], value: [0x5a, 1], stat: [0x52, 1], item: [0x79, 1], mood: [0x59, 0], activity: [0x4d, 0], outfit: [0x55, 0] };
const FILE = new URL('../data/replays.json', import.meta.url);
const all = process.argv.includes('--all');
// Three that are too rare to be found by trying: one asks for six things at once, two start on one day in twenty.
const GIVEN = {
  scr_ea071: { values: { 14: 1, 15: 1, 16: 1, 35: 1 }, stats: { 4: 50, 5: 400, 12: 200 }, date: [6, 26] },
  scr_ea084: { stats: { 15: 200 }, date: [6, 26], from: 7 },
  scr_es118: { stats: { 15: 200 }, from: 20 },
};
const seconds = Number(process.argv.slice(2).find((word) => Number(word)) ?? 50);
const known = !all && existsSync(FILE) ? JSON.parse(readFileSync(FILE)) : {};

await texts.start('ja');
await texts.need('ui', 'story', 'ds', 'quiz');

const cached = new Map();
/** What the scripts read: flags, values and stats by number. */
function reads(girl, names) {
  const key = `${girl} ${[...names].sort()}`;
  if (cached.has(key)) return cached.get(key);
  const found = Object.fromEntries(Object.keys(READ).map((kind) => [kind, new Set()]));
  for (const name of names) {
    for (const line of data.scripts[girl][name]) {
      for (const [kind, [opcode, at]] of Object.entries(READ)) if (line[0] === opcode) found[kind.replace('2', '')].add(line[1 + at]);
    }
  }
  cached.set(key, found);
  return found;
}

/** Play a scene until its picture comes, or to its `end`. A made-up past can lock a scene in a loop; that one is of no use. */
function play(girl, script, when, seed, picture, end = false) {
  const set = setUp({ seed });
  const state = set.engine.newState(girl);
  state.set(when);
  const ran = new Set();
  let ticks = 0;
  set.engine.replay(state, script, when.from);
  run(set, () => { ran.add(set.engine.script); return ++ticks > ENDLESS || (!end && set.shown.has(picture)); });
  return { shows: set.shown.has(picture), ran, endless: ticks > ENDLESS };
}

function rate(girl, script, when, picture, seeds = SEEDS) {
  let shows = 0;
  const ran = new Set();
  for (let seed = 1; seed <= seeds; seed++) {
    const played = play(girl, script, when, seed, picture);
    if (played.shows) shows++;
    played.ran.forEach((name) => ran.add(name));
  }
  return { shows, ran };
}

const dates = randomFrom(11);
/** Any day of her time with the player, counted from the first of April. */
const DATES = Object.fromEntries([['rei', 1], ['asuka', 70]].map(([girl, first]) => [girl, () => {
  const date = new Date(Date.UTC(2023, 3, 1 + first + Math.floor(dates() * (357 - first))));
  return [date.getUTCMonth() + 1, date.getUTCDate()];
}]));

function* parts(when) {
  for (const [group, entries] of Object.entries(when)) {
    if (typeof entries !== 'object' || Array.isArray(entries)) yield [group];
    else for (const key of Object.keys(entries)) yield [group, key];
  }
}
function without(when, [group, key]) {
  const less = structuredClone(when);
  if (key === undefined) delete less[group];
  else delete less[group][key];
  if (key !== undefined && Object.keys(less[group]).length === 0) delete less[group];
  return less;
}

const entries = Object.entries(data.album).flatMap(([list, all]) => all.filter(({ picture, script }) => picture && script)
  .map((entry) => ({ ...entry, girl: list.startsWith('asuka') ? 'asuka' : 'rei' })));
const open = [];
const replays = {};
for (const entry of entries) {
  const past = GIVEN[entry.script] ?? known[entry.picture];
  if (past && [1, 2, 3, 4, 5, 6].some((n) => play(entry.girl, entry.script, past, n, entry.picture, true).endless)) console.log(`${entry.script} can go round for ever with ${JSON.stringify(past)}`);
  const { shows, ran } = rate(entry.girl, entry.script, past ?? {}, entry.picture);
  if (shows && past) replays[entry.picture] = past;
  if (!shows) open.push({ ...entry, ran, random: randomFrom(entry.picture.length * 7919 + open.length) });
}
console.log(`${entries.length} scenes, ${open.length} need something`);

const until = performance.now() + seconds * 1000;
while (open.length && performance.now() < until) {
  for (const entry of [...open]) {
    const { girl, script, picture, ran, random } = entry;
    const pick = (list) => list[Math.floor(random() * list.length)];
    const { flag, value, stat, item, mood, activity } = reads(girl, ran);
    const when = {};
    if (flag.size) when.flags = Object.fromEntries([...flag].map((n) => [n, pick([0, 1, 1, 2, 3])]));
    if (value.size) when.values = Object.fromEntries([...value].map((n) => [n, pick([0, 1, 2, 3, 4, 5])]));
    if (random() < 0.7) when.stats = Object.fromEntries(Array.from({ length: 23 }, (_, n) => n).filter((n) => stat.has(n) || random() < 0.3).map((n) => [n, pick(AMOUNTS)]));
    if (mood.size && random() < 0.8) { // a mood asks for several abilities at once
      const { stats, flag: her } = pick(data.rules.moods);
      when.stats = { ...when.stats, 12: 0, ...Object.fromEntries(stats.map(([n, low, high]) => [n, low || Math.min(high, 20)])) };
      if (her) when.flags = { ...when.flags, [her[girl]]: 1 };
    }
    if (item.size && random() < 0.5) when.items = [pick([...item])];
    if (activity.size && random() < 0.8) when.activity = Math.floor(random() * 24);
    if (random() < 0.8) when.date = DATES[girl]();
    if (random() < 0.5) when.outfit = Number(pick(Object.keys(data.rules[girl].outfits)));
    const seed = 1 + Math.floor(random() * 1000);
    const first = play(girl, script, when, seed, picture);
    first.ran.forEach((name) => ran.add(name));
    if (!first.shows) continue;
    // It works: keep only what it needs, and make it work as often as it can.
    let best = when;
    let { shows } = rate(girl, script, best, picture);
    for (const part of [...parts(best)]) {
      const less = without(best, part);
      const now = rate(girl, script, less, picture).shows;
      if (now >= shows && now > 0) [best, shows] = [less, now];
    }
    if (!shows || [1, 2, 3, 4, 5, 6].some((n) => play(girl, script, best, n, picture, true).endless)) continue;
    replays[picture] = best;
    open.splice(open.indexOf(entry), 1);
  }
}
for (const { picture } of open) replays[picture] = null;
const sorted = Object.fromEntries(Object.entries(replays).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(FILE, `{\n${Object.entries(sorted).map(([picture, when]) => `${JSON.stringify(picture)}: ${JSON.stringify(when)}`).join(',\n')}\n}\n`);
console.log(`${Object.values(replays).filter(Boolean).length} found; nothing worked for ${open.map(({ picture, script }) => `${script}:${picture}`).join(' ') || 'none'}`);
