/* Ayanami Raising Project (rei02.exe) — Faithful 33.3 FPS Scenario VM & Subsystem Engine.
   Every coordinate, timing constant, lookup table, calendar rule, blend mode, and opcode
   matches EXEC/rei02.exe (2009 Russian localization of 2001 GAINAX PC release). */
'use strict';

// --- Exact 94 built-in global variables (rei02.exe 0x45d428..0x45da07) ---
// type: 0 = int, 1 = int[], 2 = string
const BUILTIN_GLOBALS = [
  ['select.number', 0, 0, 0],
  ['schedule.count', 0, 0, 0],
  ['schedule.table', 1, 8, 0],
  ['schedule.date', 2, 256, ''],
  ['schedule.mm', 0, 0, 0],
  ['schedule.dd', 0, 0, 0],
  ['schedule.ww', 0, 0, 0],
  ['schedule.flagvacation', 0, 0, 0],
  ['schedule.dayholiday', 0, 0, 0],
  ['schedule.dayloveevent', 0, 0, 0],
  ['schedule.current', 0, 0, 0],
  ['schedule.now', 0, 0, 0],
  ['saveload.date', 2, 256, ''],
  ['keyin.word', 2, 256, ''],
  ['cancel', 0, 0, 0],
  ['overwrite', 0, 0, 0],
  ['flag', 0, 0, 0],
  ['endoffile', 0, 0, 0],
  ['recordmax', 0, 0, 0],
  ['recrec', 0, 0, 0],
  ['command.number', 0, 0, 0],
  ['title.number', 0, 0, 0],
  ['album.number', 0, 0, 0],
  ['item.number', 0, 0, 0],
  ['item.count', 0, 0, 0],
  ['item.table', 1, 1003, 0],
  ['item.icon', 0, 0, 0],
  ['item.gold', 0, 0, 0],
  ['item.num1', 1, 4, 0],
  ['item.add1', 1, 4, 0],
  ['item.nokori.count', 0, 0, 0],
  ['shop.number', 0, 0, 0],
  ['month', 0, 0, 4],
  ['day', 0, 0, 1],
  ['week', 0, 0, 0],
  ['gold', 0, 0, 0],
  ['param', 1, 30, 0],
  ['flags', 1, 100, 0],
  ['eventflag', 1, 41, 0],
  ['scount', 1, 30, 0],
  ['user', 2, 256, ''],
  ['firstname', 2, 256, ''],
  ['family', 2, 256, ''],
  ['monster.day', 1, 22, 0],
  ['eiga.playguide.flag', 0, 0, 0],
  ['eiga.playguide.title', 2, 256, ''],
  ['debug.flag', 0, 0, 0],
  ['room.bed', 0, 0, 0],
  ['room.turushishokubutu', 0, 0, 0],
  ['room.hachiuehana', 0, 0, 0],
  ['room.kabe', 0, 0, 0],
  ['room.kuma', 0, 0, 0],
  ['room.carpet', 0, 0, 0],
  ['room.curtain', 0, 0, 0],
  ['room.kaiga', 0, 0, 0],
  ['ayanami.ini', 1, 10, 0],
  ['s1', 2, 256, ''],
  ['s2', 2, 256, ''],
  ['s3', 2, 256, ''],
  ['s4', 2, 256, ''],
  ['s5', 2, 256, ''],
  ['s6', 2, 256, ''],
  ['s7', 2, 256, ''],
  ['s8', 2, 256, ''],
  ['str1', 2, 256, ''],
  ['str2', 2, 256, ''],
  ['str3', 2, 256, ''],
  ['str4', 2, 256, ''],
  ['str5', 2, 256, ''],
  ['str6', 2, 256, ''],
  ['str7', 2, 256, ''],
  ['str8', 2, 256, ''],
  ['c1', 0, 0, 0],
  ['c2', 0, 0, 0],
  ['c3', 0, 0, 0],
  ['c4', 0, 0, 0],
  ['c5', 0, 0, 0],
  ['c6', 0, 0, 0],
  ['c7', 0, 0, 0],
  ['c8', 0, 0, 0],
  ['c9', 0, 0, 0],
  ['c10', 0, 0, 0],
  ['c11', 0, 0, 0],
  ['c12', 0, 0, 0],
  ['c13', 0, 0, 0],
  ['c14', 0, 0, 0],
  ['d1', 0, 0, 0],
  ['d2', 0, 0, 0],
  ['d3', 0, 0, 0],
  ['d4', 0, 0, 0],
  ['d5', 0, 0, 0],
  ['d6', 0, 0, 0],
  ['d7', 0, 0, 0],
  ['d8', 0, 0, 0],
];

const GLOBAL_SET = new Set(BUILTIN_GLOBALS.map((g) => g[0]));

// --- Exact Calendar Tables (rei02.exe 0x45d36c, 0x417440, 0x417800) ---
const MONTH_DAYS = [0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const WEEK_OFFSETS = [0, 0, 3, 4, 5, 0, 3, 5, 1, 4, 6, 2, 4]; // (day + off) % 7 -> 0=Sun..6=Sat
const NAT_HOLIDAYS = new Set([
  101, 108, 211, 212, 320, 429, 503, 504, 505, 720, 915, 923, 1009, 1103, 1104, 1123,
]);
const WEEKDAY_RU_SHORT = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

function calendarMeta(month, day) {
  const m = month >= 1 && month <= 12 ? month : 1;
  const maxD = MONTH_DAYS[m] || 31;
  const d = Math.max(1, Math.min(maxD, day));
  const ww = (d + WEEK_OFFSETS[m]) % 7;
  const md = m * 100 + d;
  const flagVacation =
    (m === 1 && d <= 8) ||
    (m === 3 && d >= 24) ||
    (m === 4 && d <= 9) ||
    (m === 7 && d >= 20) ||
    m === 8 ||
    (m === 12 && d >= 24)
      ? 1
      : 0;
  let dayHoliday = 0;
  if (ww === 0) dayHoliday = 1;
  if (NAT_HOLIDAYS.has(md)) dayHoliday = 2;
  let dayLoveEvent = 0;
  if (md === 1224) dayLoveEvent = 1;
  else if (md === 214) dayLoveEvent = 2;
  else if (md === 314) dayLoveEvent = 3;
  return { month: m, day: d, week: ww, flagVacation, dayHoliday, dayLoveEvent };
}

function addDays(month, day, offset) {
  let m = month >= 1 && month <= 12 ? month : 1;
  let d = day + offset;
  while (d > (MONTH_DAYS[m] || 31)) {
    d -= MONTH_DAYS[m] || 31;
    m = (m % 12) + 1;
  }
  while (d < 1) {
    m = m === 1 ? 12 : m - 1;
    d += MONTH_DAYS[m] || 31;
  }
  return calendarMeta(m, d);
}

function formatGameDate(m, d, ww) {
  const w = ww >= 0 && ww <= 6 ? WEEKDAY_RU_SHORT[ww] : WEEKDAY_RU_SHORT[0];
  return `${d}.${String(m).padStart(2, '0')} (${w})`;
}

// --- Exact Girl (dress, jotai) -> gXXX Tables (rei02.exe 0x40d7d0 & 0x40df30) ---
// Row = dress 1..26, Col = jotai 1..7. Negative values indicate fallback-only (return 0 in strict check 0x40df30).
const GIRL_TABLE = {
  1: [1, 2, 3, 4, 5, 6, 7],
  2: [8, 9, 10, 11, 12, 13, 14],
  3: [15, 16, 17, 18, 19, 20, 21],
  4: [22, 23, 24, 25, 26, 27, -24],
  5: [28, 29, 30, 31, 32, 33, -30],
  6: [34, 35, 36, 37, 38, 39, -36],
  7: [40, 41, 42, 43, 44, 45, -42],
  8: [46, 47, 48, 49, 50, 51, -48],
  9: [52, 53, -53, 54, -53, -53, -53],
  10: [55, 56, -56, 57, -56, -56, -56],
  11: [58, 59, -59, 60, -59, -59, -59],
  12: [-61, 61, -61, 62, -61, -61, -61],
  13: [-63, 63, -63, -63, -63, -63, -63],
  14: [-64, 64, -64, -64, -64, -64, -64],
  15: [-65, 65, -65, -65, -65, -65, -65],
  16: [66, 67, 68, 69, 70, 71, -68],
  17: [-72, 72, -72, 73, -72, -72, -72],
  18: [-74, 74, -74, 75, -74, -74, -74],
  19: [-76, 76, -76, 77, -76, -76, -76],
  20: [-78, 78, -78, 79, -78, -78, -78],
  21: [-80, 80, -80, 81, -80, -80, -80],
  22: [-82, 82, -82, 83, -82, -82, -82],
  23: [-84, 84, -84, 85, 86, -84, -84],
  24: [-87, -87, -87, -87, -87, 87, -87],
  25: [-88, -88, -88, -88, -88, 88, -88],
  26: [-89, -89, -89, -89, -89, 89, -89],
};

function girlLookup(dress, jotai, strict = false) {
  const row = GIRL_TABLE[dress];
  if (!row) return strict ? 0 : 1;
  const col = jotai >= 1 && jotai <= 7 ? jotai - 1 : 0;
  const v = row[col];
  if (strict) return v > 0 ? v : 0;
  return Math.abs(v) || 1;
}

// Exact Item ID <-> Dress ID tables (rei02.exe 0x40d5d0 & 0x40d6e0)
const ITEM_TO_DRESS = {
  7: 17, 8: 18, 9: 19, 10: 20, 11: 21, 12: 22, 13: 23,
  14: 12, 72: 25, 73: 24, 74: 26, 91: 1,
};
const DRESS_TO_ITEM = {
  1: 19, 12: 14, 17: 7, 18: 8, 19: 9, 20: 10, 21: 11, 22: 12, 23: 13,
  24: 73, 25: 72, 26: 74,
};

// Exact Status02 Russian text tables (rei02.exe 0x418b90, 0x459474..0x45954d, 0x455ebc..0x455edc)
const STATUS02_NAMES = [
  '',
  'Сила стала на ',
  'Знания стали на ',
  'Воля стала на ',
  'Красота стала на ',
  'Словарь стал на ',
  'Социализация стала на ',
  'Мораль стала на ',
  'Восприятие стало на ',
  'Усталость стала на ',
  'Синхронизация стала на ',
  'АТ-поле стало на ',
];

// Exact Schedule activity lists (rei02.exe 0x4203c0)
const SCHED_LISTS = {
  // mode 2 = weekday, mode 1 = holiday/vacation
  '2_0': [1, 4, 5, 6, 7, 8, 12, 13, 15, 16],
  '1_0': [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16],
  '2_3': [1, 4, 5, 6, 7, 8, 12, 13, 15, 16, 17, 18],
  '1_3': [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16, 17, 18],
};

// Exact Title buttons (rei02.exe 0x4192a0)
const TITLE_BUTTONS = [
  { id: 1, imgs: ['tibt01a', 'tibt01b', 'tibt01c'], x: 17, y: 310, w: 141, h: 56 },
  { id: 2, imgs: ['tibt02a', 'tibt02b', 'tibt02c'], x: 187, y: 311, w: 198, h: 47 },
  { id: 3, imgs: ['tibt03a', 'tibt03b', 'tibt03c'], x: 410, y: 311, w: 179, h: 48 },
  { id: 4, imgs: ['tibt04a', 'tibt04b', 'tibt04c'], x: 623, y: 310, w: 159, h: 57 },
];

// Exact Command sidebar buttons (rei02.exe 0x40c0a0)
const COMMAND_BUTTONS = [
  { id: 1, imgs: ['cmd1st1', 'cmd1st2', 'cmd1st3'], x: 653, y: 43, w: 65, h: 67 },
  { id: 2, imgs: ['cmd1ta1', 'cmd1ta2', 'cmd1ta3'], x: 718, y: 108, w: 65, h: 67 },
  { id: 3, imgs: ['cmd1sy1', 'cmd1sy2', 'cmd1sy3'], x: 653, y: 173, w: 65, h: 67 },
  { id: 4, imgs: ['cmd1to1', 'cmd1to2', 'cmd1to3'], x: 718, y: 252, w: 65, h: 67 },
  { id: 5, imgs: ['cmd1go1', 'cmd1go2', 'cmd1go3'], x: 653, y: 317, w: 65, h: 67 },
  { id: 6, imgs: ['cmd1dr1', 'cmd1dr2', 'cmd1dr3'], x: 718, y: 396, w: 65, h: 67 },
  { id: 7, imgs: ['cmd1sc1', 'cmd1sc2', 'cmd1sc3'], x: 639, y: 472, w: 79, h: 80 },
];

// Exact ShopButton (City) buttons (rei02.exe 0x417de0)
const SHOP_BUTTONS = [
  { id: 1, imgs: ['it2sv', 'it2sv2', 'it2sv3'], x: 8, y: 8, w: 276, h: 66, key: true },
  { id: 2, imgs: ['it2shida', 'it2shid2', 'it2shid3'], x: 8, y: 78, w: 276, h: 66, key: true },
  { id: 3, imgs: ['it2kubo', 'it2kubo2', 'it2kubo3'], x: 8, y: 148, w: 276, h: 66, key: true },
  { id: 4, imgs: ['it2guest', 'it2gues2', 'it2gues3'], x: 8, y: 218, w: 276, h: 66, key: true },
  { id: 5, imgs: ['it2matsu', 'it2mats2', 'it2mats3'], x: 8, y: 288, w: 276, h: 66, key: true },
  { id: 6, imgs: ['it2gp', 'it2gp2', 'it2gp3'], x: 8, y: 358, w: 276, h: 66, key: true },
  { id: 7, imgs: ['it2park', 'it2park2', 'it2park2'], x: 8, y: 428, w: 276, h: 44, key: true },
  { id: 8, imgs: ['it2playg', 'it2play2', 'it2play2'], x: 8, y: 476, w: 276, h: 44, key: true },
  { id: 9, imgs: ['it2komi', 'it2komi2', 'it2komi3'], x: 8, y: 524, w: 276, h: 66, key: true },
  { id: 10, imgs: ['it2ret', 'it2ret2', 'it2ret2'], x: 271, y: 36, w: 57, h: 73, mask: 'it2retm' },
];

// Exact Face default coordinates (rei02.exe 0x40ce40)
const FACE_DEFAULTS = [
  [20, 100],
  [648, 100],
  [20, 360],
  [648, 360],
  [260, 200],
];

// Exact Radar offsets (rei02.exe 0x45d2b0)
const RADAR_OFFSETS = [
  [0, -9], [-1, 0], [-3, 0], [-55, -1], [-101, -1], [-135, -1],
  [-155, 0], [-157, -29], [-157, -79], [-158, -120], [-151, -147], [-126, -158],
  [-86, -157], [-36, -159], [-1, -157], [0, -141], [0, -108], [-1, -62],
];

// Exact Kana Table (rei02.exe 0x456190) for optional KANJIPANEL=1
const KANA_TABLE =
  'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン' +
  'ァィゥェォッャュョ゛゜ー～♥' +
  'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん' +
  'ぁぃぅぇぉっゃゅょ゛゜ー～♥';

// --- Helpers ---
const pad2 = (n) => String(n).padStart(2, '0');
const pad3 = (n) => String(n).padStart(3, '0');
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const deepCopy = (x) => JSON.parse(JSON.stringify(x));
const normKey = (s) => String(s ?? '').replaceAll('"', '').trim().toLowerCase();

function splitArgs(s) {
  if (!s) return [];
  const res = [];
  let i = 0;
  const n = s.length;
  while (i < n) {
    while (i < n && (s[i] === ' ' || s[i] === '\t' || s[i] === ',')) i++;
    if (i >= n) break;
    if (s[i] === '"') {
      const j = s.indexOf('"', i + 1);
      if (j === -1) {
        res.push(s.slice(i));
        break;
      }
      res.push(s.slice(i, j + 1));
      i = j + 1;
    } else {
      let j = i;
      while (j < n && s[j] !== ',' && s[j] !== ' ' && s[j] !== '\t' && s[j] !== '"') j++;
      res.push(s.slice(i, j));
      i = j;
    }
  }
  return res;
}

// Expression tokenizer & evaluator (matching rei02.exe: * / % highest, rest L->R or standard precedence)
const OP_PREC = { '||': 1, '&&': 2, '=': 3, '==': 3, '!=': 3, '<': 4, '<=': 4, '>': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };

function applyOp(op, x, y) {
  switch (op) {
    case '||': return x || y ? 1 : 0;
    case '&&': return x && y ? 1 : 0;
    case '=':
    case '==': return x === y ? 1 : 0;
    case '!=': return x !== y ? 1 : 0;
    case '<': return x < y ? 1 : 0;
    case '>': return x > y ? 1 : 0;
    case '<=': return x <= y ? 1 : 0;
    case '>=': return x >= y ? 1 : 0;
    case '+': return x + y;
    case '-': return x - y;
    case '*': return x * y;
    case '/': return y ? Math.trunc(x / y) : x;
    case '%': return y ? x % y : 0;
  }
  return 0;
}

function makeTween(sx, sy, ex, ey, dur, curve = 'outSine', delay = 0) {
  return { sx, sy, ex, ey, dur: Math.max(0, dur | 0), t: 0, delay: Math.max(0, delay | 0), curve, done: dur <= 0 && delay <= 0 };
}

function stepTween(tw) {
  if (!tw || tw.done) return [tw ? tw.ex : 0, tw ? tw.ey : 0, true];
  if (tw.delay > 0) {
    tw.delay--;
    return [tw.sx, tw.sy, false];
  }
  if (tw.dur <= 0) {
    tw.done = true;
    return [tw.ex, tw.ey, true];
  }
  tw.t++;
  if (tw.t >= tw.dur) {
    tw.done = true;
    return [tw.ex, tw.ey, true];
  }
  const u = tw.t / tw.dur;
  let k = u;
  if (tw.curve === 'outSine') k = Math.sin(u * Math.PI * 0.5);
  else if (tw.curve === 'inSine') k = 1 - Math.cos(u * Math.PI * 0.5);
  else if (tw.curve === 'inOutSine') k = 0.5 * (1 - Math.cos(u * Math.PI));
  const x = Math.trunc(tw.sx + (tw.ex - tw.sx) * k);
  const y = Math.trunc(tw.sy + (tw.ey - tw.sy) * k);
  return [x, y, false];
}

function quantizeAngleDir(theta) {
  // Exact 0x40a6e0
  let a = theta;
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  for (let i = 0; i < 18; i++) {
    const d = 3.05432628 - i * 0.34906586;
    if (d <= a) return i;
  }
  return 17;
}

class ReiEngine {
  constructor(game, host = {}) {
    this.game = game;
    this.host = host; // { playAudio, stopAudio, loadSaves, writeSave, loadAlbumMask, writeAlbumMask, loadDb, writeDb, onQuit, onKeyinPrompt, getImageDims }
    this.seed = host.seed || ((Date.now() ^ 0x5a17b3) >>> 0) || 12345;
    this.speedMode = 2; // 0=instant, 1=fast (2/3), 2=normal (default)
    this.frameCount = 0;
    this.terminated = false;

    // Persistent storage caches (loaded from host / localStorage)
    this.albumBits = [0, 0, 0]; // ALBUM1/2/3: 11 bits each (slots 1..33)
    if (host.loadAlbumMask) {
      const m = host.loadAlbumMask();
      if (Array.isArray(m) && m.length === 3) this.albumBits = m.map((x) => x & 0x7ff);
    }
    this.dbRecords = host.loadDb ? host.loadDb() : [];

    // Audio state
    this.audio = {
      music: '',
      musicLoop: false,
      musicHigh: 0,
      musicOff: 0,
      voice: '',
      se: '',
      se2: '',
    };

    this.initVars();
    this.initSubsystems();
    this.resetScriptState();
  }

  rand32() {
    let n = this.seed;
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    this.seed = n >>> 0;
    return this.seed & 0x7fff; // 0..32767 like MSVC rand()
  }

  scaledFrames(f) {
    if (this.speedMode === 0) return 0;
    if (this.speedMode === 1) return Math.trunc((f * 2) / 3);
    return f;
  }

  initVars() {
    this.v = {};
    for (const [name, type, sz, defVal] of BUILTIN_GLOBALS) {
      if (type === 1) this.v[name] = new Array(sz).fill(0);
      else if (type === 2) this.v[name] = defVal || '';
      else this.v[name] = defVal || 0;
    }
    // ayanami.ini defaults matching EXEC/ayanami.ini: KANJIPANEL=0, DEBUG01=0, KEEPNAME=0
    this.v['ayanami.ini'][0] = 0;
    this.v['ayanami.ini'][1] = 0;
    this.v['ayanami.ini'][2] = 0;
    this.v['ayanami.ini'][3] = 0;
    this.v.endoffile = 1;
    this.locals = {};
  }

  resetScriptState() {
    this.script = {
      main: '',
      merge: '',
      file: '',
      pc: 0,
      stack: [],
      skipActive: false,
      skipLabel: '',
    };
    this.wait = {
      frames: 0,
      noSkip: false,
      userWait: false,
      textWait: false,
      modal: null, // null | 'select' | 'title' | 'command' | 'schedule' | 'saveload' | 'album' | 'shopbotton' | 'item' | 'keyin' | 'keyinName' | 'status02'
      textFlashAlways: false,
    };
  }

  initSubsystems() {
    // 1. BG & Room
    this.bg = {
      func: 1, // 0=room, 1/6=black, 2=bg01, 3=tit01, 4=albm01, 5=custom image, 7=white
      prevFunc: 1,
      image: '',
      fadeActive: false,
      fadeWithGirl: false,
      fadeAlpha: 100,
      fadeStep: 0,
      fadeColor: '#000000',
      overlapActive: false,
      overlapFrom: null, // snapshot descriptor { func, image, room }
      overlapProgress: 0,
      overlapStep: 3,
      hexActive: false,
      hexTiles: [], // placed (x,y) hex stamps
      hexX: -32,
      hexY: -52,
      hexParity: -1,
      hexTimer: 0,
      roomSnapshot: null,
    };

    // 2. Girl
    this.girl = {
      state: 0, // 0=closed, 1=open/active, 3=closing, 4=settled, 5=hold
      timer: 0,
      dress: 1,
      jotai: 1,
      sprite: 'g001',
      mask: 'g001m',
      scrollX: 0,
      scrollY: 0,
      tweenX: null,
      tweenY: null,
    };

    // 3. Title
    this.title = {
      state: 0, // 0=closed, 1=idle, 2=opening, 3=closing
      timer: 0,
      alpha: 0,
      selectEnabled: false,
      hover: -1,
      blinkActive: false,
      blinkDone: false,
      blinkTimer: 0,
      chosenIdx: -1,
    };

    // 4. Calendar
    this.calendar = {
      state: 0, // 0=closed, 1=open, 2=opening, 3=closing
      y: -218,
      tween: null,
      trailing: 0,
      demo: 0,
      demoTick: 0,
      month: 4,
      day: 2,
      week: 0,
    };

    // 5. Command Menu
    this.command = {
      state: 0, // 0=closed, 1=open, 2=opening, 3=closing
      slideY: -600,
      tween: null,
      trailing: 0,
      selectEnabled: false,
      hover: -1,
      blinkActive: false,
      blinkDone: false,
      blinkTimer: 0,
      chosenIdx: -1,
    };

    // 6. Text Window
    this.text = {
      state: 0, // 0=closed, 1=open, 2=opening, 3=closing, 4=moving
      mode: 0, // 0=normal (frmmes1), 1=battle (frmmes2), 2=crystal (frmmes1 additive)
      x: 80,
      y: 400,
      locNormal: [80, 400],
      locBattle: [70, 376],
      tween: null,
      blendFactor: 0,
      crystalMax: 20,
      hidden: false,
      queue: [], // tokens: { type: 'char'|'clear'|'nl', ch }
      lines: [''],
      pendingNewline: false,
      waitCursor: false,
      cursorTick: 0,
      history: [],
      curLineRaw: '',
    };

    // 7. Face Portraits (5 slots, 0..4)
    this.faces = Array.from({ length: 5 }, (_, i) => ({
      state: 0, // 0=closed, 1=open, 2=opening, 3=closing
      timer: 0,
      x: FACE_DEFAULTS[i][0],
      y: FACE_DEFAULTS[i][1],
      style: 0, // 0..2 normal, 10..12 battle
      img: '',
      overlapImg: '',
      overlapActive: false,
      overlapProgress: 0,
      tintColor: null,
      tintPct: 100,
    }));

    // 8. Select Box
    this.select = {
      state: 0, // 0=closed, 1=open, 3=closing
      timer: 0,
      x: 400,
      y: 270,
      options: [],
      selected: -1,
      keyMode: false,
      nx: 0,
      ny: 1,
      hlNx: 9,
      boxW: 224,
      boxH: 41,
      barW: 176,
    };

    // 9. Event Channels: event, event2, event1e, event3
    const makeEvent = (kind, innerW, innerH, frameW, frameH, frameImg, frameMask, defX, defY) => ({
      kind,
      state: 0, // 0=closed, 1=open, 3=closing
      hidden: true,
      timer: 0,
      x: defX,
      y: defY,
      baseX: defX,
      baseY: defY,
      ox: 0,
      oy: 0,
      innerW,
      innerH,
      frameW,
      frameH,
      frameImg,
      frameMask,
      img: '',
      img2: '',
      scrollTween: null,
      fadeActive: false,
      fadePct: 100,
      fadeStep: 0,
      fadeColor: '#000000',
      overlapActive: false,
      overlapPrev: '',
      overlapProgress: 0,
      // event / event3 modes: 1=static, 2=2-frame alt, 4=overlap, 5=event 2-frame alt
      specialMode: 0,
      altTick: 0,
      animLimitActive: false,
      animLimitFrames: 0,
      atFieldImg: '', // event3.loadAtField
      tintColor: null,
      tintPct: 100,
      shindo: null, // { ax, ay, frames, step, repeat }
      orbit: null, // event1e.logic01 { cx, cy, rx, ry, period, angle }
    });
    this.events = {
      event: makeEvent('event', 270, 200, 309, 243, 'frmeve1', 'frmeve1m', 0, 0),
      event2: makeEvent('event2', 400, 300, 430, 340, 'frmeve2', 'frmeve2m', 0, 0),
      event1e: makeEvent('event1e', 270, 200, 300, 210, 'frmevf1', 'frmevf1m', 0, 0),
      event3: makeEvent('event3', 408, 325, 408, 325, '', '', 7, 10),
    };

    // 10. Status & Status02
    this.status = {
      state: 0, // 0=closed, 1=open, 2=opening, 3=closing
      baseX: 440,
      baseY: 20,
      x: 808,
      y: 20,
      tween: null,
      max: 11,
      labels: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], // 0-based stat label indices
      vals: new Array(11).fill(0),
    };
    this.status02 = {
      junban: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
      active: false,
      openText: 1,
      items: [], // { statId, delta, oldVal, newVal }
      stepIdx: 0,
      waitingClick: false,
      stepDelay: 0,
    };

    // 11. Schedule
    this.schedule = {
      state: 0, // 0=closed, 1=open, 2=opening, 3=closing, 4=modeSwitchOut, 5=modeSwitchIn
      trayX: 140,
      trayY: -200,
      trayTween: null,
      kekka: false,
      topMonth: 4,
      topDay: 3,
      slots: Array.from({ length: 6 }, () => ({
        month: 4, day: 3, week: 1, flagVacation: 0, dayHoliday: 0, dayLoveEvent: 0,
        act: -1, flash: 0, forced: false,
      })),
      gridOriginX: 10,
      buttons: [], // { actId, x, y, tx, ty, tween, state, floatPhase, floatDx, floatDy, floatPer }
      selectEnabled: false,
      hover: -1,
      blinkActive: false,
      blinkTimer: 0,
      blinkBtnIdx: -1,
      erasing: false,
      eraseTimer: 0,
      curMode: 2,
      curJotai: 1,
      pendingModeSwitch: false,
      customList: null,
    };

    // 12. ShopButton (City)
    this.shopButton = {
      state: 0, // 0=closed, 1=open, 2=opening, 3=closing
      comicVisible: false,
      selectEnabled: false,
      hover: -1,
      chosenIdx: -1,
      blinkTimer: 0,
      buttons: SHOP_BUTTONS.map((b) => ({ ...b, cx: 400, cy: 200, tween: null, btnState: 0 })),
    };

    // 13. Item Board
    this.item = {
      state: 0, // 0=closed, 1=open, 2=opening, 3=closing
      board: 1, // 1..9
      x: 126,
      y: -508,
      tween: null,
      list1: [], // shop / filtered wardrobe (max 40)
      list2: [], // inventory (max 91)
      page: 0,
      selectEnabled: false,
      hoverSlot: -1, // 0..14
      hoverBtn: -1, // 0=exit, 1=prev, 2=next
      previewIdx: -1, // index in active list
      currentList2Idx: -1,
      blinkTimer: 0,
    };

    // 14. Keyin (Win32 edit / Kana panel)
    this.keyin = {
      boxOpen: false,
      inputActive: false,
      kanaOpen: false,
      kanaMode: 1, // 1=name, 2=word
      kanaSelect: false,
      kanaHover: -1,
      kanaBuf: '',
    };

    // 15. SaveLoad
    this.saveload = {
      state: 0, // 0=closed, 1=open, 2=opening, 3=closing
      mode: 0, // 0=load, 1=save
      y: -600,
      tween: null,
      selectEnabled: false,
      hoverSlot: -1, // 0..17
      hoverReturn: false,
      selectedSlot: -1,
      blinkTimer: 0,
      blinkReturn: false,
      slots: this.refreshSaveSlots(),
    };

    // 16. Album
    this.album = {
      state: 0, // 0=closed, 1=open, 2=opening, 3=closing, 4=disabled
      y: -600,
      tween: null,
      page: 1, // 1..3
      previewFiles: new Array(33).fill(''),
      selectEnabled: false,
      hoverSlot: -1, // 0..10
      hoverBtn: -1, // 0=up(next), 1=dn(prev), 2=rt(return)
      blinkTimer: 0,
      blinkTarget: null, // { type:'slot'|'btn', idx }
    };

    // 17. Battle
    this.battle = {
      active: false,
      mapState: 0, // 0=closed, 1=open, 2=opening, 3=closing, 4=stopped, 5=flash
      mapX: 19,
      mapY: -424,
      mapTween: null,
      mapId: 1,
      overlapActive: false,
      overlapA: 1,
      overlapB: 1,
      overlapPct: 0,
      overlapStep: 5,
      anime2Active: false,
      anime2A: 1,
      anime2B: 1,
      anime2Tick: 0,
      shindo: null,
      angelId: 3,
      angel7Mode: 0,
      angel7OffA: [0, 0],
      angel7OffB: [0, 0],
      angel7TweenA: null,
      angel7TweenB: null,
      angel6Phase: 0,
      meters: [
        { idx: 0, state: 0, x: -354, y: 6, tween: null, sonsho: 100, sonshoDisp: 100, sonshoTw: null, kougeki: 0, kougekiDisp: 0, kougekiTw: null, bougyo: 0, bougyoDisp: 0, bougyoTw: null, dmgBlink: 0 },
        { idx: 1, state: 0, x: 800, y: 6, tween: null, sonsho: 100, sonshoDisp: 100, sonshoTw: null, kougeki: 0, kougekiDisp: 0, kougekiTw: null, bougyo: 0, bougyoDisp: 0, bougyoTw: null, dmgBlink: 0 },
        { idx: 2, state: 0, x: -354, y: 512, tween: null, sonsho: 100, sonshoDisp: 100, sonshoTw: null, kougeki: 0, kougekiDisp: 0, kougekiTw: null, bougyo: 0, bougyoDisp: 0, bougyoTw: null, dmgBlink: 0 },
        { idx: 3, state: 0, x: 800, y: 512, tween: null, hp: 100, hpDisp: 100, hpTw: null, dmgBlink: 0 },
      ],
      angelMarker: {
        visible: false, x: 380, y: 200, angle: 0, dirIdx: 0,
        blinkTimer: 0, closeTimer: 0, tween: null,
        tagVisible: false, tagBlink: 0, tag13Tick: 0,
        radarVisible: false, radarBlink: 0,
        ringTick: 0,
      },
      evaMarkers: [
        { unit: 0, visible: false, x: 580, y: 220, blinkTimer: 0, closeTimer: 0, tween: null, tagVisible: false, tagBlink: 0 },
        { unit: 1, visible: false, x: 660, y: 300, blinkTimer: 0, closeTimer: 0, tween: null, tagVisible: false, tagBlink: 0 },
        { unit: 2, visible: false, x: 740, y: 380, blinkTimer: 0, closeTimer: 0, tween: null, tagVisible: false, tagBlink: 0 },
      ],
    };

    // 18. Particles (snow, fireball, nebula, matsuri)
    this.particles = {
      snow: { active: false, items: [] },
      fireball: { active: false, items: [] },
      nebula: { active: false, items: [] },
      matsuri: { active: false, items: [] },
    };

    // 19. Staffroll
    this.staffroll = {
      active: false,
      totalFrames: 2500,
      totalHeight: 3844,
      remHeight: 3844,
      curY: 0,
      offsetX: 0,
      baseX: 100,
      baseY: 0,
      viewport: [0, 0, 800, 600],
      frame: 0,
      items: [], // { img, x, startY, endY }
    };

    // Top hover bar (frmbar1/2)
    this.topBar = {
      y: -20,
      hovered: false,
      tween: null,
    };

    // Save/Load resume target
    this.saveScriptName = 'sunday1';
    this.saveLabelName = 'start01';
  }

  refreshSaveSlots() {
    if (this.host.loadSaves) return this.host.loadSaves();
    return new Array(18).fill(null);
  }

  // --- Variable Read / Write & Expression Evaluation ---
  hasVar(name) {
    return Object.hasOwn(this.locals, name) || Object.hasOwn(this.v, name);
  }

  getVar(name) {
    if (Object.hasOwn(this.locals, name)) return this.locals[name];
    if (Object.hasOwn(this.v, name)) return this.v[name];
    return 0;
  }

  setVar(name, val) {
    if (['__proto__', 'constructor', 'prototype'].includes(name)) return;
    if (Object.hasOwn(this.locals, name)) this.locals[name] = val;
    else this.v[name] = val;
  }

  evalExpr(expr) {
    if (expr == null) return 0;
    if (typeof expr === 'number') return expr;
    const s = String(expr).trim();
    if (!s) return 0;
    if (s[0] === '"') return s.endsWith('"') && s.length >= 2 ? s.slice(1, -1) : s.slice(1);
    const low = s.toLowerCase();
    if (low === 'true') return 1;
    if (low === 'false') return 0;

    // Fast path for single integer or single variable
    if (/^-?\d+$/.test(s)) return Number(s);
    if (/^[a-z_][a-z0-9_.]*$/.test(low)) {
      const val = this.getVar(low);
      return val === undefined ? 0 : val;
    }

    const tokens = low.match(/[a-z_][a-z0-9_.]*|\d+|&&|\|\||[=!<>]=|[()[\]!<>=+*%/-]/g) || [];
    let i = 0;
    const sub = (min = 1) => {
      const a = tokens[i++];
      let x = 0;
      if (a === '(') {
        x = sub(1);
        if (tokens[i] === ')') i++;
      } else if (a === '-') x = -sub(7);
      else if (a === '+') x = +sub(7);
      else if (a === '!') x = sub(7) ? 0 : 1;
      else if (/^\d+$/.test(a)) x = Number(a);
      else if (a) {
        x = this.getVar(a);
        if (tokens[i] === '[') {
          i++;
          const idx = sub(1);
          x = Array.isArray(x) ? (x[idx] ?? 0) : 0;
          if (tokens[i] === ']') i++;
        }
      }
      while (i < tokens.length && OP_PREC[tokens[i]] >= min) {
        const op = tokens[i++];
        const y = sub(OP_PREC[op] + 1);
        x = applyOp(op, x, y);
      }
      return x;
    };
    return sub(1);
  }

  evalNum(expr) {
    const v = this.evalExpr(expr);
    return typeof v === 'number' ? v : (Number(v) || 0);
  }

  evalStr(expr) {
    const v = this.evalExpr(expr);
    return v == null ? '' : String(v);
  }

  assignVar(lhs, val) {
    const m = lhs.trim().toLowerCase().match(/^([a-z_][a-z0-9_.]*)(?:\[(.+)\])?$/);
    if (!m || ['__proto__', 'constructor', 'prototype'].includes(m[1])) return;
    const name = m[1];
    if (!m[2]) {
      this.setVar(name, val);
      return;
    }
    const idx = this.evalNum(m[2]);
    if (!Number.isInteger(idx) || idx < 0 || idx > 4096) return;
    let arr = this.getVar(name);
    if (!Array.isArray(arr)) {
      arr = [];
      this.setVar(name, arr);
    }
    arr[idx] = val;
  }

  // --- Script Loading & Branching ---
  loadScript(name, merge = '') {
    const n = normKey(name);
    const m = normKey(merge);
    if (!this.game[n]) throw new Error(`Missing scenario: ${n}`);
    this.script.main = n;
    this.script.merge = m && this.game[m] ? m : '';
    this.script.file = n;
    this.script.pc = 0;
    this.script.stack = [];
    this.script.skipActive = false;
    this.script.skipLabel = '';
    // Clear script-local variables (keep 94 built-in globals!)
    this.locals = {};
    if (this.script.merge) {
      for (const [k, val] of Object.entries(this.game[this.script.merge].locals || {})) {
        if (!GLOBAL_SET.has(k)) this.locals[k] = deepCopy(val);
      }
    }
    for (const [k, val] of Object.entries(this.game[n].locals || {})) {
      if (!GLOBAL_SET.has(k)) this.locals[k] = deepCopy(val);
    }
    this.trace?.(n);
  }

  branchLabel(label, isCall = false, silent = false) {
    const lbl = normKey(label).split(/\s/)[0];
    const targetFile = [this.script.main, this.script.merge].find(
      (f) => f && this.game[f] && Object.hasOwn(this.game[f].labels, lbl)
    );
    if (!targetFile) {
      if (silent || lbl.endsWith('urikire')) return false;
      throw new Error(`Label '${lbl}' not found in ${this.script.main}${this.script.merge ? '+' + this.script.merge : ''}`);
    }
    if (isCall) this.script.stack.push([this.script.file, this.script.pc]);
    this.script.file = targetFile;
    this.script.pc = this.game[targetFile].labels[lbl];
    return true;
  }

  boot() {
    this.terminated = false;
    this.initVars();
    this.initSubsystems();
    this.resetScriptState();
    this.loadScript('samp1');
    this.runScriptBurst();
  }

  // --- Album Persistence ---
  unlockAlbumSlot(slot1Based) {
    if (slot1Based < 1 || slot1Based > 33) return;
    const bank = Math.floor((slot1Based - 1) / 11);
    const bit = (slot1Based - 1) % 11;
    const prev = this.albumBits[bank];
    this.albumBits[bank] |= 1 << bit;
    if (this.albumBits[bank] !== prev && this.host.writeAlbumMask) {
      this.host.writeAlbumMask(this.albumBits);
    }
  }

  isAlbumUnlocked(slot1Based) {
    if (slot1Based < 1 || slot1Based > 33) return false;
    const bank = Math.floor((slot1Based - 1) / 11);
    const bit = (slot1Based - 1) % 11;
    return !!(this.albumBits[bank] & (1 << bit));
  }

  maybeUnlockAlbumBg(imgName) {
    if (!imgName) return;
    const low = imgName.toLowerCase();
    if (low[0] === 'd') {
      const m = low.slice(1).match(/^(\d+)/);
      if (m) this.unlockAlbumSlot(parseInt(m[1], 10));
    }
  }

  // --- Audio Helpers ---
  playChannel(ch, name, loop = false) {
    const id = normKey(name);
    if (!id) return;
    if (ch === 'music') {
      if (this.audio.musicOff) return;
      const cleanId = !this.audio.musicHigh && id.startsWith('_') ? id.slice(1) : id;
      this.audio.music = cleanId;
      this.audio.musicLoop = !!loop;
      this.host.playAudio?.('music', cleanId, !!loop);
    } else {
      this.audio[ch] = id;
      this.host.playAudio?.(ch, id, !!loop);
    }
  }

  stopChannel(ch) {
    if (ch === 'music') {
      this.audio.music = '';
      this.audio.musicLoop = false;
    } else {
      this.audio[ch] = '';
    }
    this.host.stopAudio?.(ch);
  }

  // --- BG & Room Helpers ---
  snapshotRoomVars() {
    return {
      bed: this.v['room.bed'] | 0,
      turushi: this.v['room.turushishokubutu'] | 0,
      hachiue: this.v['room.hachiuehana'] | 0,
      kabe: this.v['room.kabe'] | 0,
      kuma: this.v['room.kuma'] | 0,
      carpet: this.v['room.carpet'] | 0,
      curtain: this.v['room.curtain'] | 0,
      kaiga: this.v['room.kaiga'] | 0,
    };
  }

  execBgFunction(code) {
    const bg = this.bg;
    bg.fadeActive = false;
    bg.overlapActive = false;
    bg.hexActive = false;
    bg.hexTiles = [];
    if (code >= 17) return; // cancel transitions only
    bg.func = code;
    if (code === 0) {
      bg.roomSnapshot = this.snapshotRoomVars();
      bg.image = '';
    } else if (code === 1 || code === 6) {
      bg.image = '';
    } else if (code === 2) {
      bg.image = 'bg01';
    } else if (code === 3) {
      bg.image = 'tit01';
    } else if (code === 4) {
      bg.image = 'albm01';
    } else if (code === 7) {
      bg.image = '';
    } else if (code === 8) {
      bg.roomSnapshot = this.snapshotRoomVars();
      bg.func = 0;
      bg.image = '';
      bg.fadeActive = true;
      bg.fadeWithGirl = this.girl.state === 1 || this.girl.state === 4 || this.girl.state === 5;
      bg.fadeAlpha = 0;
      bg.fadeStep = 10;
      bg.fadeColor = '#000000';
    } else if (code === 9 || code === 16) {
      bg.fadeActive = true;
      bg.fadeWithGirl = this.girl.state === 1 || this.girl.state === 4 || this.girl.state === 5;
      bg.fadeAlpha = 100;
      bg.fadeStep = -10;
      bg.fadeColor = '#000000';
    } else if (code === 10) {
      bg.fadeActive = true;
      bg.fadeWithGirl = false;
      bg.fadeAlpha = 0;
      bg.fadeStep = 10;
      bg.fadeColor = '#000000';
    } else if (code === 11) {
      bg.fadeActive = true;
      bg.fadeWithGirl = false;
      bg.fadeAlpha = 100;
      bg.fadeStep = -10;
      bg.fadeColor = '#000000';
    } else if (code === 12) {
      bg.fadeActive = true;
      bg.fadeWithGirl = false;
      bg.fadeAlpha = 0;
      bg.fadeStep = 10;
      bg.fadeColor = '#ffffff';
    } else if (code === 13) {
      bg.fadeActive = true;
      bg.fadeWithGirl = false;
      bg.fadeAlpha = 100;
      bg.fadeStep = -10;
      bg.fadeColor = '#ffffff';
    } else if (code === 14) {
      bg.hexActive = true;
      bg.hexTiles = [];
      bg.hexX = -32;
      bg.hexY = -52;
      bg.hexParity = -1;
      bg.hexTimer = 0;
    } else if (code === 15) {
      bg.fadeActive = true;
      bg.fadeWithGirl = this.girl.state === 1 || this.girl.state === 4 || this.girl.state === 5;
      bg.fadeAlpha = 0;
      bg.fadeStep = 10;
      bg.fadeColor = '#000000';
    }
  }

  // --- Text Window Helpers ---
  enqueueTextString(str) {
    const t = this.text;
    for (let i = 0; i < str.length; i++) {
      if (str[i] === '@' && i + 1 < str.length) {
        const nxt = str[i + 1].toLowerCase();
        if (nxt === 'c') {
          t.queue.push({ type: 'clear' });
          i++;
          continue;
        }
        if (nxt === 'n') {
          t.queue.push({ type: 'nl' });
          i++;
          continue;
        }
        i++;
        continue;
      }
      t.queue.push({ type: 'char', ch: str[i] });
    }
  }

  flushTextTokens(count = 1) {
    const t = this.text;
    const maxCols = t.mode === 1 ? 27 : 31;
    const maxLines = t.mode === 1 ? 4 : 5;
    let processed = 0;
    while (t.queue.length > 0 && (count < 0 || processed < count)) {
      const tok = t.queue.shift();
      processed++;
      if (tok.type === 'clear') {
        if (t.curLineRaw.trim()) {
          t.history.push({ line: t.curLineRaw.trim(), voice: this.audio.voice });
          if (t.history.length > 120) t.history.shift();
        }
        t.curLineRaw = '';
        t.lines = [''];
        t.pendingNewline = false;
      } else if (tok.type === 'nl') {
        if (!t.pendingNewline) {
          t.pendingNewline = true;
        } else {
          t.lines.push('');
          if (t.lines.length > maxLines) t.lines.shift();
        }
        t.curLineRaw += ' ';
      } else if (tok.type === 'char') {
        if (t.pendingNewline) {
          t.pendingNewline = false;
          t.lines.push('');
          if (t.lines.length > maxLines) t.lines.shift();
        }
        const cur = t.lines[t.lines.length - 1];
        const ch = tok.ch;
        // Exact byte-width wrap (heart glyph = 2 cols, CP1251 char = 1 col)
        const w = ch === '\u2665' ? 2 : 1;
        let curLen = 0;
        for (const c of cur) curLen += c === '\u2665' ? 2 : 1;
        if (curLen + w > maxCols) {
          t.lines.push(ch);
          if (t.lines.length > maxLines) t.lines.shift();
        } else {
          t.lines[t.lines.length - 1] = cur + ch;
        }
        t.curLineRaw += ch;
      }
    }
  }

  // --- Schedule Helpers ---
  scheduleModeForDay(dayIdx) {
    const sl = this.schedule.slots[clamp(dayIdx, 0, 5)];
    if (!sl) return 2;
    const septSpecial = sl.month === 9 && sl.day >= 14 && sl.day <= 16;
    return sl.flagVacation === 0 && sl.dayHoliday === 0 && !septSpecial ? 2 : 1;
  }

  buildScheduleButtons(originX, flyFrom = null, flyDur = 15) {
    const sc = this.schedule;
    const dayIdx = clamp(this.v['schedule.count'] | 0, 0, 5);
    const mode = this.scheduleModeForDay(dayIdx);
    const jotai = this.girl.jotai === 3 ? 3 : 0;
    sc.curMode = mode;
    sc.curJotai = jotai;
    sc.gridOriginX = originX;
    const list = sc.customList || SCHED_LISTS[`${mode}_${jotai}`] || SCHED_LISTS['2_0'];
    sc.buttons = list.map((actId, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const tx = originX + col * 188;
      const ty = 280 + row * 79;
      let sx = tx, sy = ty;
      if (flyFrom === 'open') {
        sx = 400 + Math.trunc((i * 200) / Math.max(1, list.length));
        sy = 300 + Math.trunc((i * 200) / Math.max(1, list.length));
      } else if (flyFrom === 'center') {
        sx = 200;
        sy = 300;
      }
      const dur = flyFrom ? this.scaledFrames(flyDur) : 0;
      return {
        actId,
        x: sx,
        y: sy,
        tx,
        ty,
        tween: dur > 0 ? makeTween(sx, sy, tx, ty, dur, 'outSine') : null,
        btnState: 0,
        floatPhase: this.rand32() % 60,
        floatDx: 4 + (this.rand32() % 3),
        floatDy: 2 + (this.rand32() % 3),
        floatPer: 30 + (this.rand32() % 30),
      };
    });
  }

  checkScheduleModeChange() {
    const sc = this.schedule;
    const dayIdx = clamp(this.v['schedule.count'] | 0, 0, 5);
    const nextMode = this.scheduleModeForDay(dayIdx);
    const nextJotai = this.girl.jotai === 3 ? 3 : 0;
    if (!sc.customList && (nextMode !== sc.curMode || nextJotai !== sc.curJotai)) {
      sc.state = 4; // collapse to (200, 300) over 5f
      sc.pendingModeSwitch = true;
      const dur = this.scaledFrames(5);
      for (const b of sc.buttons) {
        b.tween = makeTween(b.x, b.y, 200, 300, dur, 'inSine');
      }
    }
  }

  // --- Item Board Helpers ---
  getActiveItemList() {
    return this.item.board === 7 ? this.item.list2 : this.item.list1;
  }

  populateItemVars(rec) {
    if (!rec) {
      this.v['item.number'] = 0;
      this.v['item.icon'] = 0;
      this.v['item.gold'] = 0;
      this.v['item.num1'] = [0, 0, 0, 0];
      this.v['item.add1'] = [0, 0, 0, 0];
      return;
    }
    this.v['item.number'] = rec[0] | 0;
    this.v['item.icon'] = rec[1] | 0;
    this.v['item.gold'] = rec[2] | 0;
    this.v['item.num1'] = [rec[3] | 0, rec[5] | 0, rec[7] | 0, rec[9] | 0];
    this.v['item.add1'] = [rec[4] | 0, rec[6] | 0, rec[8] | 0, rec[10] | 0];
  }

  // --- Particle Spawners ---
  spawnSnow() {
    this.particles.snow.active = true;
    this.particles.snow.items = Array.from({ length: 8 }, () => this.makeSnowFlake(true));
  }

  makeSnowFlake(initial = false) {
    const sx = 30 + (this.rand32() % 740);
    const sy = -200 + (this.rand32() % 170);
    const dur = 300 + (this.rand32() % 100);
    return {
      sx, sy,
      ex: sx + 400 + (this.rand32() & 1),
      ey: sy + 800 + (this.rand32() & 1),
      dur,
      t: initial ? this.rand32() % dur : 0,
      angle: 0,
      angStep: (2 + (this.rand32() % 3)) * 146,
      amp: 40 + (this.rand32() % 10),
      frame: 0,
    };
  }

  spawnFireball() {
    this.particles.fireball.active = true;
    let phase = 0;
    this.particles.fireball.items = Array.from({ length: 7 }, (_, i) => {
      phase = (phase + 2925 + (this.rand32() % 5851)) % 40847;
      return {
        cx: 300 + (this.rand32() % 100),
        cy: 200 + (this.rand32() % 100),
        rx: 500 + (this.rand32() % 200),
        ry: 100 + (this.rand32() % 200),
        period: 140 + i * 20,
        phase,
        frame: 0,
      };
    });
  }

  // --- DB01 Helpers ---
  dbExec(op, args) {
    const v = this.v;
    if (op === 'db01.open' || op === 'db01.close' || op === 'db01.dbpath' || op === 'db01.converttool01') {
      return;
    }
    if (op === 'db01.filerecordanalize' || op === 'db01.recordmax') {
      v.recordmax = this.dbRecords.length;
      return;
    }
    if (op === 'db01.check') {
      v.flag = this.dbRecords.length > 0 ? 1 : 0;
      return;
    }
    if (op === 'db01.seek.top') {
      this._dbMatches = this.dbRecords.map((_, i) => i);
      this._dbIdx = -1;
      v.recordmax = this.dbRecords.length;
      v.endoffile = this.dbRecords.length ? 0 : 1;
      return;
    }
    if (op === 'db01.seek.last') {
      this._dbMatches = this.dbRecords.map((_, i) => i);
      this._dbIdx = this.dbRecords.length;
      v.recordmax = this.dbRecords.length;
      v.endoffile = this.dbRecords.length ? 0 : 1;
      return;
    }
    if (op === 'db01.writeonerecord') {
      const row = {
        s7: String(v.s7 || ''),
        s8: String(v.s8 || ''),
        d: [v.d1 | 0, v.d2 | 0, v.d3 | 0, v.d4 | 0, v.d5 | 0, v.d6 | 0, v.d7 | 0, v.d8 | 0],
      };
      this.dbRecords.push(row);
      v.recordmax = this.dbRecords.length;
      this.host.writeDb?.(this.dbRecords);
      return;
    }
    if (op === 'db01.currentarraytovalue') {
      const idx = this._dbMatches?.[this._dbIdx];
      const r = this.dbRecords[idx];
      if (r) {
        v.s7 = r.s7;
        v.s8 = r.s8;
        for (let k = 0; k < 8; k++) v['d' + (k + 1)] = r.d[k] | 0;
      }
      return;
    }
    if (op === 'db01.readonerecord') {
      if (!this._dbMatches) this._dbMatches = this.dbRecords.map((_, i) => i);
      this._dbIdx = (this._dbIdx ?? -1) + 1;
      v.endoffile = this._dbIdx >= this._dbMatches.length ? 1 : 0;
      return;
    }
    if (op === 'db01.dbsequentialreadreverse') {
      if (!this._dbMatches) {
        this._dbMatches = this.dbRecords.map((_, i) => i);
        this._dbIdx = this._dbMatches.length;
      }
      this._dbIdx--;
      v.endoffile = this._dbIdx < 0 ? 1 : 0;
      return;
    }
    if (op.includes('searchreadnext')) {
      this._dbIdx = (this._dbIdx ?? 0) + 1;
      v.endoffile = !this._dbMatches || this._dbIdx >= this._dbMatches.length ? 1 : 0;
      return;
    }
    if (op.includes('searchread')) {
      const vals = args.map((a) => this.evalExpr(a));
      const matches = [];
      for (let i = 0; i < this.dbRecords.length; i++) {
        const r = this.dbRecords[i];
        let ok = false;
        if (op.includes('id02or')) {
          ok = vals.some((w, k) => (w | 0) !== 0 && r.d[k] === (w | 0));
        } else if (op.includes('id')) {
          ok = vals.every((w, k) => (w | 0) === 0 || r.d[k] === (w | 0));
        } else if (op.includes('2xor1')) {
          ok = r.s7 !== String(vals[0] || '') && r.s8 === String(vals[1] || '');
        } else if (op.includes('read2')) {
          ok = r.s7 === String(vals[0] || '') && r.s8 === String(vals[1] || '');
        } else {
          ok = r.s8 === String(vals[0] || '');
        }
        if (ok) matches.push(i);
      }
      this._dbMatches = matches;
      this._dbIdx = 0;
      v.recordmax = matches.length;
      v.endoffile = matches.length === 0 ? 1 : 0;
    }
  }

  // --- Save / Load Disk Serialization ---
  captureSaveSnapshot() {
    const globals = {};
    for (const [name] of BUILTIN_GLOBALS) {
      globals[name] = deepCopy(this.v[name]);
    }
    const now = new Date();
    return {
      version: 1,
      month: this.v.month | 0,
      day: this.v.day | 0,
      week: this.v.week | 0,
      realYear: now.getFullYear(),
      realMonth: now.getMonth() + 1,
      realDay: now.getDate(),
      loadScript: this.saveScriptName || 'sunday1',
      loadLabel: this.saveLabelName || 'start01',
      globals,
    };
  }

  applySaveSnapshot(snap) {
    if (!snap || !snap.globals) return false;
    for (const [name] of BUILTIN_GLOBALS) {
      if (Object.hasOwn(snap.globals, name)) {
        this.v[name] = deepCopy(snap.globals[name]);
      }
    }
    this.saveScriptName = snap.loadScript || 'sunday1';
    this.saveLabelName = snap.loadLabel || 'start01';
    this.calendar.month = this.v.month | 0;
    this.calendar.day = this.v.day | 0;
    this.calendar.week = this.v.week | 0;
    return true;
  }

  // --- Status02 Step Machine (rei02.exe 0x4187f0 & 0x418b90) ---
  startStatus02(deltas, openText) {
    const s02 = this.status02;
    const queued = [];
    for (let i = 0; i < Math.min(12, deltas.length); i++) {
      const statId = s02.junban[i] | 0;
      let delta = deltas[i] | 0;
      if (statId <= 0 || delta === 0) continue;
      const cur = this.v.param[statId] | 0;
      if (delta < 0) {
        if (cur === 0) continue;
        if (delta < -cur) delta = -cur;
      }
      const nextVal = cur + delta;
      this.v.param[statId] = nextVal;
      if (statId < 12) {
        queued.push({ statId, delta, oldVal: cur, newVal: nextVal });
      }
    }
    if (queued.length === 0) {
      this.v.flag = 0;
      return false;
    }
    this.v.flag = 1;
    // Configure Status panel with old values at locate.under(440, 400)
    const st = this.status;
    st.max = queued.length;
    st.labels = queued.map((q) => q.statId - 1);
    st.vals = queued.map((q) => clamp(q.oldVal, 0, 999));
    st.baseX = 440;
    st.baseY = 400 - (32 * st.max + 8);
    st.x = st.baseX;
    st.y = st.baseY;
    st.tween = null;
    st.state = 1;

    if (openText) {
      this.text.locNormal = [230, 400];
      this.openTextWindow(0);
    }
    s02.active = true;
    s02.openText = openText;
    s02.items = queued;
    s02.stepIdx = 0;
    s02.waitingClick = false;
    s02.stepDelay = 0;
    this.wait.modal = 'status02';
    this.advanceStatus02Step();
    return true;
  }

  advanceStatus02Step() {
    const s02 = this.status02;
    if (s02.stepIdx < s02.items.length) {
      const q = s02.items[s02.stepIdx];
      const prefix = STATUS02_NAMES[q.statId] || '';
      let msg;
      if (q.delta > 0) msg = `${prefix}${q.delta} больше@n`;
      else if (q.newVal > 0) msg = `${prefix}${-q.delta} меньше@n`;
      else msg = `${prefix} минимум @n`;
      this.enqueueTextString(msg);
      this.status.vals[s02.stepIdx] = clamp(q.newVal, 0, 999);
      s02.stepIdx++;
      s02.stepDelay = 10;
    } else if (!s02.waitingClick) {
      s02.waitingClick = true;
      this.wait.textWait = true;
    } else {
      // Finish Status02
      if (s02.openText) {
        this.closeTextWindow();
      }
      this.status.state = 0;
      this.status.x = 808;
      s02.active = false;
      s02.waitingClick = false;
      this.wait.modal = null;
      this.wait.frames = 2;
    }
  }

  // --- Text Window Open/Close Helpers ---
  openTextWindow(mode, crystalAlpha = 20) {
    const t = this.text;
    t.mode = mode;
    t.hidden = false;
    t.waitCursor = false;
    t.lines = [''];
    t.queue = [];
    t.pendingNewline = false;
    t.curLineRaw = '';
    if (mode === 1) {
      const [tx, ty] = t.locBattle;
      t.x = tx;
      t.y = 600;
      t.blendFactor = 0;
      t.tween = makeTween(tx, 600, tx, ty, this.scaledFrames(20), 'outSine');
      t.state = 2;
    } else if (mode === 2) {
      const [tx, ty] = t.locNormal;
      t.x = tx;
      t.y = ty;
      t.blendFactor = 0;
      t.crystalMax = crystalAlpha;
      t.tween = null;
      t.state = 2;
    } else {
      const [tx, ty] = t.locNormal;
      t.x = tx;
      t.y = ty;
      t.blendFactor = 100;
      t.tween = null;
      t.state = 1;
    }
  }

  closeTextWindow() {
    const t = this.text;
    if (t.curLineRaw.trim()) {
      t.history.push({ line: t.curLineRaw.trim(), voice: this.audio.voice });
      if (t.history.length > 120) t.history.shift();
    }
    t.curLineRaw = '';
    t.queue = [];
    t.waitCursor = false;
    if (t.mode === 1) {
      t.tween = makeTween(t.x, t.y, t.x, 600, this.scaledFrames(20), 'inSine');
      t.state = 3;
      t.locBattle = [70, 376];
    } else if (t.mode === 2) {
      t.state = 3;
      t.locNormal = [80, 400];
    } else {
      t.state = 0;
      t.locNormal = [80, 400];
    }
  }

  // --- Execute One Script Command ---
  // Returns: 0=continue(next PC), 4=continue(PC already set), 6=yield/block
  execCommand(cmd) {
    const [op, a, target] = cmd;
    const args = splitArgs(a);
    const v = this.v;

    const readStrArg = (idx) => {
      if (idx >= args.length) return '';
      const tok = args[idx];
      if (tok[0] === '"') return tok.endsWith('"') && tok.length >= 2 ? tok.slice(1, -1) : tok.slice(1);
      const low = tok.toLowerCase();
      if (this.hasVar(low) && typeof this.getVar(low) === 'string') return this.getVar(low);
      return tok;
    };

    const readIdArg = (idx) => normKey(readStrArg(idx));

    switch (op) {
      case 'nop':
      case 'dump':
      case 'd3d.open':
      case 'd3d.close':
        return 0;

      case '=': {
        const eq = a.indexOf('=');
        const lhs = a.slice(0, eq);
        const rhs = a.slice(eq + 1);
        this.assignVar(lhs, this.evalExpr(rhs));
        return 0;
      }

      case 'if':
        if (!this.evalNum(a)) {
          this.script.pc = target;
          return 4;
        }
        return 0;

      case 'loop':
        if (!a || this.evalNum(a)) {
          this.script.pc = target;
          return 4;
        }
        return 0;

      case 'load':
      case 'load.merge':
        this.loadScript(readIdArg(0), args[1] ? readIdArg(1) : '');
        return 4;

      case 'call':
        this.script.pc++;
        if (!this.branchLabel(readStrArg(0), true)) return 4;
        return 4;

      case 'call_or_nop':
        this.script.pc++;
        this.branchLabel(readStrArg(0), true, true);
        return 4;

      case 'goto':
      case 'jump':
        this.branchLabel(readStrArg(0), false, op === 'goto');
        return 4;

      case 'return':
        if (!this.script.stack.length) {
          this.terminated = true;
          return 6;
        }
        [this.script.file, this.script.pc] = this.script.stack.pop();
        return 4;

      case 'on.call':
      case 'on.goto': {
        const idx = this.evalNum(args[0]);
        if (idx >= 1 && idx < args.length) {
          if (op === 'on.call') this.script.pc++;
          this.branchLabel(args[idx], op === 'on.call');
          return 4;
        }
        return 0;
      }

      case 'rand.call':
      case 'rand.goto': {
        if (args.length > 0) {
          const pick = this.rand32() % args.length;
          if (op === 'rand.call') this.script.pc++;
          this.branchLabel(args[pick], op === 'rand.call');
          return 4;
        }
        return 0;
      }

      case 'on.skip':
        this.script.skipActive = true;
        this.script.skipLabel = normKey(args[0]);
        return 0;

      case 'off.skip':
        this.script.skipActive = false;
        this.script.skipLabel = '';
        return 0;

      case 'end':
      case 'stop':
        this.terminated = true;
        this.host.onQuit?.();
        return 6;

      case 'parainit':
        this.initVars();
        return 0;

      case 'debug.mode.check':
        v['debug.flag'] = v['ayanami.ini'][2] | 0;
        return 0;

      // --- Random & Math ---
      case 'rand':
        for (const t of args) this.assignVar(t, this.rand32());
        return 0;

      case 'rand.srand':
        if (args[1]) this.seed = (this.evalNum(args[1]) >>> 0) || 1;
        return 0;

      case 'rand.check':
        v.flag = (this.rand32() % 101) <= this.evalNum(args[0]) ? 1 : 0;
        return 0;

      case 'rand.set':
      case 'rand.add':
      case 'rand.sub':
      case 'rand.sub.band': {
        const lo = this.evalNum(args[0]);
        const hi = this.evalNum(args[1]);
        const span = Math.max(1, hi - lo + 1);
        const r = lo + (this.rand32() % span);
        if (op === 'rand.set') this.assignVar(args[2], r);
        else if (op === 'rand.add') this.assignVar(args[2], this.evalNum(args[2]) + r);
        else this.assignVar(args[2], Math.max(0, this.evalNum(args[2]) - r));
        return 0;
      }

      case 'rand.sub.band2': {
        const lo = this.evalNum(args[0]);
        const hi = this.evalNum(args[1]);
        const cur = this.evalNum(args[2]);
        const span = hi - lo + 1;
        if (span <= 0) this.assignVar(args[3], 0);
        else {
          const r = lo + (this.rand32() % span);
          this.assignVar(args[3], -Math.min(Math.max(0, cur), r));
        }
        return 0;
      }

      case 'max':
      case 'min': {
        const vals = args.map((x) => this.evalNum(x));
        let best = 0;
        for (let i = 1; i < vals.length; i++) {
          if (op === 'max' ? vals[i] > vals[best] : vals[i] < vals[best]) best = i;
        }
        v.recrec = best + 1;
        return 0;
      }

      // --- Strings ---
      case 'string.copy':
        this.assignVar(args[0], this.evalStr(args[1]));
        return 0;

      case 'string.cat':
        this.assignVar(args[0], this.evalStr(args[0]) + this.evalStr(args[1]));
        return 0;

      case 'string.comp':
      case 'string.icomp': {
        let x = this.evalStr(args[0]);
        let y = this.evalStr(args[1]);
        if (op === 'string.icomp') {
          x = x.toLowerCase();
          y = y.toLowerCase();
        }
        v.flag = x === y ? 0 : x < y ? -1 : 1;
        return 0;
      }

      // --- Timing & Flushes ---
      case 'wait': {
        const n = this.evalNum(args[0]);
        this.script.pc++;
        if (n <= 0) return 4;
        this.wait.frames = n * 10;
        this.wait.noSkip = false;
        return 6;
      }

      case 'waitex': {
        const n = this.evalNum(args[0]);
        this.script.pc++;
        if (n <= 0) return 4;
        this.wait.frames = n * 10;
        this.wait.noSkip = true;
        return 6;
      }

      case 'userwait':
        this.script.pc++;
        this.wait.userWait = true;
        return 6;

      case 'flash':
        this.script.pc++;
        this.wait.frames = 2;
        this.wait.noSkip = false;
        return 6;

      case 'flash2':
        this.execBgFunction(17);
        this.script.pc++;
        this.wait.frames = 2;
        this.wait.noSkip = false;
        return 6;

      // --- BG & BGFunction ---
      case 'bgfunction':
      case 'bg.function':
        this.execBgFunction(this.evalNum(args[0]));
        return 0;

      case 'bg.open': {
        const img = readIdArg(0);
        this.bg.prevFunc = this.bg.func;
        this.bg.func = 5;
        this.bg.image = img;
        this.bg.fadeActive = false;
        this.bg.overlapActive = false;
        this.bg.hexActive = false;
        this.bg.hexTiles = [];
        this.maybeUnlockAlbumBg(img);
        return 0;
      }

      case 'bg.load': {
        const img = readIdArg(0);
        this.bg.image = img;
        if (this.bg.func !== 5) this.bg.func = 5;
        this.bg.fadeActive = false;
        this.bg.overlapActive = false;
        this.maybeUnlockAlbumBg(img);
        return 0;
      }

      case 'bg.close':
        this.execBgFunction(this.bg.prevFunc);
        return 0;

      case 'bg.overlap':
      case 'bg.overlap2': {
        const img = readIdArg(0);
        const step = op === 'bg.overlap2' && args[1] ? Math.max(1, this.evalNum(args[1])) : 3;
        this.maybeUnlockAlbumBg(img);
        this.bg.overlapFrom = {
          func: this.bg.func,
          image: this.bg.image,
          roomSnapshot: this.bg.roomSnapshot ? { ...this.bg.roomSnapshot } : null,
        };
        this.bg.func = 5;
        this.bg.image = img;
        this.bg.overlapActive = true;
        this.bg.overlapProgress = 0;
        this.bg.overlapStep = step;
        return 0;
      }

      // --- Girl ---
      case 'girl.open':
        if (args.length >= 1) {
          const id = readIdArg(0);
          this.girl.sprite = id;
          this.girl.mask = args[1] ? readIdArg(1) : id + 'm';
        } else {
          const n = girlLookup(this.girl.dress, this.girl.jotai, false);
          this.girl.sprite = 'g' + pad3(n);
          this.girl.mask = this.girl.sprite + 'm';
        }
        this.girl.state = 1;
        this.girl.timer = 2;
        return 0;

      case 'girl.close':
        this.girl.state = 3;
        this.girl.timer = 2;
        return 0;

      case 'girl.load': {
        const id = readIdArg(0);
        this.girl.sprite = id;
        this.girl.mask = args[1] ? readIdArg(1) : id + 'm';
        return 0;
      }

      case 'girl.load.current': {
        const n = girlLookup(this.girl.dress, this.girl.jotai, false);
        this.girl.sprite = 'g' + pad3(n);
        this.girl.mask = this.girl.sprite + 'm';
        return 0;
      }

      case 'girl.load.number': {
        const n = clamp(this.evalNum(args[0]), 1, 89);
        this.girl.sprite = 'g' + pad3(n);
        this.girl.mask = this.girl.sprite + 'm';
        return 0;
      }

      case 'girl.scroll.width': {
        if (this.girl.tweenX) this.girl.scrollX = this.girl.tweenX.ex;
        const dx = this.evalNum(args[0]);
        const f = this.scaledFrames(this.evalNum(args[1]) || 8);
        this.girl.tweenX = makeTween(this.girl.scrollX, 0, this.girl.scrollX + dx, 0, f, 'outSine');
        if (this.girl.state === 4) { this.girl.state = 1; this.girl.timer = f + 2; }
        return 0;
      }

      case 'girl.scroll.hight': {
        if (this.girl.tweenY) this.girl.scrollY = this.girl.tweenY.ey;
        const dy = this.evalNum(args[0]);
        const f = this.scaledFrames(this.evalNum(args[1]) || 8);
        this.girl.tweenY = makeTween(0, this.girl.scrollY, 0, this.girl.scrollY + dy, f, 'outSine');
        if (this.girl.state === 4) { this.girl.state = 1; this.girl.timer = f + 2; }
        return 0;
      }

      case 'girl.show.hold':
        if (this.evalNum(args[0])) this.girl.state = 5;
        else { this.girl.state = 1; this.girl.timer = 2; }
        return 0;

      case 'girl.set.dress':
        this.girl.dress = this.evalNum(args[0]);
        return 0;

      case 'girl.set.jotai':
        this.girl.jotai = this.evalNum(args[0]);
        return 0;

      case 'girl.set.dress.and.jotai':
        this.girl.dress = v.param[16] | 0 || 1;
        this.girl.jotai = v.param[17] | 0 || 1;
        return 0;

      case 'girl.get.dress.and.jotai':
        v.param[16] = this.girl.dress;
        v.param[17] = this.girl.jotai;
        return 0;

      case 'girl.set.icondress':
        this.girl.dress = ITEM_TO_DRESS[this.evalNum(args[0])] || 0;
        return 0;

      case 'girl.check.put.on.icondress': {
        const d = ITEM_TO_DRESS[this.evalNum(args[0])] || 0;
        if (d === this.girl.dress) v.flag = -1;
        else v.flag = girlLookup(d, this.girl.jotai, true);
        return 0;
      }

      case 'girl.dressnumber.to.itemnumber':
        v.flag = DRESS_TO_ITEM[this.evalNum(args[0])] ?? -1;
        return 0;

      // --- Title ---
      case 'title.open':
        this.title.state = 2;
        this.title.timer = 16;
        this.title.alpha = 0;
        this.title.hover = -1;
        this.title.selectEnabled = false;
        this.title.blinkActive = false;
        this.title.blinkDone = false;
        return 0;

      case 'title.close':
        this.title.state = 3;
        this.title.timer = 28;
        this.title.alpha = 100;
        this.title.selectEnabled = false;
        return 0;

      case 'title.select':
        this.title.selectEnabled = true;
        this.script.pc++;
        this.wait.modal = 'title';
        return 6;

      // --- Calendar ---
      case 'calendar.open': {
        const meta = calendarMeta(v.month | 0, v.day | 0);
        v.week = meta.week;
        this.calendar.month = meta.month;
        this.calendar.day = meta.day;
        this.calendar.week = meta.week;
        if (this.calendar.state === 0 || this.calendar.state === 3) {
          this.calendar.state = 2;
          this.calendar.y = -218;
          this.calendar.tween = makeTween(0, -218, 0, 0, this.scaledFrames(16), 'outSine');
        }
        return 0;
      }

      case 'calendar.close':
        if (this.calendar.state !== 0) {
          this.calendar.state = 3;
          this.calendar.trailing = 4;
          this.calendar.tween = makeTween(0, this.calendar.y, 0, -228, this.scaledFrames(15), 'inSine');
        }
        return 0;

      case 'calendar.update': {
        const meta = calendarMeta(v.month | 0, v.day | 0);
        v.week = meta.week;
        this.calendar.month = meta.month;
        this.calendar.day = meta.day;
        this.calendar.week = meta.week;
        return 0;
      }

      case 'calendar.increment': {
        const meta = addDays(v.month | 0, v.day | 0, 1);
        v.month = meta.month;
        v.day = meta.day;
        v.week = meta.week;
        this.calendar.month = meta.month;
        this.calendar.day = meta.day;
        this.calendar.week = meta.week;
        return 0;
      }

      case 'calendar.demo':
        this.calendar.demo = this.evalNum(args[0]);
        this.calendar.demoTick = 0;
        return 0;

      // --- Command Sidebar ---
      case 'command.open':
        if (this.command.state === 0 || this.command.state === 3) {
          this.command.state = 2;
          this.command.slideY = -600;
          this.command.hover = -1;
          this.command.blinkActive = false;
          this.command.blinkDone = false;
          this.command.tween = makeTween(0, -600, 0, 0, this.scaledFrames(8), 'outSine');
        }
        return 0;

      case 'command.close':
        if (this.command.state !== 0) {
          this.command.state = 3;
          this.command.trailing = 2;
          this.command.selectEnabled = false;
          this.command.tween = makeTween(0, this.command.slideY, 0, -600, this.scaledFrames(8), 'inSine');
        }
        return 0;

      case 'command.select':
        this.command.selectEnabled = true;
        this.command.blinkActive = false;
        this.command.blinkDone = false;
        this.script.pc++;
        this.wait.modal = 'command';
        return 6;

      // --- Text & Print ---
      case 'text.locate':
        this.text.locNormal = [this.evalNum(args[0]), this.evalNum(args[1])];
        return 0;

      case 'text.open':
        this.openTextWindow(0);
        return 0;

      case 'text.open.battle':
        this.openTextWindow(1);
        return 0;

      case 'text.open.crystal':
        this.openTextWindow(2, 20);
        return 0;

      case 'text.open.crystal2':
        this.openTextWindow(2, args[0] ? this.evalNum(args[0]) : 20);
        return 0;

      case 'text.close':
      case 'text.close.all':
        this.closeTextWindow();
        return 0;

      case 'text.move': {
        const dx = this.evalNum(args[0]);
        const dy = this.evalNum(args[1]);
        const f = clamp(this.evalNum(args[2]) || 1, 1, 1024);
        this.text.tween = makeTween(this.text.x, this.text.y, this.text.x + dx, this.text.y + dy, f, 'outSine');
        this.text.state = 4;
        return 0;
      }

      case 'text.hidden.sw':
        this.text.hidden = !!this.evalNum(args[0]);
        return 0;

      case 'text.flash':
        this.flushTextTokens(-1);
        return 0;

      case 'text.flash.on':
        this.wait.textFlashAlways = true;
        return 0;

      case 'text.flash.off':
        this.wait.textFlashAlways = false;
        return 0;

      case 'print': {
        // Parse all comma-separated or adjacent string/var/expr tokens
        const parts = a.match(/"[^"]*"?|[a-zA-Z0-9_.]+(?:\[[^\]]+\])?/g) || [];
        let out = '';
        for (const p of parts) {
          out += this.evalStr(p);
        }
        this.enqueueTextString(out);
        if (this.wait.textFlashAlways) this.flushTextTokens(-1);
        return 0;
      }

      case 'text.wait':
        this.script.pc++;
        if (this.text.queue.length === 0) {
          this.text.waitCursor = true;
          this.wait.userWait = true;
        } else {
          this.wait.textWait = true;
        }
        return 6;

      // --- Face Portraits ---
      case 'face.locate': {
        const slot = this.evalNum(args[0]) - 1;
        if (slot >= 0 && slot < 5) {
          this.faces[slot].x = this.evalNum(args[1]);
          this.faces[slot].y = this.evalNum(args[2]);
        }
        return 0;
      }

      case 'face.locate.default':
        for (let i = 0; i < 5; i++) {
          this.faces[i].x = FACE_DEFAULTS[i][0];
          this.faces[i].y = FACE_DEFAULTS[i][1];
        }
        return 0;

      case 'face.style': {
        const slot = this.evalNum(args[0]) - 1;
        if (slot >= 0 && slot < 5) this.faces[slot].style = this.evalNum(args[1]);
        return 0;
      }

      case 'face.open': {
        const slot = this.evalNum(args[0]) - 1;
        if (slot >= 0 && slot < 5) {
          const f = this.faces[slot];
          if (args.length >= 3) {
            f.img = readIdArg(1);
            f.style = this.evalNum(args[2]);
            f.overlapActive = false;
            f.tintColor = null;
          } else if (args.length === 2) {
            f.style = this.evalNum(args[1]);
          }
          f.state = 2;
          f.timer = 2;
        }
        return 0;
      }

      case 'face.load': {
        const slot = this.evalNum(args[0]) - 1;
        if (slot >= 0 && slot < 5) {
          const f = this.faces[slot];
          if (args.length >= 3) f.style = this.evalNum(args[2]);
          f.img = readIdArg(1);
          f.overlapActive = false;
          f.tintColor = null;
        }
        return 0;
      }

      case 'face.load.jotai':
      case 'face.open.jotai': {
        const slot = this.evalNum(args[0]) - 1;
        if (slot >= 0 && slot < 5) {
          const f = this.faces[slot];
          const isOpen = op === 'face.open.jotai';
          if (isOpen) {
            f.style = this.evalNum(args[1]);
            f.state = 2;
            f.timer = 2;
          }
          const startIdx = isOpen ? 2 : 1;
          const j = clamp(v.param[17] | 0 || 1, 1, 7);
          const pick = args[startIdx + j - 1] || args[startIdx];
          if (pick) {
            f.img = normKey(pick);
            f.overlapActive = false;
            f.tintColor = null;
          }
        }
        return 0;
      }

      case 'face.overlap.load': {
        const slot = this.evalNum(args[0]) - 1;
        if (slot >= 0 && slot < 5) {
          const f = this.faces[slot];
          f.overlapImg = readIdArg(1);
          f.overlapActive = true;
          f.overlapProgress = 0;
          f.tintColor = null;
        }
        return 0;
      }

      case 'face.color.load': {
        const slot = this.evalNum(args[0]) - 1;
        if (slot >= 0 && slot < 5) {
          const f = this.faces[slot];
          f.img = readIdArg(1);
          const colRef = this.evalNum(args[2]);
          const r = colRef & 0xff;
          const g = (colRef >> 8) & 0xff;
          const b = (colRef >> 16) & 0xff;
          f.tintColor = `rgb(${r},${g},${b})`;
          f.tintPct = clamp(this.evalNum(args[3]), 0, 100);
          f.overlapActive = false;
        }
        return 0;
      }

      case 'face.close': {
        const slot = this.evalNum(args[0]) - 1;
        if (slot >= 0 && slot < 5) {
          this.faces[slot].state = 3;
          this.faces[slot].timer = 2;
        }
        return 0;
      }

      case 'face.close.all':
        for (const f of this.faces) {
          if (f.state !== 0) { f.state = 3; f.timer = 2; }
        }
        return 0;

      // --- Select / Choice ---
      case 'select.locate':
        this.select.x = this.evalNum(args[0]);
        this.select.y = this.evalNum(args[1]);
        return 0;

      case 'select': {
        // Ensure any pending dialogue text is visible
        this.flushTextTokens(-1);
        const opts = args.slice(0, 14).map((x) => this.evalStr(x));
        const maxBytes = opts.reduce((m, s) => Math.max(m, s.length), 0);
        const extraW = Math.max(0, maxBytes * 15 - 185);
        const nx = Math.floor((extraW + 14) / 15);
        const ny = Math.floor((opts.length * 29 + 15) / 16);
        const hlNx = Math.max(9, maxBytes - 3);
        this.select.options = opts;
        this.select.nx = nx;
        this.select.ny = ny;
        this.select.hlNx = hlNx;
        this.select.boxW = 224 + nx * 16;
        this.select.boxH = 25 + ny * 16;
        this.select.barW = 32 + hlNx * 16;
        this.select.selected = -1;
        this.select.keyMode = false;
        this.select.state = 1;
        this.script.pc++;
        this.wait.modal = 'select';
        return 6;
      }

      case 'select.goto': {
        const idx = (v['select.number'] | 0) - 1;
        if (idx >= 0 && idx < args.length) {
          this.branchLabel(args[idx], false);
          return 4;
        }
        return 0;
      }

      // --- Status & Status02 ---
      case 'status.locate':
        this.status.baseX = this.evalNum(args[0]);
        this.status.baseY = this.evalNum(args[1]);
        this.status.x = this.status.baseX;
        this.status.y = this.status.baseY;
        return 0;

      case 'status.locate.under':
        this.status.baseX = this.evalNum(args[0]);
        this.status.baseY = this.evalNum(args[1]) - (32 * this.status.max + 8);
        this.status.x = this.status.baseX;
        this.status.y = this.status.baseY;
        return 0;

      case 'status.default':
        this.status.baseX = 440;
        this.status.baseY = 20;
        this.status.max = 11;
        this.status.labels = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
        this.status.vals = new Array(11).fill(0);
        return 0;

      case 'status.max':
        this.status.max = clamp(this.evalNum(args[0]), 1, 11);
        this.status.vals = new Array(this.status.max).fill(0);
        return 0;

      case 'status.set':
        this.status.max = clamp(args.length, 1, 11);
        this.status.labels = args.slice(0, 11).map((x) => {
          const k = this.evalNum(x) - 1;
          return k >= 0 && k < 11 ? k : 0;
        });
        this.status.vals = new Array(this.status.max).fill(0);
        return 0;

      case 'status.sval': {
        const r = this.evalNum(args[0]) - 1;
        if (r >= 0 && r < this.status.vals.length) {
          this.status.vals[r] = clamp(this.evalNum(args[1]), 0, 999);
        }
        return 0;
      }

      case 'status.open':
        this.status.x = this.status.baseX;
        this.status.y = this.status.baseY;
        this.status.tween = null;
        this.status.state = 1;
        return 0;

      case 'status.open.smooth': {
        const dur = this.scaledFrames(5);
        this.status.y = this.status.baseY;
        if (dur <= 0) {
          this.status.x = this.status.baseX;
          this.status.tween = null;
          this.status.state = 1;
        } else {
          this.status.x = 800;
          this.status.tween = makeTween(800, this.status.baseY, this.status.baseX, this.status.baseY, dur, 'outSine');
          this.status.state = 2;
        }
        return 0;
      }

      case 'status.close':
        this.status.state = 0;
        this.status.x = 808;
        this.status.tween = null;
        return 0;

      case 'status.close.smooth': {
        const dur = this.scaledFrames(5);
        if (dur <= 0) {
          this.status.state = 0;
          this.status.x = 808;
          this.status.tween = null;
        } else {
          this.status.tween = makeTween(this.status.x, this.status.baseY, 808, this.status.baseY, dur, 'inSine');
          this.status.state = 3;
        }
        return 0;
      }

      case 'status02.junban':
        if (args.length === 0) {
          this.status02.junban = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
        } else {
          this.status02.junban = new Array(13).fill(0);
          for (let i = 0; i < Math.min(13, args.length); i++) {
            this.status02.junban[i] = this.evalNum(args[i]);
          }
        }
        return 0;

      case 'status02.show':
      case 'status02.show.notextopen': {
        const deltas = args.map((x) => this.evalNum(x));
        this.script.pc++;
        const started = this.startStatus02(deltas, op === 'status02.show' ? 1 : 0);
        return started ? 6 : 4;
      }

      // --- Schedule ---
      case 'schedule.topday': {
        const m = this.evalNum(args[0]);
        const d = this.evalNum(args[1]);
        this.schedule.topMonth = m;
        this.schedule.topDay = d;
        for (let i = 0; i < 6; i++) {
          const meta = addDays(m, d, i);
          Object.assign(this.schedule.slots[i], meta, { act: -1, flash: 0, forced: false });
        }
        return 0;
      }

      case 'schedule.afterday.check': {
        const meta = addDays(this.evalNum(args[0]), this.evalNum(args[1]), this.evalNum(args[2]));
        v['schedule.mm'] = meta.month;
        v['schedule.dd'] = meta.day;
        v['schedule.ww'] = meta.week;
        v['schedule.flagvacation'] = meta.flagVacation;
        v['schedule.dayholiday'] = meta.dayHoliday;
        v['schedule.dayloveevent'] = meta.dayLoveEvent;
        v['schedule.date'] = formatGameDate(meta.month, meta.day, meta.week);
        return 0;
      }

      case 'schedule.open': {
        const sc = this.schedule;
        sc.kekka = false;
        sc.customList = null;
        sc.state = 2;
        sc.trayX = 140;
        sc.trayY = -200;
        sc.trayTween = makeTween(140, -200, 140, 80, this.scaledFrames(8), 'outSine');
        this.buildScheduleButtons(10, 'open', 15);
        return 0;
      }

      case 'schedule.close': {
        const sc = this.schedule;
        sc.selectEnabled = false;
        sc.state = 3;
        sc.trayTween = makeTween(sc.trayX, sc.trayY, 140, -200, this.scaledFrames(12), 'inSine');
        const dur = this.scaledFrames(15);
        sc.buttons.forEach((b, i) => {
          const ex = 400 + Math.trunc((i * 200) / Math.max(1, sc.buttons.length));
          const ey = 300 + Math.trunc((i * 200) / Math.max(1, sc.buttons.length));
          b.tween = makeTween(b.x, b.y, ex, ey, dur, 'inSine');
        });
        return 0;
      }

      case 'schedule.clear':
        v['schedule.count'] = 0;
        this.schedule.slots.forEach((sl, i) => {
          sl.act = -1;
          sl.forced = false;
          sl.flash = 6 + i;
        });
        this.schedule.customList = null;
        this.checkScheduleModeChange();
        return 0;

      case 'schedule.max':
        return 0;

      case 'schedule.set':
        this.schedule.customList = args.map((x) => {
          const k = this.evalNum(x);
          return k >= 1 && k <= 18 ? k : 1;
        });
        this.buildScheduleButtons(this.schedule.gridOriginX, null, 0);
        return 0;

      case 'schedule.kekka.open':
        this.schedule.kekka = true;
        this.schedule.trayTween = makeTween(140, this.schedule.trayY, 140, 208, this.scaledFrames(10), 'outSine');
        return 0;

      case 'schedule.kekka.close':
        this.schedule.kekka = false;
        this.schedule.trayTween = makeTween(140, this.schedule.trayY, 140, 80, this.scaledFrames(8), 'outSine');
        return 0;

      case 'schedule.mode.change':
        v.flag = this.schedule.state === 4 || this.schedule.state === 5 ? 1 : 0;
        return 0;

      case 'schedule.erase.oneday': {
        const sc = this.schedule;
        const cnt = v['schedule.count'] | 0;
        if (cnt > 0) {
          v['schedule.count'] = cnt - 1;
          sc.slots[cnt - 1].act = -1;
          sc.slots[cnt - 1].forced = false;
          sc.slots[cnt - 1].flash = 6;
          this.checkScheduleModeChange();
        }
        this.script.pc++;
        this.wait.frames = 6;
        return 6;
      }

      case 'schedule.user.set': {
        const actId = clamp(this.evalNum(args[0]), 1, 18);
        const cnt = v['schedule.count'] | 0;
        if (cnt < 6) {
          v['schedule.table'][cnt] = actId;
          this.schedule.slots[cnt].act = actId - 1;
          this.schedule.slots[cnt].forced = true;
          this.schedule.slots[cnt].flash = 6;
          v['schedule.count'] = cnt + 1;
          this.checkScheduleModeChange();
        }
        this.script.pc++;
        this.wait.frames = 6;
        return 6;
      }

      case 'schedule.select':
        this.schedule.selectEnabled = true;
        this.schedule.hover = -1;
        this.schedule.blinkActive = false;
        this.script.pc++;
        this.wait.modal = 'schedule';
        return 6;

      // --- ShopButton (City) ---
      case 'shopbotton.set.comic':
        this.shopButton.comicVisible = !!this.evalNum(args[0]);
        return 0;

      case 'shopbotton.open': {
        const sb = this.shopButton;
        sb.state = 2;
        sb.hover = -1;
        sb.chosenIdx = -1;
        sb.blinkTimer = 0;
        const dur = this.scaledFrames(6);
        for (const b of sb.buttons) {
          b.cx = 400;
          b.cy = 200;
          b.btnState = 0;
          b.tween = makeTween(400, 200, b.x, b.y, dur, 'outSine');
        }
        return 0;
      }

      case 'shopbotton.close': {
        const sb = this.shopButton;
        sb.selectEnabled = false;
        sb.state = 3;
        const dur = this.scaledFrames(6);
        sb.buttons.forEach((b, i) => {
          const isChosen = i === sb.chosenIdx && i !== 9;
          b.tween = makeTween(b.cx, b.cy, isChosen ? 231 : -776, isChosen ? -60 : 200, dur, 'inSine');
        });
        return 0;
      }

      case 'shopbotton.select':
        this.shopButton.selectEnabled = true;
        this.script.pc++;
        this.wait.modal = 'shopbotton';
        return 6;

      // --- Item Board ---
      case 'item.clear':
        this.item.list1 = [];
        return 0;

      case 'item.clear2':
        this.item.list2 = [];
        return 0;

      case 'item.append':
        if (this.item.list1.length < 40) {
          this.item.list1.push(Array.from({ length: 11 }, (_, i) => this.evalNum(args[i])));
        }
        return 0;

      case 'item.append2':
        if (this.item.list2.length < 91) {
          this.item.list2.push(Array.from({ length: 11 }, (_, i) => this.evalNum(args[i])));
        }
        return 0;

      case 'item.loadboard': {
        const n = clamp(this.evalNum(args[0]), 1, 9);
        this.item.board = n;
        this.item.page = 0;
        this.item.hoverSlot = -1;
        this.item.previewIdx = -1;
        if (n === 8) {
          // Exact Wardrobe filter (rei02.exe 0x40fcd0): (icon == 2 || icon == 18) && itemNo != 14
          this.item.list1 = this.item.list2.filter((it) => (it[1] === 2 || it[1] === 18) && it[0] !== 14);
        }
        return 0;
      }

      case 'item.open':
        this.item.state = 2;
        this.item.y = -508;
        this.item.page = 0;
        this.item.hoverSlot = -1;
        this.item.tween = makeTween(126, -508, 126, 18, this.scaledFrames(8), 'outSine');
        return 0;

      case 'item.close':
        this.item.selectEnabled = false;
        this.item.state = 3;
        this.item.tween = makeTween(126, this.item.y, 126, -508, this.scaledFrames(8), 'inSine');
        return 0;

      case 'item.select':
        this.item.selectEnabled = true;
        this.script.pc++;
        this.wait.modal = 'item';
        return 6;

      case 'item.gold.flash':
        return 0; // renderer always reads live v.gold

      case 'item.count.get':
        v['item.count'] = this.item.list2.length;
        return 0;

      case 'item.count2.get':
        v['item.count'] = this.item.list1.length;
        return 0;

      case 'item.max.check':
        v['item.nokori.count'] = Math.max(0, 91 - this.item.list2.length);
        return 0;

      case 'item.deletecurrent2':
        if (this.item.currentList2Idx >= 0 && this.item.currentList2Idx < this.item.list2.length) {
          this.item.list2.splice(this.item.currentList2Idx, 1);
          this.item.currentList2Idx = -1;
        } else {
          const i = this.item.list2.findIndex((it) => it[0] === (v['item.number'] | 0));
          if (i !== -1) this.item.list2.splice(i, 1);
        }
        return 0;

      case 'item.search1': {
        const id = this.evalNum(args[0]);
        const idx = this.item.list2.findIndex((it) => it[0] === id);
        if (idx !== -1) {
          this.item.currentList2Idx = idx;
          this.populateItemVars(this.item.list2[idx]);
          v.flag = 1;
        } else {
          v.flag = 0;
        }
        return 0;
      }

      case 'item.selectshow': {
        const idx = this.evalNum(args[0]);
        const list = this.getActiveItemList();
        if (idx >= 0 && idx < list.length) {
          this.item.page = Math.floor(idx / 15);
          this.item.previewIdx = idx;
          this.populateItemVars(list[idx]);
        }
        return 0;
      }

      case 'item.table.set': {
        v['item.count'] = this.item.list2.length;
        v['item.table'] = new Array(1003).fill(0);
        this.item.list2.forEach((rec, i) => {
          for (let j = 0; j < 11; j++) v['item.table'][i * 11 + j] = rec[j] | 0;
        });
        return 0;
      }

      case 'item.table.get': {
        const cnt = clamp(v['item.count'] | 0, 0, 91);
        this.item.list2 = [];
        for (let i = 0; i < cnt; i++) {
          const rec = [];
          for (let j = 0; j < 11; j++) rec.push(v['item.table'][i * 11 + j] | 0);
          if (rec[0] > 0) this.item.list2.push(rec);
        }
        return 0;
      }

      // --- Keyin ---
      case 'keyin.open':
        this.keyin.boxOpen = true;
        return 0;

      case 'keyin.close':
        this.keyin.boxOpen = false;
        this.keyin.inputActive = false;
        this.host.onKeyinClose?.();
        return 0;

      case 'keyin.input':
        this.flushTextTokens(-1);
        v['keyin.word'] = '';
        this.keyin.boxOpen = true;
        this.keyin.inputActive = true;
        this.script.pc++;
        this.wait.modal = 'keyin';
        this.host.onKeyinOpen?.();
        return 6;

      case 'keyin.name.open':
      case 'keyin.word.open':
        this.keyin.kanaOpen = true;
        this.keyin.kanaMode = op === 'keyin.name.open' ? 1 : 2;
        this.keyin.kanaBuf = '';
        return 0;

      case 'keyin.name.close':
      case 'keyin.word.close':
        this.keyin.kanaOpen = false;
        this.keyin.kanaSelect = false;
        return 0;

      case 'keyin.name.select':
      case 'keyin.word.select':
        this.flushTextTokens(-1);
        this.keyin.kanaSelect = true;
        this.keyin.kanaBuf = '';
        this.script.pc++;
        this.wait.modal = 'keyinName';
        return 6;

      // --- SaveLoad ---
      case 'saveload.savemode':
        this.saveload.mode = 1;
        return 0;

      case 'saveload.open':
        this.saveload.slots = this.refreshSaveSlots();
        this.saveload.state = 2;
        this.saveload.y = -600;
        this.saveload.hoverSlot = -1;
        this.saveload.hoverReturn = false;
        this.saveload.tween = makeTween(0, -600, 0, 0, this.scaledFrames(8), 'outSine');
        return 0;

      case 'saveload.close':
        this.saveload.selectEnabled = false;
        this.saveload.state = 3;
        this.saveload.mode = 0; // resets to Load mode
        this.saveload.tween = makeTween(0, this.saveload.y, 0, -600, this.scaledFrames(8), 'inSine');
        return 0;

      case 'saveload.select':
        this.saveload.slots = this.refreshSaveSlots();
        this.saveload.selectEnabled = true;
        this.saveload.blinkTimer = 0;
        this.script.pc++;
        this.wait.modal = 'saveload';
        return 6;

      case 'saveload.set.loadscriptname':
        this.saveScriptName = readIdArg(0) || 'sunday1';
        this.saveLabelName = args[1] ? readIdArg(1) : 'start01';
        return 0;

      case 'saveload.disksave': {
        const slot = this.saveload.selectedSlot;
        if (slot >= 0 && slot < 18) {
          const snap = this.captureSaveSnapshot();
          this.saveload.slots[slot] = snap;
          this.host.writeSave?.(slot, snap);
        }
        return 0;
      }

      case 'saveload.diskload': {
        const slot = this.saveload.selectedSlot;
        this.saveload.slots = this.refreshSaveSlots();
        const snap = this.saveload.slots[slot];
        if (snap) this.applySaveSnapshot(snap);
        return 0;
      }

      case 'saveload.loadscript':
        this.loadScript(this.saveScriptName || 'sunday1');
        if (this.saveLabelName) this.branchLabel(this.saveLabelName, false, true);
        return 4;

      // --- Album ---
      case 'album.previewfile': {
        const start = this.evalNum(args[0]) - 1;
        for (let i = 1; i < args.length; i++) {
          const idx = start + i - 1;
          if (idx >= 0 && idx < 33) this.album.previewFiles[idx] = readIdArg(i);
        }
        return 0;
      }

      case 'album.set':
        if (this.evalNum(args[1])) this.unlockAlbumSlot(this.evalNum(args[0]));
        return 0;

      case 'album.open':
        this.album.state = 2;
        this.album.y = -600;
        this.album.hoverSlot = -1;
        this.album.hoverBtn = -1;
        this.album.tween = makeTween(0, -600, 0, 0, this.scaledFrames(8), 'outSine');
        return 0;

      case 'album.close':
        this.album.selectEnabled = false;
        this.album.state = 3;
        this.album.tween = makeTween(0, this.album.y, 0, -600, this.scaledFrames(8), 'inSine');
        return 0;

      case 'album.disable':
        this.album.state = 4;
        return 0;

      case 'album.recover':
        this.album.state = 2;
        this.album.y = 600;
        this.album.tween = makeTween(0, 600, 0, 0, 1, 'linear');
        return 0;

      case 'album.select':
        this.album.selectEnabled = true;
        this.album.blinkTimer = 0;
        this.script.pc++;
        this.wait.modal = 'album';
        return 6;

      // --- Audio ---
      case 'voice':
        this.playChannel('voice', readIdArg(0), args[1] ? !!this.evalNum(args[1]) : false);
        return 0;

      case 'voice.stop':
        this.stopChannel('voice');
        return 0;

      case 'se':
        this.playChannel('se', readIdArg(0), args[1] ? !!this.evalNum(args[1]) : false);
        return 0;

      case 'se.stop':
        this.stopChannel('se');
        return 0;

      case 'se2':
        this.playChannel('se2', readIdArg(0), args[1] ? !!this.evalNum(args[1]) : false);
        return 0;

      case 'se2.stop':
        this.stopChannel('se2');
        return 0;

      case 'music':
        this.playChannel('music', readIdArg(0), args[1] ? !!this.evalNum(args[1]) : false);
        return 0;

      case 'music.replay': {
        const id = readIdArg(0);
        const loop = args[1] ? !!this.evalNum(args[1]) : false;
        const cleanId = !this.audio.musicHigh && id.startsWith('_') ? id.slice(1) : id;
        if (this.audio.music === cleanId && this.audio.musicLoop === loop && loop) return 0;
        this.playChannel('music', id, loop);
        return 0;
      }

      case 'music.stop':
        this.stopChannel('music');
        return 0;

      case 'music.high':
        this.audio.musicHigh = this.evalNum(args[0]) ? 1 : 0;
        return 0;

      case 'music.off':
        this.audio.musicOff = this.evalNum(args[0]) ? 1 : 0;
        if (this.audio.musicOff) this.stopChannel('music');
        return 0;

      case 'sound.play': {
        const chMap = ['voice', 'se', 'music', 'se2'];
        if (args.length === 1) {
          this.playChannel('voice', readIdArg(0), false);
        } else {
          const ch = chMap[clamp(this.evalNum(args[0]) - 1, 0, 3)];
          const loop = args[2] ? !!this.evalNum(args[2]) : false;
          this.playChannel(ch, readIdArg(1), loop);
        }
        return 0;
      }

      case 'sound.stop': {
        const chMap = ['voice', 'se', 'music', 'se2'];
        const ch = chMap[clamp((args[0] ? this.evalNum(args[0]) : 1) - 1, 0, 3)];
        this.stopChannel(ch);
        return 0;
      }

      case 'sound.stop.all':
        for (const ch of ['voice', 'se', 'music', 'se2']) this.stopChannel(ch);
        return 0;

      case 'sound.stop0102':
        this.stopChannel('voice');
        this.stopChannel('se');
        return 0;

      // --- Particles ---
      case 'snow.open':
        this.spawnSnow();
        return 0;
      case 'snow.close':
        this.particles.snow.active = false;
        return 0;
      case 'fireball.open':
        this.spawnFireball();
        return 0;
      case 'fireball.close':
        this.particles.fireball.active = false;
        return 0;
      case 'nebula.open':
        this.particles.nebula.active = true;
        return 0;
      case 'nebula.close':
        this.particles.nebula.active = false;
        return 0;
      case 'matsuri.open':
        this.particles.matsuri.active = true;
        return 0;
      case 'matsuri.close':
        this.particles.matsuri.active = false;
        return 0;

      // --- Staffroll ---
      case 'staffroll.adjast':
        this.staffroll.totalFrames = Math.max(1, this.evalNum(args[0]) || 2500);
        this.staffroll.baseX = this.evalNum(args[1]);
        this.staffroll.baseY = this.evalNum(args[2]);
        this.staffroll.totalHeight = this.evalNum(args[3]) || 3844;
        return 0;

      case 'staffroll.viewport':
        this.staffroll.viewport = args.slice(0, 4).map((x) => this.evalNum(x));
        return 0;

      case 'staffroll.clear':
        this.staffroll.items = [];
        this.staffroll.curY = 0;
        this.staffroll.remHeight = this.staffroll.totalHeight;
        this.staffroll.offsetX = 0;
        this.staffroll.frame = 0;
        return 0;

      case 'staffroll.offsetx':
        this.staffroll.offsetX = this.evalNum(args[0]);
        return 0;

      case 'staffroll.appendhi': {
        const gap = this.evalNum(args[0]);
        this.staffroll.curY += gap;
        this.staffroll.remHeight -= gap;
        return 0;
      }

      case 'staffroll.append': {
        const img = readIdArg(0);
        const h = this.host.getImageDims?.(img)?.h || 200;
        const sr = this.staffroll;
        sr.items.push({
          img,
          x: sr.baseX + sr.offsetX,
          startY: 600 + sr.curY,
          endY: -sr.remHeight,
        });
        sr.curY += h;
        sr.remHeight -= h;
        return 0;
      }

      case 'staffroll.open':
        this.staffroll.active = true;
        this.staffroll.frame = 0;
        return 0;

      case 'staffroll.close':
        this.staffroll.active = false;
        this.staffroll.items = [];
        return 0;

      // --- Battle ---
      case 'battle.open': {
        const bt = this.battle;
        bt.active = true;
        bt.mapState = 2;
        bt.mapX = 19;
        bt.mapY = -424;
        bt.mapTween = makeTween(19, -424, 19, 89, this.scaledFrames(16), 'outSine');
        bt.overlapActive = false;
        bt.anime2Active = false;
        bt.shindo = null;
        bt.angel7Mode = 0;
        bt.angelMarker.visible = false;
        bt.angelMarker.tagVisible = false;
        bt.angelMarker.radarVisible = false;
        for (const e of bt.evaMarkers) { e.visible = false; e.tagVisible = false; }
        for (const m of bt.meters) { m.state = 0; m.tween = null; }
        return 0;
      }

      case 'battle.close': {
        const bt = this.battle;
        bt.mapState = 3;
        bt.mapTween = makeTween(19, bt.mapY, 19, -424, this.scaledFrames(15), 'inSine', 14);
        bt.anime2Active = false;
        bt.overlapActive = false;
        bt.angelMarker.closeTimer = 15;
        for (const e of bt.evaMarkers) if (e.visible) e.closeTimer = 15;
        for (let i = 0; i < 4; i++) this.closeBattleMeter(i);
        return 0;
      }

      case 'battle.quickclose':
        this.battle.active = false;
        this.battle.mapState = 0;
        this.battle.anime2Active = false;
        this.battle.overlapActive = false;
        for (const m of this.battle.meters) m.state = 0;
        return 0;

      case 'battle.setview':
        this.battle.mapId = clamp(this.evalNum(args[0]), 1, 24);
        this.battle.angel7Mode = 0;
        this.battle.anime2Active = false;
        this.battle.overlapActive = false;
        return 0;

      case 'battle.flash':
        return 0;

      case 'battle.overlapview':
        this.battle.overlapA = clamp(this.evalNum(args[0]), 1, 24);
        this.battle.overlapB = clamp(this.evalNum(args[1]), 1, 24);
        this.battle.overlapStep = Math.max(1, this.evalNum(args[2]) || 5);
        this.battle.overlapPct = 0;
        this.battle.overlapActive = true;
        this.battle.mapId = this.battle.overlapA;
        return 0;

      case 'battle.anime2view.on':
        this.battle.anime2A = clamp(this.evalNum(args[0]), 1, 24);
        this.battle.anime2B = clamp(this.evalNum(args[1]), 1, 24);
        this.battle.anime2Tick = 0;
        this.battle.anime2Active = true;
        return 0;

      case 'battle.anime2view.off':
        this.battle.anime2Active = false;
        return 0;

      case 'battle.angel':
        this.battle.angelId = clamp(this.evalNum(args[0]), 3, 17);
        this.battle.angelMarker.tag13Tick = 0;
        return 0;

      case 'battle.set7angel': {
        const mode = this.evalNum(args[0]);
        const bt = this.battle;
        if (bt.angelId !== 7) return 0;
        bt.angel7Mode = mode;
        const dur = this.scaledFrames(30);
        if (mode === 1) {
          bt.angel7TweenA = makeTween(0, 0, 10, 30, dur, 'inOutSine');
          bt.angel7TweenB = makeTween(0, 0, -10, -30, dur, 'inOutSine');
        } else if (mode === 2) {
          bt.angel7TweenA = makeTween(15, -20, -15, 20, dur, 'inOutSine');
          bt.angel7TweenB = makeTween(-15, 20, 15, -20, dur, 'inOutSine');
        } else if (mode === 3) {
          bt.angel7TweenA = makeTween(15, -20, 0, 0, dur, 'inOutSine');
          bt.angel7TweenB = makeTween(-15, 20, 0, 0, dur, 'inOutSine');
        } else {
          bt.angel7Mode = 0;
        }
        return 0;
      }

      case 'battle.meter.open':
        this.openBattleMeter(this.evalNum(args[0]));
        return 0;

      case 'battle.meter.close':
        this.closeBattleMeter(this.evalNum(args[0]));
        return 0;

      case 'battle.meter.allclose':
        for (let i = 0; i < 4; i++) this.closeBattleMeter(i);
        return 0;

      case 'battle.setsonsho':
      case 'battle.setkougeki':
      case 'battle.setbougyo': {
        const u = this.evalNum(args[0]);
        const val = clamp(this.evalNum(args[1]), 0, 999);
        const m = this.battle.meters[u];
        if (m && u >= 0 && u <= 2) {
          const field = op.slice(10);
          const disp = field + 'Disp';
          const twField = field + 'Tw';
          const dur = clamp(Math.abs((m[disp] | 0) - val), 1, 200);
          if (field === 'sonsho' && val < m[disp]) m.dmgBlink = 1;
          m[field] = val;
          m[twField] = makeTween(m[disp], 0, val, 0, this.scaledFrames(dur), 'outSine');
        }
        return 0;
      }

      case 'battle.setangelhp': {
        const val = Math.max(0, this.evalNum(args[0]));
        const m = this.battle.meters[3];
        const dur = clamp(Math.abs((m.hpDisp | 0) - val), 1, 200);
        if (val < m.hpDisp) m.dmgBlink = 1;
        m.hp = val;
        m.hpTw = makeTween(m.hpDisp, 0, val, 0, this.scaledFrames(dur), 'outSine');
        return 0;
      }

      case 'battle.view.openangelmaker':
      case 'battle.view.openquickangelmaker': {
        const am = this.battle.angelMarker;
        am.visible = true;
        am.closeTimer = 0;
        am.x = this.evalNum(args[0]);
        am.y = this.evalNum(args[1]);
        const deg = this.evalNum(args[2]);
        am.angle = (deg * Math.PI) / 180;
        am.dirIdx = quantizeAngleDir(am.angle + Math.PI);
        am.blinkTimer = op.includes('quick') ? 0 : 22;
        am.tween = null;
        return 0;
      }

      case 'battle.view.closeangelmaker':
      case 'battle.view.closequickangelmaker':
        if (op.includes('quick')) {
          this.battle.angelMarker.visible = false;
          this.battle.angelMarker.closeTimer = 0;
        } else {
          this.battle.angelMarker.closeTimer = args[0] ? this.evalNum(args[0]) : 15;
        }
        return 0;

      case 'battle.view.moveangelmaker': {
        const am = this.battle.angelMarker;
        const nx = this.evalNum(args[0]);
        const ny = this.evalNum(args[1]);
        const frames = this.scaledFrames(this.evalNum(args[2]) || 16);
        const mode = args[3] ? this.evalNum(args[3]) : 0;
        am.angle = Math.atan2(am.x - nx, am.y - ny);
        am.dirIdx = quantizeAngleDir(am.angle + Math.PI);
        const curve = mode === 1 ? 'linear' : mode === 2 ? 'outSine' : 'inOutSine';
        am.tween = makeTween(am.x, am.y, nx, ny, frames, curve);
        am.visible = true;
        return 0;
      }

      case 'battle.view.angelmaker.tag':
        this.battle.angelMarker.tagVisible = !!this.evalNum(args[0]);
        this.battle.angelMarker.tagBlink = 16;
        return 0;

      case 'battle.view.angelmaker.radar':
        this.battle.angelMarker.radarVisible = !!this.evalNum(args[0]);
        this.battle.angelMarker.radarBlink = 16;
        return 0;

      case 'battle.view.openevamaker':
      case 'battle.view.openquickevamaker': {
        const u = this.evalNum(args[0]);
        const em = this.battle.evaMarkers[u];
        if (em) {
          em.visible = true;
          em.closeTimer = 0;
          em.x = this.evalNum(args[1]);
          em.y = this.evalNum(args[2]);
          em.blinkTimer = op.includes('quick') ? 0 : 22;
          em.tween = null;
        }
        return 0;
      }

      case 'battle.view.closeevamaker':
      case 'battle.view.closequickevamaker': {
        const u = this.evalNum(args[0]);
        const em = this.battle.evaMarkers[u];
        if (em) {
          if (op.includes('quick')) { em.visible = false; em.closeTimer = 0; }
          else em.closeTimer = 15;
        }
        return 0;
      }

      case 'battle.view.moveevamaker': {
        const u = this.evalNum(args[0]);
        const em = this.battle.evaMarkers[u];
        if (em) {
          const nx = this.evalNum(args[1]);
          const ny = this.evalNum(args[2]);
          const frames = this.scaledFrames(this.evalNum(args[3]) || 16);
          em.tween = makeTween(em.x, em.y, nx, ny, frames, 'inOutSine');
          em.visible = true;
        }
        return 0;
      }

      case 'battle.view.evamaker.tag': {
        const u = this.evalNum(args[0]);
        const em = this.battle.evaMarkers[u];
        if (em) {
          em.tagVisible = !!this.evalNum(args[1]);
          em.tagBlink = 16;
        }
        return 0;
      }

      case 'battle.view.centermoniter.jogedo':
        this.battle.shindo = {
          ax: this.evalNum(args[0]),
          ay: this.evalNum(args[1]),
          frames: clamp(this.evalNum(args[2]) || 10, 1, 1024),
          step: 0,
        };
        return 0;

      case 'battle.view.centermoniter.stop':
        this.battle.mapState = 4;
        return 0;

      case 'battle.view.centermoniter.restart':
        this.battle.mapState = 2;
        this.battle.mapY = -424;
        this.battle.mapTween = makeTween(19, -424, 19, 89, this.scaledFrames(16), 'outSine');
        return 0;

      default: {
        // DB01 commands
        if (op.startsWith('db01.')) {
          this.dbExec(op, args);
          return 0;
        }
        // Event / Event1e / Event2 / Event3 commands
        const em = op.match(/^(event1e|event[23]?)\.(.*)$/);
        if (em) {
          this.execEventCommand(em[1], em[2], args, readIdArg);
          return 0;
        }
        return 0;
      }
    }
  }

  openBattleMeter(idx) {
    const m = this.battle.meters[idx];
    if (!m) return;
    const cfg = [
      [-354, 24, 6, 12, 16],
      [800, 424, 6, 14, 16],
      [-354, 24, 512, 8, 16],
      [800, 424, 512, 12, 20],
    ][idx];
    m.state = 2;
    m.x = cfg[0];
    m.y = cfg[2];
    m.tween = makeTween(cfg[0], cfg[2], cfg[1], cfg[2], this.scaledFrames(cfg[4]), 'outSine', this.scaledFrames(cfg[3]));
  }

  closeBattleMeter(idx) {
    const m = this.battle.meters[idx];
    if (!m || m.state === 0) return;
    const cfg = [
      [24, -354, 6, 1, 16],
      [424, 800, 6, 3, 16],
      [24, -354, 512, 6, 24],
      [424, 800, 512, 8, 24],
    ][idx];
    m.state = 3;
    m.tween = makeTween(m.x, cfg[2], cfg[1], cfg[2], this.scaledFrames(cfg[4]), 'inSine', this.scaledFrames(cfg[3]));
  }

  execEventCommand(chName, sub, args, readIdArg) {
    const ev = this.events[chName];
    if (!ev) return;
    switch (sub) {
      case 'locate':
        ev.x = ev.baseX = this.evalNum(args[0]);
        ev.y = ev.baseY = this.evalNum(args[1]);
        break;
      case 'offset':
        ev.ox = this.evalNum(args[0]);
        ev.oy = this.evalNum(args[1]);
        break;
      case 'open':
        if (args.length >= 1 && args[0]) {
          if (chName === 'event3' && args.length >= 2) {
            ev.img = readIdArg(0);
            ev.img2 = readIdArg(1);
            ev.specialMode = 2;
            ev.altTick = 0;
          } else {
            ev.img = readIdArg(0);
            ev.img2 = '';
            ev.specialMode = chName === 'event3' ? 1 : 0;
          }
          ev.ox = 0;
          ev.oy = 0;
          ev.x = ev.baseX;
          ev.y = ev.baseY;
          ev.scrollTween = null;
          ev.fadeActive = false;
          ev.overlapActive = false;
          ev.atFieldImg = '';
          ev.tintColor = null;
          ev.shindo = null;
          ev.animLimitActive = false;
        }
        ev.hidden = false;
        ev.state = 1;
        break;
      case 'load':
        ev.ox = 0;
        ev.oy = 0;
        ev.x = ev.baseX;
        ev.y = ev.baseY;
        ev.scrollTween = null;
        ev.fadeActive = false;
        ev.overlapActive = false;
        ev.atFieldImg = '';
        ev.tintColor = null;
        ev.shindo = null;
        ev.animLimitActive = false;
        ev.img = readIdArg(0);
        if (args.length >= 2) {
          ev.img2 = readIdArg(1);
          ev.specialMode = chName === 'event3' ? 2 : 5;
          ev.altTick = 0;
        } else {
          ev.img2 = '';
          ev.specialMode = chName === 'event3' ? 1 : 0;
        }
        break;
      case 'close':
        ev.hidden = true;
        ev.state = 0;
        ev.orbit = null;
        ev.shindo = null;
        break;
      case 'fadein':
        ev.fadeActive = true; ev.fadePct = 0; ev.fadeStep = 10; ev.fadeColor = '#000000';
        break;
      case 'fadeout':
        ev.fadeActive = true; ev.fadePct = 100; ev.fadeStep = -10; ev.fadeColor = '#000000';
        break;
      case 'whitein':
        ev.fadeActive = true; ev.fadePct = 0; ev.fadeStep = 10; ev.fadeColor = '#ffffff';
        break;
      case 'whiteout':
        ev.fadeActive = true; ev.fadePct = 100; ev.fadeStep = -10; ev.fadeColor = '#ffffff';
        break;
      case 'overlap':
        ev.overlapPrev = ev.img;
        ev.img = readIdArg(0);
        ev.overlapActive = true;
        ev.overlapProgress = 0;
        break;
      case 'scroll': {
        const dir = this.evalNum(args[0]);
        const frames = clamp(this.evalNum(args[1]) || 30, 1, 1024);
        const dims = this.host.getImageDims?.(ev.img) || { w: ev.innerW, h: ev.innerH };
        const mx = Math.max(0, dims.w - ev.innerW);
        const my = Math.max(0, dims.h - ev.innerH);
        const paths = [
          [0, 0, mx, 0], [mx, 0, 0, 0], [0, 0, 0, my], [0, my, 0, 0],
          [0, 0, mx, my], [mx, my, 0, 0], [0, my, mx, 0], [mx, 0, 0, my],
        ];
        const p = paths[clamp(dir, 0, 7)];
        ev.scrollTween = makeTween(p[0], p[1], p[2], p[3], this.scaledFrames(frames), 'outSine');
        ev.ox = p[0];
        ev.oy = p[1];
        break;
      }
      case 'logic01':
        ev.orbit = {
          cx: this.evalNum(args[0]),
          cy: this.evalNum(args[1]),
          rx: this.evalNum(args[2]),
          ry: this.evalNum(args[3]),
          period: clamp(this.evalNum(args[4]) || 60, 1, 4096),
          angle: 0,
        };
        break;
      case 'loadfadecolor':
      case 'loadfadecolor2': {
        ev.img = readIdArg(0);
        ev.img2 = '';
        if (sub === 'loadfadecolor2') {
          const colRef = this.evalNum(args[1]);
          ev.tintColor = `rgb(${colRef & 0xff},${(colRef >> 8) & 0xff},${(colRef >> 16) & 0xff})`;
          ev.tintPct = clamp(this.evalNum(args[2]), 0, 100);
        } else {
          ev.tintColor = '#ffffff';
          ev.tintPct = 60;
        }
        ev.atFieldImg = '';
        ev.specialMode = 2;
        ev.altTick = 0;
        break;
      }
      case 'loadatfield':
        ev.img = readIdArg(0);
        ev.atFieldImg = readIdArg(1);
        ev.tintColor = null;
        ev.specialMode = 2;
        ev.altTick = 0;
        break;
      case 'loadoverlap':
        ev.overlapPrev = ev.img;
        ev.img = readIdArg(0);
        ev.specialMode = 4;
        ev.overlapActive = true;
        ev.overlapProgress = 0;
        break;
      case 'animelimitcount':
        ev.animLimitActive = true;
        ev.animLimitFrames = this.evalNum(args[0]);
        break;
      case 'shindo':
        ev.shindo = {
          ax: this.evalNum(args[0]),
          ay: this.evalNum(args[1]),
          frames: clamp(this.evalNum(args[2]) || 10, 1, 1024),
          step: 0,
          repeat: ev.shindo?.repeat || false,
        };
        break;
      case 'shindo.repart':
        if (ev.shindo) ev.shindo.repeat = !!this.evalNum(args[0]);
        break;
    }
  }

  // --- Run Synchronous Script Instructions Until Next Yield / Block ---
  runScriptBurst() {
    if (this.terminated) return;
    if (this.isBlocked()) return;
    for (let steps = 0; steps < 10000; steps++) {
      if (this.terminated || this.isBlocked()) return;
      const scr = this.game[this.script.file];
      if (!scr || this.script.pc >= scr.code.length) {
        this.terminated = true;
        return;
      }
      const cmd = scr.code[this.script.pc];
      const rc = this.execCommand(cmd);
      if (rc === 0) {
        this.script.pc++;
      } else if (rc === 4) {
        // PC already updated
      } else {
        // Blocked / yielded
        return;
      }
    }
    throw new Error(`Script stalled at ${this.script.file}:${this.script.pc}`);
  }

  isBlocked() {
    const w = this.wait;
    return w.frames > 0 || w.userWait || w.textWait || w.modal !== null;
  }

  // --- Per-Frame Update (Exact 30 ms / 33.33 FPS Tick) ---
  tick() {
    this.frameCount++;

    // 1. Update BG transitions
    const bg = this.bg;
    if (bg.fadeActive) {
      bg.fadeAlpha += bg.fadeStep;
      if (bg.fadeStep > 0 && bg.fadeAlpha >= 100) {
        bg.fadeAlpha = 100;
        bg.fadeActive = false;
      } else if (bg.fadeStep < 0 && bg.fadeAlpha <= 0) {
        bg.fadeAlpha = 0;
        bg.fadeActive = false;
        bg.func = 6;
      }
    }
    if (bg.overlapActive) {
      bg.overlapProgress += bg.overlapStep;
      if (bg.overlapProgress >= 100) {
        bg.overlapActive = false;
        bg.overlapFrom = null;
      }
    }
    if (bg.hexActive) {
      bg.hexTiles.push([bg.hexX, bg.hexY]);
      bg.hexTimer ^= 1;
      if (bg.hexTimer === 0) {
        if (bg.hexParity === -1) {
          bg.hexParity = 0;
        } else {
          bg.hexX += 90;
          if (bg.hexParity === 0) { bg.hexParity = 1; bg.hexY -= 52; }
          else { bg.hexParity = 0; bg.hexY += 52; }
          if (bg.hexX >= 800) { bg.hexX = -32; bg.hexY += 104; }
          if (bg.hexY >= 600) bg.hexActive = false;
        }
      }
    }

    // 2. Update Girl
    const g = this.girl;
    if (g.tweenX) {
      const [nx, , done] = stepTween(g.tweenX);
      g.scrollX = nx;
      if (done) g.tweenX = null;
    }
    if (g.tweenY) {
      const [, ny, done] = stepTween(g.tweenY);
      g.scrollY = ny;
      if (done) g.tweenY = null;
    }
    if (g.state === 1 && g.timer > 0) {
      if (--g.timer <= 0) g.state = 4;
    } else if (g.state === 3 && g.timer > 0) {
      if (--g.timer <= 0) g.state = 0;
    }

    // 3. Update Title
    const ti = this.title;
    if (ti.state === 2) {
      if (ti.alpha < 100) ti.alpha = Math.min(100, ti.alpha + 4);
      if (--ti.timer <= 0) ti.state = 1;
    } else if (ti.state === 1) {
      if (ti.alpha < 100) ti.alpha = Math.min(100, ti.alpha + 4);
      if (ti.blinkActive) {
        if (ti.blinkTimer < 1) {
          ti.blinkActive = false;
          ti.blinkDone = true;
          this.wait.modal = null;
        } else {
          ti.blinkTimer--;
        }
      }
    } else if (ti.state === 3) {
      if (ti.alpha > 0) ti.alpha = Math.max(0, ti.alpha - 4);
      if (--ti.timer <= 0) ti.state = 0;
    }

    // 4. Update Calendar
    const cal = this.calendar;
    if (cal.tween) {
      const [, ny, done] = stepTween(cal.tween);
      cal.y = ny;
      if (done) {
        cal.tween = null;
        if (cal.state === 2) cal.state = 1;
      }
    } else if (cal.state === 3) {
      if (--cal.trailing <= 0) cal.state = 0;
    }
    if (cal.demo) {
      if (++cal.demoTick >= 10) {
        cal.demoTick = 0;
        const meta = addDays(this.v.month | 0, this.v.day | 0, 1);
        this.v.month = meta.month; this.v.day = meta.day; this.v.week = meta.week;
        cal.month = meta.month; cal.day = meta.day; cal.week = meta.week;
      }
    }

    // 5. Update Command Menu
    const cm = this.command;
    if (cm.tween) {
      const [, ny, done] = stepTween(cm.tween);
      cm.slideY = ny;
      if (done) {
        cm.tween = null;
        if (cm.state === 2) cm.state = 1;
      }
    } else if (cm.state === 3) {
      if (--cm.trailing <= 0) cm.state = 0;
    }
    if (cm.blinkActive) {
      if (cm.blinkTimer < 1) {
        cm.blinkActive = false;
        cm.blinkDone = true;
        this.wait.modal = null;
      } else {
        cm.blinkTimer--;
      }
    }

    // 6. Update Text Window
    const tx = this.text;
    if (tx.tween) {
      const [nx, ny, done] = stepTween(tx.tween);
      tx.x = nx;
      tx.y = ny;
      if (done) {
        tx.tween = null;
        if (tx.state === 2 || tx.state === 4) tx.state = 1;
        else if (tx.state === 3) tx.state = 0;
      }
    }
    if (tx.mode === 1 && (tx.state === 1 || tx.state === 2)) {
      if (tx.blendFactor < 60) tx.blendFactor = Math.min(60, tx.blendFactor + (tx.state === 2 ? 3 : 10));
    } else if (tx.mode === 2) {
      const step = Math.max(2, Math.floor(tx.crystalMax / 10));
      if (tx.state === 2) {
        tx.blendFactor = Math.min(tx.crystalMax, tx.blendFactor + step);
        if (tx.blendFactor >= tx.crystalMax) tx.state = 1;
      } else if (tx.state === 3) {
        tx.blendFactor = Math.max(0, tx.blendFactor - step);
        if (tx.blendFactor <= 0) tx.state = 0;
      }
    }
    if (tx.queue.length > 0) {
      this.flushTextTokens(this.wait.textFlashAlways ? -1 : 1);
    }
    if (this.wait.textWait && tx.queue.length === 0) {
      tx.waitCursor = true;
      this.wait.textWait = false;
      this.wait.userWait = true;
    }
    if (tx.waitCursor) tx.cursorTick = (tx.cursorTick + 1) % 24;

    // 7. Update Faces
    for (const f of this.faces) {
      if (f.state === 2 && --f.timer <= 0) f.state = 1;
      if (f.state === 3 && --f.timer <= 0) f.state = 0;
      if (f.overlapActive) {
        f.overlapProgress += 3;
        if (f.overlapProgress >= 100) {
          f.img = f.overlapImg;
          f.overlapImg = '';
          f.overlapActive = false;
        }
      }
    }

    // 8. Update Select
    if (this.select.state === 3 && --this.select.timer <= 0) this.select.state = 0;

    // 9. Update Events
    for (const ev of Object.values(this.events)) {
      if (ev.state === 0) continue;
      if (ev.scrollTween) {
        const [ox, oy, done] = stepTween(ev.scrollTween);
        ev.ox = ox;
        ev.oy = oy;
        if (done) ev.scrollTween = null;
      }
      if (ev.fadeActive) {
        ev.fadePct += ev.fadeStep;
        if (ev.fadeStep > 0 && ev.fadePct >= 100) { ev.fadePct = 100; ev.fadeActive = false; }
        else if (ev.fadeStep < 0 && ev.fadePct <= 0) { ev.fadePct = 0; ev.fadeActive = false; }
      }
      if (ev.overlapActive) {
        ev.overlapProgress += ev.kind === 'event3' ? 3 : 10;
        if (ev.overlapProgress >= 100) {
          ev.overlapActive = false;
          ev.overlapPrev = '';
          if (ev.kind === 'event3') ev.specialMode = 1;
        }
      }
      if (ev.specialMode === 2 || ev.specialMode === 5) {
        ev.altTick++;
        if (ev.animLimitActive && ev.specialMode === 2) {
          if (--ev.animLimitFrames <= 0) {
            ev.animLimitActive = false;
            ev.specialMode = 1;
            ev.tintColor = null;
            ev.atFieldImg = '';
          }
        }
      }
      if (ev.shindo) {
        ev.shindo.step++;
        const theta = (Math.PI * 0.5) * Math.max(0, 1 - ev.shindo.step / ev.shindo.frames);
        const sgn = ev.shindo.step & 1 ? 1 : -1;
        const mag = Math.sin(theta);
        ev.x = Math.trunc(ev.baseX + sgn * ev.shindo.ax * mag);
        ev.y = Math.trunc(ev.baseY + sgn * ev.shindo.ay * mag);
        if (ev.shindo.step >= ev.shindo.frames) {
          if (ev.shindo.repeat) ev.shindo.step = 0;
          else { ev.x = ev.baseX; ev.y = ev.baseY; ev.shindo = null; }
        }
      }
      if (ev.orbit) {
        const o = ev.orbit;
        o.angle = (o.angle + Math.trunc(40960 / o.period)) % 40847;
        const rad = (o.angle / 10) * ((2 * Math.PI) / 4096);
        ev.x = Math.trunc(o.cx + o.rx * Math.sin(rad));
        ev.y = Math.trunc(o.cy + o.ry * Math.cos(rad));
      }
    }

    // 10. Update Status & Status02
    const st = this.status;
    if (st.tween) {
      const [nx, ny, done] = stepTween(st.tween);
      st.x = nx;
      st.y = ny;
      if (done) {
        st.tween = null;
        if (st.state === 2) st.state = 1;
        else if (st.state === 3) st.state = 0;
      }
    }
    const s02 = this.status02;
    if (s02.active && !s02.waitingClick) {
      if (s02.stepDelay > 0) s02.stepDelay--;
      if (s02.stepDelay <= 0 && tx.queue.length === 0) {
        this.advanceStatus02Step();
      }
    }

    // 11. Update Schedule
    const sc = this.schedule;
    if (sc.trayTween) {
      const [nx, ny, done] = stepTween(sc.trayTween);
      sc.trayX = nx;
      sc.trayY = ny;
      if (done) {
        sc.trayTween = null;
        if (sc.state === 2) sc.state = 1;
        else if (sc.state === 3) sc.state = 0;
      }
    }
    let anyBtnMoving = false;
    for (const b of sc.buttons) {
      if (b.tween) {
        const [nx, ny, done] = stepTween(b.tween);
        b.x = nx;
        b.y = ny;
        if (done) b.tween = null;
        else anyBtnMoving = true;
      } else if (sc.state === 1) {
        b.floatPhase = (b.floatPhase + 1) % b.floatPer;
      }
    }
    if (sc.state === 4 && !anyBtnMoving) {
      sc.state = 5;
      this.buildScheduleButtons(5, 'center', 5);
    } else if (sc.state === 5 && !anyBtnMoving) {
      sc.state = 1;
      sc.pendingModeSwitch = false;
    }
    for (const sl of sc.slots) if (sl.flash > 0) sl.flash--;
    if (sc.blinkActive) {
      if (--sc.blinkTimer <= 0) {
        sc.blinkActive = false;
        if (sc.blinkBtnIdx >= 0 && sc.buttons[sc.blinkBtnIdx]) sc.buttons[sc.blinkBtnIdx].btnState = 0;
        this.wait.modal = null;
      }
    }

    // 12. Update ShopButton
    const sb = this.shopButton;
    if (sb.state === 2 || sb.state === 3) {
      let moving = false;
      for (const b of sb.buttons) {
        if (b.tween) {
          const [nx, ny, done] = stepTween(b.tween);
          b.cx = nx; b.cy = ny;
          if (done) b.tween = null; else moving = true;
        }
      }
      if (!moving) sb.state = sb.state === 2 ? 1 : 0;
    }
    if (sb.blinkTimer > 0) {
      if (--sb.blinkTimer <= 0) this.wait.modal = null;
    }

    // 13. Update Item Board
    const it = this.item;
    if (it.tween) {
      const [nx, ny, done] = stepTween(it.tween);
      it.x = nx; it.y = ny;
      if (done) {
        it.tween = null;
        if (it.state === 2) it.state = 1;
        else if (it.state === 3) it.state = 0;
      }
    }
    if (it.blinkTimer > 0) {
      if (--it.blinkTimer <= 0) this.wait.modal = null;
    }

    // 14. Update SaveLoad
    const sl = this.saveload;
    if (sl.tween) {
      const [, ny, done] = stepTween(sl.tween);
      sl.y = ny;
      if (done) {
        sl.tween = null;
        if (sl.state === 2) sl.state = 1;
        else if (sl.state === 3) sl.state = 0;
      }
    }
    if (sl.blinkTimer > 0) {
      if (--sl.blinkTimer <= 0) this.wait.modal = null;
    }

    // 15. Update Album
    const al = this.album;
    if (al.tween) {
      const [, ny, done] = stepTween(al.tween);
      al.y = ny;
      if (done) {
        al.tween = null;
        if (al.state === 2) al.state = 1;
        else if (al.state === 3) al.state = 0;
      }
    }
    if (al.blinkTimer > 0) {
      if (--al.blinkTimer <= 0) {
        const tgt = al.blinkTarget;
        al.blinkTarget = null;
        if (tgt && tgt.type === 'slot') {
          const idx = (al.page - 1) * 11 + tgt.idx;
          const s1 = al.previewFiles[idx] || '';
          this.v['album.number'] = idx;
          this.v.cancel = 0;
          this.v.s1 = s1;
          this.v.s2 = s1.length >= 2 ? 'd' + s1.slice(2) : '';
          this.wait.modal = null;
        } else if (tgt && tgt.type === 'return') {
          this.v.cancel = 1;
          this.wait.modal = null;
        }
      }
    }

    // 16. Update Battle
    const bt = this.battle;
    if (bt.active) {
      if (bt.mapTween) {
        const [nx, ny, done] = stepTween(bt.mapTween);
        bt.mapX = nx; bt.mapY = ny;
        if (done) {
          bt.mapTween = null;
          if (bt.mapState === 2) bt.mapState = 1;
          else if (bt.mapState === 3) { bt.mapState = 0; bt.active = false; }
        }
      }
      if (bt.overlapActive) {
        bt.overlapPct += bt.overlapStep;
        if (bt.overlapPct >= 100) {
          bt.overlapPct = 100;
          bt.mapId = bt.overlapB;
          bt.overlapActive = false;
        }
      }
      if (bt.anime2Active) bt.anime2Tick++;
      if (bt.shindo) {
        bt.shindo.step++;
        const theta = (Math.PI * 0.5) * Math.min(1, bt.shindo.step / bt.shindo.frames);
        const sgn = bt.shindo.step & 1 ? 1 : -1;
        const mag = Math.cos(theta);
        bt.mapX = Math.trunc(19 + sgn * bt.shindo.ax * mag);
        bt.mapY = Math.trunc(89 + sgn * bt.shindo.ay * mag);
        if (bt.shindo.step >= bt.shindo.frames) {
          bt.mapX = 19; bt.mapY = 89; bt.shindo = null;
        }
      }
      for (const m of bt.meters) {
        if (m.tween) {
          const [nx, ny, done] = stepTween(m.tween);
          m.x = nx; m.y = ny;
          if (done) { m.tween = null; if (m.state === 2) m.state = 1; else if (m.state === 3) m.state = 0; }
        }
        if (m.idx < 3) {
          for (const k of ['sonsho', 'kougeki', 'bougyo']) {
            if (m[k + 'Tw']) {
              const [nv, , done] = stepTween(m[k + 'Tw']);
              m[k + 'Disp'] = nv;
              if (done) { m[k + 'Tw'] = null; if (k === 'sonsho') m.dmgBlink = 0; }
            }
          }
          if (m.dmgBlink > 0) m.dmgBlink = (m.dmgBlink % 4) + 1;
        } else {
          if (m.hpTw) {
            const [nv, , done] = stepTween(m.hpTw);
            m.hpDisp = nv;
            if (done) { m.hpTw = null; m.dmgBlink = 0; }
          }
          if (m.dmgBlink > 0) m.dmgBlink = m.dmgBlink === 1 ? 2 : 1;
        }
      }
      const am = bt.angelMarker;
      if (am.visible) {
        if (am.blinkTimer > 0) am.blinkTimer--;
        if (am.closeTimer > 0 && --am.closeTimer <= 0) am.visible = false;
        if (am.tagBlink > 0) am.tagBlink--;
        if (am.radarBlink > 0) am.radarBlink--;
        am.ringTick = (am.ringTick + 1) % 15;
        if (bt.angelId === 13) {
          am.tag13Tick++;
          if (am.tag13Tick > 28) am.tag13Tick = 11;
        }
        if (am.tween) {
          const [nx, ny, done] = stepTween(am.tween);
          am.x = nx; am.y = ny;
          if (done) am.tween = null;
        }
        if (bt.angelId === 6) {
          bt.angel6Phase = (bt.angel6Phase + 170) % 40847;
          const th = bt.angel6Phase * ((2 * Math.PI) / 40960) + 1.62315625;
          am.x = Math.trunc(380 + 290 * Math.sin(th));
          am.y = Math.trunc(196 + 160 * Math.cos(th));
          bt.evaMarkers[2].x = Math.trunc(am.x + 16 * Math.sin(th));
          bt.evaMarkers[2].y = Math.trunc(am.y + 16 * Math.cos(th));
        }
        if (bt.angelId === 7 && bt.angel7Mode > 0) {
          if (bt.angel7TweenA) {
            const [ax, ay, dA] = stepTween(bt.angel7TweenA);
            bt.angel7OffA = [ax, ay];
            if (dA) bt.angel7TweenA = null;
          }
          if (bt.angel7TweenB) {
            const [bx, by, dB] = stepTween(bt.angel7TweenB);
            bt.angel7OffB = [bx, by];
            if (dB) bt.angel7TweenB = null;
          }
        }
      }
      for (const em of bt.evaMarkers) {
        if (!em.visible) continue;
        if (em.blinkTimer > 0) em.blinkTimer--;
        if (em.closeTimer > 0 && --em.closeTimer <= 0) em.visible = false;
        if (em.tagBlink > 0) em.tagBlink--;
        if (em.tween) {
          const [nx, ny, done] = stepTween(em.tween);
          em.x = nx; em.y = ny;
          if (done) em.tween = null;
        }
      }
    }

    // 17. Update Particles
    if (this.particles.snow.active) {
      for (let i = 0; i < this.particles.snow.items.length; i++) {
        const s = this.particles.snow.items[i];
        s.t++;
        s.angle = (s.angle + s.angStep) % 40847;
        s.frame ^= 1;
        if (s.t >= s.dur) this.particles.snow.items[i] = this.makeSnowFlake(false);
      }
    }
    if (this.particles.fireball.active) {
      for (const fb of this.particles.fireball.items) {
        fb.phase = (fb.phase - Math.trunc(40960 / fb.period) + 40847) % 40847;
        fb.frame ^= 1;
      }
    }

    // 18. Update Staffroll
    if (this.staffroll.active) {
      if (this.staffroll.frame < this.staffroll.totalFrames) this.staffroll.frame++;
    }

    // 19. Update Top Hover Bar
    if (this.topBar.tween) {
      const [, ny, done] = stepTween(this.topBar.tween);
      this.topBar.y = ny;
      if (done) this.topBar.tween = null;
    }

    // 20. Decrement Wait Timer & Resume Script
    if (this.wait.frames > 0) {
      this.wait.frames--;
    }
    if (!this.isBlocked()) {
      this.runScriptBurst();
    }
  }

  // --- Pointer & Keyboard Input Handlers (Exact rei02.exe Behavior) ---
  onPointerMove(x, y) {
    // Top bar hover zone [0, 0, 800, 20)
    const inTop = y >= 0 && y < 20 && x >= 0 && x < 800;
    if (inTop !== this.topBar.hovered) {
      this.topBar.hovered = inTop;
      this.topBar.tween = makeTween(0, this.topBar.y, 0, inTop ? 0 : -20, 5, 'outSine');
    }

    const modal = this.wait.modal;
    if (modal === 'title' && this.title.selectEnabled && !this.title.blinkActive) {
      this.title.hover = TITLE_BUTTONS.findIndex((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
    } else if (modal === 'command' && this.command.selectEnabled && !this.command.blinkActive) {
      this.command.hover = COMMAND_BUTTONS.findIndex((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
    } else if (modal === 'select' && this.select.state === 1) {
      const sel = this.select;
      let hit = -1;
      for (let i = 0; i < sel.options.length; i++) {
        const bx = sel.x + 16;
        const by = sel.y + 22 + i * 29;
        if (x >= bx && x < bx + Math.max(sel.barW, 200) && y >= by && y < by + 29) {
          hit = i;
          break;
        }
      }
      if (!sel.keyMode || hit !== -1) {
        sel.keyMode = false;
        sel.selected = hit;
      }
    } else if (modal === 'schedule' && this.schedule.selectEnabled && !this.schedule.blinkActive) {
      this.schedule.hover = this.schedule.buttons.findIndex(
        (b) => x >= b.x && x < b.x + 188 && y >= b.y && y < b.y + 79
      );
    } else if (modal === 'shopbotton' && this.shopButton.selectEnabled && this.shopButton.blinkTimer === 0) {
      this.shopButton.hover = this.shopButton.buttons.findIndex((b, i) => {
        if (i === 8 && !this.shopButton.comicVisible) return false;
        return x >= b.cx && x < b.cx + b.w && y >= b.cy && y < b.cy + b.h;
      });
    } else if (modal === 'item' && this.item.selectEnabled && this.item.blinkTimer === 0) {
      const it = this.item;
      const rx = x - it.x;
      const ry = y - it.y;
      // Control buttons: 0=Exit (410,51,51x50), 1=Prev (25,459,44x28), 2=Next (413,459,44x28)
      it.hoverBtn = -1;
      if (rx >= 410 && rx < 461 && ry >= 51 && ry < 101) it.hoverBtn = 0;
      else if (rx >= 25 && rx < 69 && ry >= 459 && ry < 487) it.hoverBtn = 1;
      else if (rx >= 413 && rx < 457 && ry >= 459 && ry < 487) it.hoverBtn = 2;
      // 15 item slots (3 cols x 5 rows)
      it.hoverSlot = -1;
      const list = this.getActiveItemList();
      for (let k = 0; k < 15; k++) {
        const col = k % 3;
        const row = Math.floor(k / 3);
        const sx = 26 + col * 146;
        const sy = 189 + row * 53;
        if (rx >= sx && rx < sx + 136 && ry >= sy && ry < sy + 40) {
          const idx = it.page * 15 + k;
          if (idx < list.length) {
            it.hoverSlot = k;
            it.previewIdx = idx;
          }
          break;
        }
      }
    } else if (modal === 'saveload' && this.saveload.selectEnabled && this.saveload.blinkTimer === 0) {
      const sl = this.saveload;
      sl.hoverReturn = x >= 27 && x < 135 && y >= 502 && y < 570;
      sl.hoverSlot = -1;
      for (let i = 0; i < 18; i++) {
        const col = Math.floor(i / 9);
        const row = i % 9;
        const bx = 152 + col * 314 - 9;
        const by = 41 + row * 60 - 9;
        if (x >= bx && x < bx + 320 && y >= by && y < by + 60) {
          if (sl.mode === 1 || sl.slots[i]) sl.hoverSlot = i;
          break;
        }
      }
    } else if (modal === 'album' && this.album.selectEnabled && this.album.blinkTimer === 0) {
      const al = this.album;
      al.hoverBtn = -1;
      if (x >= 562 && x < 638 && y >= 413 && y < 458) al.hoverBtn = 0; // next page (up)
      else if (x >= 562 && x < 638 && y >= 460 && y < 505) al.hoverBtn = 1; // prev page (dn)
      else if (x >= 648 && x < 691 && y >= 413 && y < 506) al.hoverBtn = 2; // return
      al.hoverSlot = -1;
      for (let i = 0; i < 11; i++) {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const sx = 108 + col * 153;
        const sy = 155 + row * 129;
        if (x >= sx && x < sx + 124 && y >= sy && y < sy + 93) {
          al.hoverSlot = i;
          break;
        }
      }
    }
  }

  onLeftClick(x, y) {
    this.onPointerMove(x, y);

    // Top hover bar clicks [0,0,180,22) fullscreen, [740,0,800,22) quit
    if (this.topBar.y > -10 && y >= 0 && y < 22) {
      if (x >= 0 && x < 180) { this.host.onToggleFullscreen?.(); return; }
      if (x >= 740 && x < 800) { this.host.onTopBarExit?.(); return; }
    }

    // Status02 final click
    if (this.wait.modal === 'status02' && this.status02.waitingClick) {
      if (this.text.queue.length > 0) {
        this.flushTextTokens(-1);
        return;
      }
      this.text.waitCursor = false;
      this.wait.userWait = false;
      this.wait.textWait = false;
      this.advanceStatus02Step();
      return;
    }

    // Standard text.wait / userwait
    if (this.wait.textWait) {
      this.flushTextTokens(-1);
      this.wait.textWait = false;
      this.wait.userWait = true;
      this.text.waitCursor = true;
      return;
    }
    if (this.wait.userWait) {
      this.text.waitCursor = false;
      this.wait.userWait = false;
      this.runScriptBurst();
      return;
    }

    const modal = this.wait.modal;
    if (modal === 'title' && this.title.selectEnabled && !this.title.blinkActive) {
      if (this.title.hover >= 0) this.confirmTitle(this.title.hover);
    } else if (modal === 'command' && this.command.selectEnabled && !this.command.blinkActive) {
      if (this.command.hover >= 0) this.confirmCommand(this.command.hover);
    } else if (modal === 'select' && this.select.state === 1) {
      if (this.select.selected >= 0) this.confirmSelect(this.select.selected);
    } else if (modal === 'schedule' && this.schedule.selectEnabled && !this.schedule.blinkActive) {
      if (this.schedule.hover >= 0) this.confirmSchedule(this.schedule.hover);
    } else if (modal === 'shopbotton' && this.shopButton.selectEnabled && this.shopButton.blinkTimer === 0) {
      if (this.shopButton.hover >= 0) this.confirmShopButton(this.shopButton.hover);
    } else if (modal === 'item' && this.item.selectEnabled && this.item.blinkTimer === 0) {
      const it = this.item;
      const list = this.getActiveItemList();
      const maxPage = Math.max(0, Math.ceil(list.length / 15) - 1);
      if (it.hoverBtn === 0) {
        this.cancelItemBoard();
      } else if (it.hoverBtn === 1) {
        if (it.page > 0) it.page--;
      } else if (it.hoverBtn === 2) {
        if (it.page < maxPage) it.page++;
      } else if (it.hoverSlot >= 0) {
        const idx = it.page * 15 + it.hoverSlot;
        if (idx < list.length) this.confirmItemSlot(idx);
      }
    } else if (modal === 'saveload' && this.saveload.selectEnabled && this.saveload.blinkTimer === 0) {
      const sl = this.saveload;
      if (sl.hoverReturn) {
        this.v.cancel = 1;
        sl.selectEnabled = false;
        sl.blinkReturn = true;
        sl.blinkTimer = 6;
      } else if (sl.hoverSlot >= 0) {
        this.confirmSaveLoad(sl.hoverSlot);
      }
    } else if (modal === 'album' && this.album.selectEnabled && this.album.blinkTimer === 0) {
      const al = this.album;
      if (al.hoverBtn === 0) {
        if (al.page < 3) al.page++;
      } else if (al.hoverBtn === 1) {
        if (al.page > 1) al.page--;
      } else if (al.hoverBtn === 2) {
        al.selectEnabled = false;
        al.blinkTarget = { type: 'return', idx: 2 };
        al.blinkTimer = 12;
      } else if (al.hoverSlot >= 0) {
        const slot1 = (al.page - 1) * 11 + al.hoverSlot + 1;
        if (this.isAlbumUnlocked(slot1)) {
          al.selectEnabled = false;
          al.blinkTarget = { type: 'slot', idx: al.hoverSlot };
          al.blinkTimer = 12;
        }
      }
    }
  }

  onRightClick() {
    // 1. Flush text during typewriter
    if (this.wait.textWait) {
      this.flushTextTokens(-1);
      this.wait.textWait = false;
      this.wait.userWait = true;
      this.text.waitCursor = true;
      return;
    }
    // 2. Skip wait (unless waitEX noSkip!)
    if (this.wait.frames > 0 && !this.wait.noSkip) {
      this.wait.frames = 0;
      this.runScriptBurst();
      return;
    }
    // 3. Advance userwait
    if (this.wait.userWait) {
      if (this.wait.modal === 'status02') {
        this.text.waitCursor = false;
        this.wait.userWait = false;
        this.advanceStatus02Step();
      } else {
        this.text.waitCursor = false;
        this.wait.userWait = false;
        this.runScriptBurst();
      }
      return;
    }
    // 4. Right-click Cancel in modals (exact rei02.exe rules!)
    const modal = this.wait.modal;
    if (modal === 'schedule' && this.schedule.selectEnabled && !this.schedule.blinkActive) {
      const sc = this.schedule;
      const cnt = this.v['schedule.count'] | 0;
      if (cnt === 0) {
        sc.selectEnabled = false;
        this.wait.modal = null;
        this.runScriptBurst();
      } else {
        // Erase last day (and chain past forced slots)
        let c = cnt;
        while (c > 0) {
          c--;
          const wasForced = sc.slots[c].forced;
          sc.slots[c].act = -1;
          sc.slots[c].forced = false;
          sc.slots[c].flash = 6;
          if (!wasForced) break;
        }
        this.v['schedule.count'] = c;
        this.checkScheduleModeChange();
      }
    } else if (modal === 'shopbotton' && this.shopButton.selectEnabled) {
      this.v['shop.number'] = 0;
      this.shopButton.selectEnabled = false;
      this.shopButton.chosenIdx = 9;
      this.wait.modal = null;
      this.runScriptBurst();
    } else if (modal === 'item' && this.item.selectEnabled) {
      this.cancelItemBoard();
    } else if (modal === 'saveload' && this.saveload.selectEnabled) {
      this.v.cancel = 1;
      this.saveload.selectEnabled = false;
      this.wait.modal = null;
      this.runScriptBurst();
    } else if (modal === 'album' && this.album.selectEnabled) {
      this.v.cancel = 1;
      this.album.selectEnabled = false;
      this.wait.modal = null;
      this.runScriptBurst();
    }
  }

  onWheel(deltaY) {
    if (this.girl.state === 1 || this.girl.state === 4 || this.girl.state === 5) {
      const step = deltaY < 0 ? 64 : -64;
      const curTarget = this.girl.tweenY ? this.girl.tweenY.ey : this.girl.scrollY;
      this.girl.tweenY = makeTween(0, this.girl.scrollY, 0, clamp(curTarget + step, -240, 240), this.scaledFrames(8), 'outSine');
    }
  }

  onMiddleClick() {
    if (this.girl.state === 1 || this.girl.state === 4 || this.girl.state === 5) {
      this.girl.scrollX = 0;
      this.girl.scrollY = 0;
      this.girl.tweenX = null;
      this.girl.tweenY = null;
    }
  }

  onKeyDown(key) {
    const k = key.toLowerCase();
    // Esc checks on.skip FIRST (exact 0x4296e0!)
    if (k === 'escape') {
      if (this.script.skipActive) {
        const lbl = this.script.skipLabel;
        this.script.skipActive = false;
        this.script.skipLabel = '';
        this.wait.frames = 0;
        this.wait.userWait = false;
        this.wait.textWait = false;
        this.wait.modal = null;
        this.text.waitCursor = false;
        this.text.queue = [];
        this.branchLabel(lbl, false, true);
        this.runScriptBurst();
        return;
      }
      this.onRightClick();
      return;
    }

    if (k === 'enter' || k === ' ') {
      if (this.wait.modal === 'title' && this.title.selectEnabled && !this.title.blinkActive) {
        this.confirmTitle(this.title.hover >= 0 ? this.title.hover : 0);
        return;
      }
      if (this.wait.modal === 'command' && this.command.selectEnabled && !this.command.blinkActive) {
        this.confirmCommand(this.command.hover >= 0 ? this.command.hover : 0);
        return;
      }
      if (this.wait.modal === 'select' && this.select.state === 1) {
        if (this.select.selected >= 0) this.confirmSelect(this.select.selected);
        return;
      }
      if (this.wait.modal === 'status02' && this.status02.waitingClick) {
        if (this.text.queue.length > 0) this.flushTextTokens(-1);
        else { this.text.waitCursor = false; this.wait.userWait = false; this.advanceStatus02Step(); }
        return;
      }
      if (this.wait.textWait) {
        this.flushTextTokens(-1);
        this.wait.textWait = false;
        this.wait.userWait = true;
        this.text.waitCursor = true;
        return;
      }
      if (this.wait.userWait) { this.text.waitCursor = false; this.wait.userWait = false; this.runScriptBurst(); return; }
      return;
    }

    if (k === 'arrowleft' && this.wait.modal === 'title' && this.title.selectEnabled) {
      this.title.hover = this.title.hover <= 0 ? 0 : this.title.hover - 1;
    } else if (k === 'arrowright' && this.wait.modal === 'title' && this.title.selectEnabled) {
      this.title.hover = this.title.hover < 0 ? 0 : Math.min(3, this.title.hover + 1);
    } else if ((k === 'arrowup' || k === 'pageup') && this.wait.modal === 'command' && this.command.selectEnabled) {
      this.command.hover = this.command.hover <= 0 ? 0 : this.command.hover - 1;
    } else if ((k === 'arrowdown' || k === 'pagedown') && this.wait.modal === 'command' && this.command.selectEnabled) {
      this.command.hover = this.command.hover < 0 ? 0 : Math.min(6, this.command.hover + 1);
    } else if ((k === 'arrowup' || k === 'pageup') && this.wait.modal === 'select') {
      this.select.keyMode = true;
      this.select.selected = this.select.selected <= 0 ? 0 : this.select.selected - 1;
    } else if ((k === 'arrowdown' || k === 'pagedown') && this.wait.modal === 'select') {
      this.select.keyMode = true;
      this.select.selected = Math.min(this.select.options.length - 1, this.select.selected + 1);
    } else if (/^[1-9]$/.test(k) && this.wait.modal === 'select') {
      const idx = Number(k) - 1;
      if (idx < this.select.options.length) this.confirmSelect(idx);
    }
  }

  submitKeyin(text) {
    if (this.wait.modal !== 'keyin') return false;
    const s = String(text ?? '');
    if (s.includes(',')) return false; // rei02.exe rejects commas!
    this.v['keyin.word'] = s;
    this.keyin.inputActive = false;
    this.wait.modal = null;
    this.host.onKeyinClose?.();
    this.runScriptBurst();
    return true;
  }

  // --- Modal Confirmation Helpers ---
  confirmTitle(idx) {
    this.v['title.number'] = idx + 1;
    this.title.selectEnabled = false;
    this.title.chosenIdx = idx;
    this.title.blinkActive = true;
    this.title.blinkDone = false;
    this.title.blinkTimer = 20;
  }

  confirmCommand(idx) {
    this.v['command.number'] = idx + 1;
    this.command.selectEnabled = false;
    this.command.chosenIdx = idx;
    this.command.blinkActive = true;
    this.command.blinkDone = false;
    this.command.blinkTimer = 6;
  }

  confirmSelect(idx) {
    this.v['select.number'] = idx + 1;
    this.select.state = 3;
    this.select.timer = 2;
    this.wait.modal = null;
    this.runScriptBurst();
  }

  confirmSchedule(btnIdx) {
    const sc = this.schedule;
    const b = sc.buttons[btnIdx];
    if (!b) return;
    const cnt = this.v['schedule.count'] | 0;
    if (cnt >= 6) return;
    this.v['schedule.table'][cnt] = b.actId;
    sc.slots[cnt].act = b.actId - 1;
    sc.slots[cnt].forced = false;
    sc.slots[cnt].flash = 6;
    this.v['schedule.count'] = cnt + 1;
    sc.selectEnabled = false;
    sc.blinkActive = true;
    sc.blinkTimer = 6;
    sc.blinkBtnIdx = btnIdx;
    b.btnState = 2;
    this.checkScheduleModeChange();
  }

  confirmShopButton(idx) {
    const sb = this.shopButton;
    this.v['shop.number'] = idx + 1;
    sb.selectEnabled = false;
    sb.chosenIdx = idx;
    sb.buttons[idx].btnState = 2;
    sb.blinkTimer = 2;
  }

  confirmItemSlot(listIdx) {
    const list = this.getActiveItemList();
    const rec = list[listIdx];
    if (!rec) return;
    if (this.item.board === 7) this.item.currentList2Idx = listIdx;
    else this.item.currentList2Idx = this.item.list2.findIndex((x) => x[0] === rec[0]);
    this.populateItemVars(rec);
    this.item.selectEnabled = false;
    this.item.blinkTimer = 2;
  }

  cancelItemBoard() {
    this.populateItemVars(null);
    this.item.selectEnabled = false;
    this.wait.modal = null;
    this.runScriptBurst();
  }

  confirmSaveLoad(slotIdx) {
    const sl = this.saveload;
    const existing = sl.slots[slotIdx];
    if (sl.mode === 0 && !existing) return;
    sl.selectedSlot = slotIdx;
    this.v.cancel = 0;
    this.v.overwrite = existing ? 1 : 0;
    const m = existing ? existing.month : this.v.month | 0;
    const d = existing ? existing.day : this.v.day | 0;
    const w = existing ? existing.week : this.v.week | 0;
    this.v['saveload.date'] = formatGameDate(m, d, w);
    sl.selectEnabled = false;
    sl.blinkReturn = false;
    sl.blinkTimer = 6;
  }
}

if (typeof module !== 'undefined') {
  module.exports = {
    ReiEngine,
    BUILTIN_GLOBALS,
    TITLE_BUTTONS,
    COMMAND_BUTTONS,
    SHOP_BUTTONS,
    RADAR_OFFSETS,
    KANA_TABLE,
    calendarMeta,
    addDays,
    girlLookup,
  };
}
