// The menus. Each one says which pictures it needs, which buttons it has and how it looks. The page puts real
// buttons over the drawn ones, so mouse, touch, keyboard and screen readers all use the same list.
//
// A button is { id, label, x, y, w, h, act }, and may have: cancel (a way back; Escape does it too), escape (Escape
// does it too, but it is no way back), disabled, pressed (an option that is on), start (where the keyboard begins),
// quiet (its act makes its own sound), turn (1 for the next page and -1 for the one before: a swipe does it too), look
// (what lights up says more about it, so the first tap of a finger only shows that), unseen (it is not drawn).
// A field is a real control over the picture: { id, type, label, x, y, w, h, value, change }, and may have start.
// A slider (range) goes from 0 to 1 by its `step` and is drawn like a button; `said` is its value in words.

import { albumScreens } from './albumscreens.js';
import { chartScreens } from './chartscreen.js';
import { musicScreens } from './musicscreen.js';
import { reduceMotion, STAGE, SX, SY } from './pen.js';
import { ask, date, dialogLayout, DIM, drawDialog, GREEN, inside, MARK, money, OK, panel, PERCENT, plate, question, range, slider, YELLOW } from './parts.js';
import { quizScreens } from './quizscreens.js';
import { MONEY } from './state.js';
import { OPTIONS } from './store.js';
import { coarse } from './touch.js';

/** Any menu's buttons, or those of the question over it. */
export const layout = (screen, game) => (screen.dialog ? dialogLayout(screen, game) : SCREENS[screen.kind].layout(screen, game));

// --- Rooms ----------------------------------------------------------------------

/** What is in Rei's room: wall, floor and curtain lie under the things in front of them. Things sit where the PC
    version has them. `slot`: the place in her room, and the picture for each item that can be there. */
const REI_ROOM = [
  { picture: 'pc_mainbg', x: 0, y: 0 },
  { slot: 1, items: { 101: 'pc_rm1kp1', 102: 'pc_rm1kp2', 103: 'pc_rm1kp3' }, x: 0, y: 394 },
  { slot: 2, items: { 95: 'pc_rm1kt01', 96: 'pc_rm1kt02', 97: 'pc_rm1kt03' }, x: 143, y: 180 },
  { slot: 0, items: { 92: 'pc_rm1kb01', 93: 'pc_rm1kb02', 94: 'pc_rm1kb03' }, x: 0, y: 0 },
  { picture: 'pc_rm1kg5', x: 36, y: 263 },
  { slot: 6, any: 'pc_rm1hna2', x: 32, y: 297 },
  { picture: 'pc_rm1kg1', x: 80, y: 298 },
  { picture: 'pc_rm1kg2', x: 392, y: 307 },
  { picture: 'pc_rm1kg3', x: 491, y: 293 },
  { picture: 'pc_rm1kg4', x: 722, y: 288 },
  { slot: 7, items: { 0: 'pc_rm1bd00', 98: 'pc_rm1bd01', 99: 'pc_rm1bd02', 100: 'pc_rm1bd03' }, x: 88, y: 329 },
  { slot: 4, any: 'pc_rm1kma1', x: 499, y: 293 },
  { slot: 5, any: 'pc_rm1hna1', x: 41, y: 118 },
  { slot: 3, any: 'pc_rm1e1', x: 567, y: 195 },
];
/** Asuka's room and the frames of what she can put in it, on the PS2's screen. */
const ASUKA_ROOM = { picture: 'h002', things: 'a_rm_obj', places: [[3, 445, 134], [4, 407, 212], [5, 79, 75], [6, 81, 176]] };

/** The picture in each place of Rei's room, or nothing where she has none. */
const furniture = ({ room }) => REI_ROOM.map(({ picture, slot, items, any }) => picture ?? (items ? items[room[slot]] : room[slot] && any));

const roomPictures = (state) => (state.girl === 'rei' ? furniture(state).filter(Boolean) : [ASUKA_ROOM.picture, ASUKA_ROOM.things]);

/** Her room, { girl, room }. Where `next` has something else in it, that fades in as `mix` goes from 0 to 1, and the rest stays. */
export function drawRoom(pen, shown, alpha, next = shown, mix = 0) {
  if (shown.girl === 'rei') {
    // Drawn in one go, so that a half shown room does not show what is behind its furniture.
    const [before, after] = [furniture(shown), furniture(next)];
    REI_ROOM.forEach(({ x, y }, i) => {
      const [old, now] = [before[i], after[i]];
      if (old) pen.picture(old, x, y, { alpha: now ? 1 : 1 - mix });
      if (now && now !== old) pen.picture(now, x, y, { alpha: mix });
    });
    if (alpha < 1) pen.fill('#000', 0, 0, STAGE.width, STAGE.height, 1 - alpha);
    return;
  }
  pen.picture(ASUKA_ROOM.picture, 0, 0, { w: STAGE.width, h: STAGE.height, alpha });
  ASUKA_ROOM.places.forEach(([slot, x, y], frame) => {
    const [old, now] = [shown.room[slot], next.room[slot]];
    if (old || now) pen.sprite(ASUKA_ROOM.things, frame, x * SX, y * SY, { alpha: alpha * (old && now ? 1 : now ? mix : 1 - mix) });
  });
}

// --- The room's commands ----------------------------------------------------------

const BAR = { x: 619, y: 0 };
const COMMANDS = [
  { id: 'status', answer: 0, x: 653, y: 43, picture: 'pc_cmd1st1' },
  { id: 'talk', answer: 1, x: 718, y: 108, picture: 'pc_cmd1ta1' },
  { id: 'system', x: 653, y: 173, picture: 'pc_cmd1sy1' },
  { id: 'town', answer: 4, x: 718, y: 252, picture: 'pc_cmd1to1' },
  { id: 'goods', answer: 2, x: 653, y: 317, picture: 'pc_cmd1go1' },
  { id: 'costume', answer: 3, x: 718, y: 396, picture: 'pc_cmd1dr1' },
  { id: 'schedule', answer: 5, x: 639, y: 472, w: 79, h: 80, picture: 'ui_schedule_button' },
];
const SYSTEM = [['save', 8], ['load', 7], ['option', 9], ['title', 10], ['cancel', null]];
const SYSTEM_MENU = { x: 360, y: coarse.matches ? 95 : 125, w: 260, row: coarse.matches ? 72 : 50 };

const commands = {
  pictures: () => ['pc_cmd01', 'pc_frmslct', ...COMMANDS.map(({ picture }) => picture)],
  layout(screen, { engine, texts }) {
    if (screen.system) {
      return {
        name: texts.text('ui:menu.system'),
        buttons: SYSTEM.map(([id, answer], i) => ({
          id, label: texts.text(`ui:menu.${id}`), x: SYSTEM_MENU.x + 20, y: SYSTEM_MENU.y + 25 + i * SYSTEM_MENU.row, w: SYSTEM_MENU.w - 40, h: SYSTEM_MENU.row - 6, cancel: answer === null, start: i === 0,
          act() {
            screen.system = false;
            if (answer !== null) engine.answer(answer);
          },
        })),
      };
    }
    return {
      buttons: COMMANDS.map(({ id, answer, x, y, w = 65, h = 67 }) => ({
        id, label: texts.text(`ui:menu.${id}`), x, y, w, h, start: id === (screen.last ?? 'schedule'), escape: id === 'system',
        act() {
          screen.last = id;
          if (id === 'system') screen.system = true;
          else engine.answer(answer);
        },
      })),
    };
  },
  draw(pen, screen, game) {
    pen.picture('pc_cmd01', BAR.x, BAR.y);
    for (const { id, x, y, w = 65, h = 67, picture } of COMMANDS) {
      const lit = screen.active && !screen.system && game.over === id;
      pen.picture(picture, x, y, { alpha: lit ? 0.45 : 1 });
      const label = game.texts.text(`ui:menu.${id}`);
      if (id === 'schedule') pen.text(label, x + 6, y, w - 12, h, { size: lit ? 19 : 16, colour: lit ? '#fff' : '#c9b6ff', edge: '#000' });
      else if (lit) pen.text(label, x + 2, y, w - 4, h, { size: 18, edge: '#000' });
      else pen.text(label, x + 4, y + h - 22, w - 8, 18, { size: 13, colour: YELLOW, edge: '#000' });
    }
    if (screen.system) {
      const { x, y, w, row } = SYSTEM_MENU;
      panel(pen, x, y, w, 35 + row * SYSTEM.length);
      for (const button of commands.layout(screen, game).buttons) plate(pen, game, button);
    }
  },
};

// --- Pause ------------------------------------------------------------------------

const PAUSE = { x: 230, w: 340, head: 84, row: 72, foot: 24 };
const pauseHeight = (rows) => PAUSE.head + PAUSE.row * rows + PAUSE.foot;

/** Over the story, wherever Escape has nothing to go back from. A scene the album plays goes back to the album. */
const pause = {
  pictures: () => ['pc_frmslct', 'ui_mark'],
  layout(screen, { engine, texts }) {
    const leave = () => engine.answer('leave');
    const rows = [
      { id: 'resume', label: 'ui:pause.resume', cancel: true, start: true, act: () => engine.answer('resume') },
      { id: 'log', label: 'ui:pause.log', act: () => engine.answer('log') },
      { id: 'picture', label: 'ui:pause.picture', act: () => engine.answer('picture') },
      { id: 'option', label: 'ui:menu.option', act: () => engine.answer('options') },
      ...(screen.replaying ? [{ id: 'album', label: 'ui:pause.album', act: leave }] : [
        { id: 'load', label: 'ui:menu.load', act: () => engine.answer('load') },
        { id: 'title', label: 'ui:menu.title', act: () => ask(screen, texts.text('ui:pause.title.ask'), ...question(leave)) },
      ]),
    ];
    const top = (STAGE.height - pauseHeight(rows.length)) / 2 + PAUSE.head;
    return {
      name: texts.text('ui:pause.heading'),
      buttons: rows.map((row, i) => ({
        ...row, label: texts.text(row.label), x: PAUSE.x + 30, y: top + PAUSE.row * i, w: PAUSE.w - 60, h: PAUSE.row - 8,
      })),
    };
  },
  draw(pen, screen, game) {
    const { name: heading, buttons } = pause.layout(screen, game);
    const { x, w } = PAUSE;
    const h = pauseHeight(buttons.length);
    const y = (STAGE.height - h) / 2;
    pen.fill('#000', 0, 0, STAGE.width, STAGE.height, 0.45);
    panel(pen, x, y, w, h);
    pen.text(heading, x + 30, y + 24, w - 60, 48, { size: 28, weight: 700, edge: '#000' });
    for (const button of buttons) plate(pen, game, button);
    drawDialog(pen, screen, game);
  },
};

// --- The text log -------------------------------------------------------------------

const LOG = { x: 40, y: 24, w: 720, h: 552 };
const LOG_KEY = { w: 150, h: coarse.matches ? 66 : 52 };
const LOG_TEXT = { x: LOG.x + 34, y: LOG.y + 72, w: LOG.w - 68, h: LOG.h - 72 - LOG_KEY.h - 34 };
const LOG_STYLE = { size: 18, rows: 7, line: 25, weight: 500 };
const LOG_GAP = 13;

/** The lines in pages. They are filled from the newest line back, so the page that opens is a full one. */
function logPages(pen, lines) {
  const pages = [[]];
  let left = LOG_TEXT.h;
  for (const { text, language } of [...lines].reverse()) {
    const h = pen.typeset(text, { ...LOG_STYLE, w: LOG_TEXT.w, language }).lines.length * LOG_STYLE.line;
    if (h > left) {
      pages.unshift([]);
      left = LOG_TEXT.h;
    }
    pages[0].unshift({ text, language, h });
    left -= h + LOG_GAP;
  }
  return pages;
}

/** What was said so far, opened from the pause menu at its newest page. */
const log = {
  pictures: () => ['pc_frmslct', 'ui_mark'],
  layout(screen, { engine, texts }) {
    const { pages = [[]] } = screen; // the first drawing works them out
    const last = pages.length - 1;
    const page = screen.page ?? last;
    const key = { ...LOG_KEY, y: LOG.y + LOG.h - LOG_KEY.h - 22 };
    const turn = (by) => ({ ...key, turn: by, disabled: !pages[page + by], act: () => { screen.page = page + by; } });
    return {
      name: [texts.text('ui:pause.log'), ...pages[page].map(({ text }) => text)].join('\n'), // for screen readers
      page, last,
      buttons: [
        { id: 'previous', label: texts.text('ui:page.previous'), x: LOG_TEXT.x, start: true, ...turn(-1) },
        { id: 'next', label: texts.text('ui:page.next'), x: LOG_TEXT.x + 164, ...turn(1) },
        { ...key, id: 'back', label: texts.text('ui:page.back'), x: LOG_TEXT.x + LOG_TEXT.w - key.w, cancel: true, act: () => engine.answer(null) },
      ],
    };
  },
  draw(pen, screen, game) {
    screen.pages ??= logPages(pen, screen.lines);
    const { page, last, buttons } = log.layout(screen, game);
    const { x, y, w, h } = LOG;
    pen.fill('#000', 0, 0, STAGE.width, STAGE.height, 0.45);
    pen.fill('#000814', x + 4, y + 4, w - 8, h - 8);
    panel(pen, x, y, w, h);
    pen.text(game.texts.text('ui:pause.log'), LOG_TEXT.x, y + 20, LOG_TEXT.w, 40, { size: 26, weight: 700, edge: '#000' });
    let top = LOG_TEXT.y;
    for (const { text, language, h: height } of screen.pages[page]) {
      pen.text(text, LOG_TEXT.x, top, LOG_TEXT.w, height, { ...LOG_STYLE, language, align: 'left', valign: 'top', colour: '#e4ecf7' });
      top += height + LOG_GAP;
    }
    if (!screen.lines.length) pen.text(game.texts.text('ui:slot.empty'), LOG_TEXT.x, LOG_TEXT.y, LOG_TEXT.w, LOG_TEXT.h, { size: 18, colour: DIM });
    if (last > 0) pen.text(`${page + 1} / ${last + 1}`, LOG_TEXT.x + 328, buttons[0].y, 160, buttons[0].h, { size: 18, colour: '#d5e2f7' });
    for (const button of buttons) plate(pen, game, button);
  },
};

/** The picture of the scene alone. Stage leaves out what lies over it, and a press anywhere leads back. */
const picture = {
  pictures: () => [],
  layout: (screen, { engine, texts }) => ({
    buttons: [{ id: 'back', label: texts.text('ui:page.back'), x: 0, y: 0, w: STAGE.width, h: STAGE.height, cancel: true, unseen: true, act: () => engine.answer(null) }],
  }),
  draw() {},
};

// --- Abilities --------------------------------------------------------------------

const SHOWN = 13; // the abilities and her fatigue; the game keeps the others to itself
const ROW = 32;
const BAR_LENGTH = 180;
const TRIANGLE = [23, 22, 21]; // mind above, body on the right, intellect on the left

function abilities(pen, x, y, rows, texts) {
  pen.panel('ui_status', x - 8, y - 10, 360, 40 + rows.length * ROW, [8, 324, 28], [10, 32, 30]);
  rows.forEach(({ stat, value, most, before }, i) => {
    const top = y + i * ROW;
    pen.picture('pc_stgauge1', x, top);
    pen.text(texts.text(`stat:${stat}`), x + 5, top, 74, ROW - 1, { size: 17, colour: '#ffb84d' });
    const length = inside(value / most, 0, 1) * BAR_LENGTH;
    if (length >= 1) pen.picture(stat === 12 ? 'pc_stbar2' : 'pc_stbar1', x + 83, top + 1, { from: [0, 0, length, 29], w: length, h: 29 });
    if (before !== undefined) {
      const at = x + 83 + inside(before / most, 0, 1) * BAR_LENGTH;
      pen.fill('#fff', at - 1, top + 3, 2, 25);
    }
    pen.text(String(Math.round(value)), x + 276, top, 43, ROW, { size: 17, colour: GREEN, weight: 700 });
  });
}

const status = {
  pictures: () => ['ui_status', 'pc_stgauge1', 'pc_stbar1', 'pc_stbar2', 'tri', 'pc_frmslct'],
  draw(pen, { state }, { texts }) {
    abilities(pen, 262, 40, range(SHOWN).map((stat) => ({ stat, value: state.shown(stat), most: state.most(stat) })), texts);
    const [x, y] = [124, 390];
    const k = 0.95;
    pen.sprite('tri', 0, x, y, { kx: k, ky: k });
    const [cx, cy] = [x, y + 2];
    const at = (n, share) => {
      const angle = -Math.PI / 2 + (n * 2 * Math.PI) / 3;
      return [cx + Math.cos(angle) * 70 * share, cy + Math.sin(angle) * 70 * share];
    };
    pen.ctx.beginPath();
    TRIANGLE.forEach((stat, n) => pen.ctx.lineTo(...at(n, 0.04 + 0.96 * inside(state.shown(stat) / state.cap, 0, 1))));
    pen.ctx.closePath();
    pen.ctx.fillStyle = 'rgb(90 230 120 / 0.55)';
    pen.ctx.strokeStyle = '#b8ffc4';
    pen.ctx.lineWidth = 2;
    pen.ctx.fill();
    pen.ctx.stroke();
    // The painted words sit in three knobs; the same words in the player's language go over them.
    ['mind', 'body', 'wits'].forEach((name, n) => {
      const [kx, ky] = [[x - 1, y - 78], [x + 67, y + 36], [x - 66, y + 36]][n];
      pen.ctx.beginPath();
      pen.ctx.arc(kx, ky, 22, 0, 2 * Math.PI);
      pen.ctx.fillStyle = '#123a5c';
      pen.ctx.fill();
      pen.text(texts.text(`ui:status.${name}`), kx - 24, ky - 14, 48, 28, { size: 17, edge: '#0a1c30' });
    });
    panel(pen, 14, 505, 220, 52);
    pen.text(texts.text('ui:status.money'), 26, 512, 70, 38, { size: 17, colour: YELLOW });
    pen.text(money(texts, state.gold), 98, 512, 122, 38, { size: 19, align: 'right', colour: GREEN });
  },
  layout: () => ({ buttons: [] }),
};

const change = {
  pictures: () => ['ui_status', 'pc_stgauge1', 'pc_stbar1', 'pc_stbar2'],
  layout: () => ({ buttons: [] }),
  draw(pen, { bars, t }, { texts }) {
    abilities(pen, 230, 24, bars.map(({ stat, from, to, most }) => ({ stat, value: from + (to - from) * t, most, before: from })), texts);
  },
};

// --- Schedule -----------------------------------------------------------------------

const TRAY = { x: 140, y: 6 };
const ACTIVITY_ICONS = 'scd3';
// Where an activity's picture is in the PS2's sheet of icons: five in a row, 50 apart.
const ICON = [0, 6, 14, 9, 13, 21, 1, 22, 22, 10, 18, 20, 2, 19, 3, 4, 7, 16, 5, 17, 11, 8, 15, 12];

/** Icons are 46 wide on a grid in the sheet; the last row starts at its third place. */
function activityIcon(pen, activity, x, y, size) {
  const n = ICON[activity];
  const [column, row] = n < 20 ? [n % 5, Math.floor(n / 5)] : [n - 18, 4];
  pen.picture(ACTIVITY_ICONS, x, y, { from: [column * 50 + 1, row * 47 + 1, 48, 45], w: size, h: size });
}

const schedule = {
  pictures: () => ['ui_schedule', 'pc_scday01', 'pc_scday02', 'pc_scmon01', 'pc_scmon02', 'pc_scikoy1', ACTIVITY_ICONS, 'ui_card', 'pc_frmslct'],
  layout(screen, { engine, texts }) {
    const { days } = screen;
    screen.day ??= Math.max(0, days.findIndex(({ locked }) => !locked));
    const name = (activity) => texts.text(`ui:activity.${activity}`);
    const buttons = days.map(({ month, day, weekday, activity, locked }, i) => ({
      id: `day${i}`,
      label: `${texts.text(`ui:weekday.${weekday}`)} ${date(texts, month, day)}: ${name(activity)}${locked ? ` (${texts.text('ui:schedule.forced')})` : ''}`,
      x: TRAY.x + 22 + 70 * i, y: TRAY.y + 38, w: 62, h: 134, disabled: locked, pressed: screen.day === i,
      act: () => { screen.day = i; },
    }));
    const open = days[screen.day];
    if (open && !open.locked) {
      open.choices.forEach((activity, i) => buttons.push({
        id: `activity${activity}`, label: name(activity), x: 20 + 196 * (i % 3), y: 196 + 70 * Math.floor(i / 3), w: 180, h: 64,
        pressed: open.activity === activity, start: open.activity === activity,
        act() {
          open.activity = activity;
          const next = days.findIndex(({ locked }, n) => n > screen.day && !locked);
          if (next >= 0) screen.day = next;
          else screen.full = true;
        },
      }));
    }
    buttons.push(
      { id: 'ok', label: texts.text('ui:button.ok'), x: 640, y: 440, w: 140, h: 50, start: screen.full, act: () => engine.answer(true) },
      { id: 'exit', label: texts.text('ui:button.exit'), x: 640, y: 500, w: 140, h: 50, cancel: true, act: () => engine.answer(false) },
    );
    return { name: texts.text('ui:menu.schedule'), buttons };
  },
  draw(pen, screen, game, time) {
    const { texts } = game;
    const { buttons } = schedule.layout(screen, game);
    const slide = reduceMotion.matches ? 1 : inside(time / 12, 0, 1);
    const top = TRAY.y - (1 - slide) * 210;
    pen.picture('ui_schedule', TRAY.x, top);
    pen.text(texts.text('ui:menu.schedule'), TRAY.x + 150, top + 2, 150, 26, { size: 16, colour: '#ffb84d' });
    screen.days.forEach(({ month, day, weekday, holiday, kind, marked, activity, locked }, i) => {
      const [x, y] = [TRAY.x + 26 + 70 * i, top + 46];
      const red = holiday || weekday === 0;
      if (screen.day === i && screen.active) pen.fill('#ffe600', x - 4, y - 8, 60, 134, 0.28);
      pen.picture(red ? 'pc_scday02' : 'pc_scday01', x, y - 2, { from: [((day - 1) % 6) * 52, Math.floor((day - 1) / 6) * 29, 52, 29], w: 52, h: 29 });
      pen.picture(red ? 'pc_scmon02' : 'pc_scmon01', x, y - 2, { from: [((month - 1) % 6) * 52, Math.floor((month - 1) / 6) * 29, 18, 23], w: 18, h: 23 });
      if (marked) pen.picture('pc_scikoy1', x, y - 2, { from: [0, 58, 52, 29], w: 52, h: 29, alpha: 0.6 });
      pen.text(texts.text(`ui:weekday.${weekday}`), x, y + 34, 52, 24, { size: 17, colour: red ? '#a3122c' : kind === 'vacation' ? '#0b6b4f' : '#173a63', weight: 700 });
      activityIcon(pen, activity, x + 3, y + 68, 46);
      if (locked) pen.text(texts.text('ui:schedule.forced'), x - 4, y + 104, 60, 16, { size: 13, colour: '#ff9d9d', edge: '#000' });
    });
    if (!screen.active || slide < 1) return;
    for (const button of buttons) {
      const { id, x, y, w, h, label, pressed } = button;
      if (id === 'ok' || id === 'exit') {
        plate(pen, game, button);
      } else if (id.startsWith('activity')) {
        const lit = game.over === id;
        pen.picture('ui_card', x, y, { from: [0, 0, 178, 67], w: w - 2, h: h + 2 });
        activityIcon(pen, Number(id.slice(8)), x + 9, y + 9, 46);
        if (pressed || lit) pen.fill(lit ? '#ffe600' : '#38b6ff', x + 68, y + 15, 88, 36, 0.35);
        const rows = pen.typeset(label, { w: 84, size: 16, weight: 600 }).scale > 0.8 ? 1 : 2; // a word a little too long stays whole
        pen.text(label, x + 70, y + 14, 84, 38, { size: 16, rows, line: 18, colour: pressed || lit ? '#fff' : GREEN });
      } else if (game.over === id) {
        pen.ctx.strokeStyle = '#fff';
        pen.ctx.lineWidth = 2;
        pen.ctx.strokeRect(x, y, w, h);
      }
    }
  },
};

// --- The town and its shops ---------------------------------------------------------

// The PS2's map: buildings by their middle, signs in three rows. Numbers are the answers.
const PLACES = [
  { id: 'tsut', at: [-224, -96] }, { id: 'game', at: [80, -16] }, { id: 'movie', at: [-128, -176] }, { id: 'hand', at: [96, -192] },
  { id: 'dinr', at: [-32, -144] }, { id: 'anim', at: [80, -112] }, { id: 'matk', at: [-80, -80] }, { id: 'park', at: [-320, -224] },
  { id: 'event', at: [176, -192] }, { id: 'sphi', at: [-176, -16] }, { id: 'exit' },
];
const SIGNS = [[-222, 98], [-74, 98], [74, 98], [222, 98], [-222, 138], [-74, 138], [74, 138], [222, 138], [-74, 178], [74, 178], [222, 178]];
const SIGN_ORDER = [0, 1, 2, 3, 4, 5, 6, 7, 9, 8, 10]; // the fair is only there on its days, so it comes last
const LEAVE = 10;
const FAIR = 8;

const town = {
  pictures: () => ['map0', 'map1', 'map2'],
  layout({ event }, { engine, texts }) {
    const shown = SIGN_ORDER.filter((n) => n !== FAIR || event);
    return {
      name: texts.text('ui:menu.town'),
      buttons: shown.map((n) => {
        const [x, y] = SIGNS[SIGN_ORDER.indexOf(n)];
        return {
          id: `place${n}`, label: texts.text(n === LEAVE ? 'ui:button.exit' : `ui:shop.${PLACES[n].id}`),
          x: STAGE.width / 2 + (x - 71) * SX, y: STAGE.height / 2 + (y - 19) * SY, w: 142 * SX, h: 38 * SY,
          cancel: n === LEAVE, start: n === 0, act: () => engine.answer(n),
        };
      }),
    };
  },
  draw(pen, screen, game) {
    const [cx, cy] = [STAGE.width / 2, STAGE.height / 2];
    const over = (n) => screen.active && game.over === `place${n}`;
    pen.sprite('map0', 0, cx, cy);
    PLACES.forEach(({ at }, n) => {
      if (!at || (n === FAIR && !screen.event)) return;
      const [x, y] = [cx + at[0] * SX, cy + at[1] * SY];
      pen.sprite('map1', BUILDING[n], x, y);
      if (!over(n)) return;
      pen.ctx.globalCompositeOperation = 'lighter';
      pen.sprite('map1', BUILDING[n], x, y, { alpha: 0.45 });
      pen.ctx.globalCompositeOperation = 'source-over';
    });
    if (!screen.active) return;
    pen.fill('#000', 0, cy + 72 * SY, STAGE.width, 160 * SY, 0.35);
    for (const { id, x, y, w, h } of town.layout(screen, game).buttons) {
      const n = Number(id.slice(5));
      pen.sprite('map2', over(n) ? n + 11 : n, x + w / 2, y + h / 2);
    }
  },
};
// The frame of each place's building. Their pictures start at the corner given, not at the middle.
const BUILDING = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11];

const BOARD = { x: 60, y: 46 };
const PER_PAGE = 15;
const SHOP_OF_BOARD = { dress: 'goods' };

const items = {
  pictures: ({ shop }) => [`ui_board_${SHOP_OF_BOARD[shop] ?? shop}`, 'itm_icn', 'pc_it1ss1b', 'pc_it1pg1a', 'pc_it1pg2a'],
  layout(screen, { engine, texts }) {
    const pages = Math.max(1, Math.ceil(screen.items.length / PER_PAGE));
    const buttons = screen.items.slice(screen.page * PER_PAGE, (screen.page + 1) * PER_PAGE).map((item, i) => ({
      id: `item${item}`, label: texts.text(`item:${item}.name`).replaceAll('\n', ' '), item, start: i === 0,
      hint: `${texts.text(`item:${item}.text`)}${screen.own ? '' : ` ${money(texts, engine.state.price(item))}`}`,
      x: BOARD.x + 26 + 146 * (i % 3), y: BOARD.y + 188 + 53 * Math.floor(i / 3), w: 138, h: 43,
      act: () => engine.answer(item),
    }));
    const turn = (by) => () => { screen.page = (screen.page + by + pages) % pages; };
    if (pages > 1) {
      buttons.push(
        { id: 'previous', label: texts.text('ui:page.previous'), x: BOARD.x + 22, y: BOARD.y + 450, w: 52, h: 46, turn: -1, act: turn(-1) },
        { id: 'next', label: texts.text('ui:page.next'), x: BOARD.x + 408, y: BOARD.y + 450, w: 52, h: 46, turn: 1, act: turn(1) },
      );
    }
    buttons.push({ id: 'exit', label: texts.text('ui:button.exit'), x: BOARD.x + 406, y: BOARD.y + 46, w: 60, h: 60, cancel: true, start: !buttons.length, act: () => engine.answer(null) });
    return { name: texts.text(`ui:shop.${screen.shop}`), buttons };
  },
  draw(pen, screen, game) {
    const { texts, data: { items: goods } } = game;
    const { x: bx, y: by } = BOARD;
    const { buttons } = items.layout(screen, game);
    const picked = buttons.find(({ id }) => id === game.over)?.item ?? screen.chosen ?? null;
    if (screen.active && picked !== null) screen.shown = picked;
    const shown = screen.active ? screen.shown ?? buttons[0].item : screen.chosen;
    pen.picture(`ui_board_${SHOP_OF_BOARD[screen.shop] ?? screen.shop}`, bx, by);
    if (screen.own) pen.text(texts.text(`ui:shop.${screen.shop}`), bx + 170, by + 36, 140, 26, { size: 18, colour: '#ffb84d' });
    const icon = (item, x, y, k) => {
      const [name, frame] = goods[item].icon;
      if (frame !== undefined) pen.sprite(name, frame, x, y, { kx: k, ky: k });
      else pen.picture(name, x - 32 * k, y - 32 * k, { w: 64 * k, h: 64 * k }); // the DS's extra clothes
    };
    for (const { id, item, x, y, w, label } of buttons) {
      if (item !== undefined) {
        const lit = screen.active && game.over === id;
        if (lit || (item === screen.chosen && !screen.active)) pen.fill('#1e6bb8', x, y, w, 41, 0.75);
        icon(item, x + 22, y + 21, 0.5);
        const short = texts.text(`item:${item}.short`) || label;
        pen.text(short, x + 42, y + 2, w - 46, 38, { size: 15, rows: short.includes(' ') ? 2 : 1, line: 17, colour: lit ? '#fff' : '#e4ecf7' });
      } else if (screen.active && game.over === id) {
        if (id === 'exit') pen.picture('pc_it1ss1b', bx + 410, by + 50);
        else pen.fill('#ffe600', x + 6, y + 10, w - 12, 26, 0.45);
      }
    }
    if (shown !== undefined && shown !== null) {
      icon(shown, bx + 138, by + 118, 1.05);
      pen.text(texts.text(`item:${shown}.name`), bx + 192, by + 80, 190, 22, { size: 17, align: 'left', colour: '#ffe28a' });
      pen.text(texts.text(`item:${shown}.text`), bx + 192, by + 101, 190, 48, { size: 13, rows: 3, line: 16, align: 'left', weight: 400 });
      const effect = goods[shown].stats.filter(([stat]) => stat < SHOWN).map(([stat, amount]) => `${texts.text(`stat:${stat}`)}${amount > 0 ? '+' : '−'}${Math.abs(amount)}`).join(' ');
      pen.text(effect, bx + 98, by + 158, 180, 18, { size: 12, align: 'left', colour: GREEN, weight: 400 });
      if (!screen.own) pen.text(money(texts, screen.state.price(shown)), bx + 282, by + 156, 100, 20, { size: 16, align: 'right', colour: GREEN });
    }
    if (!screen.items.length) pen.text(texts.text('ui:slot.empty'), bx + 98, by + 80, 286, 96, { size: 18, colour: DIM });
    if (!screen.own) {
      pen.text(texts.text('ui:status.money'), bx + 142, by + 460, 70, 26, { size: 15, align: 'left', colour: YELLOW });
      pen.text(money(texts, screen.state.gold), bx + 212, by + 460, 128, 26, { size: 18, align: 'right', colour: GREEN });
    }
  },
};

// --- Choices ------------------------------------------------------------------------

const LINE = 38;
const ABOVE_THE_TEXT = 410; // where the text window begins
const choice = {
  pictures: () => ['pc_frmslct', 'ui_mark'],
  /** The window is as wide as its longest answer and stays on the stage. For a finger its lines are as high as there is room for. */
  box({ x, y, choices, columns = 1 }) {
    const wide = (label) => [...label].reduce((sum, letter) => sum + (letter.codePointAt(0) < 0x2000 ? 0.62 : 1), 0);
    const size = coarse.matches ? 24 : 20;
    const column = inside(Math.max(...choices.map(({ label }) => wide(label))) * size + 44, 150, columns > 1 ? 330 : 700);
    const rows = Math.ceil(choices.length / columns);
    const line = coarse.matches ? inside((ABOVE_THE_TEXT - 6 - 40) / rows, LINE, 68) : LINE;
    const [w, h] = [column * columns + 32, rows * line + 40];
    const left = inside(x * SX, 10, STAGE.width - w - 10);
    return { x: left, y: inside(y * SY, 6, Math.max(6, ABOVE_THE_TEXT - h)), w, h, column, rows, line, size };
  },
  layout(screen, { engine }) {
    const { x, y, column, rows, line } = choice.box(screen);
    return {
      buttons: screen.choices.map(({ label }, i) => ({
        id: `choice${i}`, label, x: x + 16 + column * Math.floor(i / rows), y: y + 22 + line * (i % rows), w: column, h: line,
        start: i === Math.max(0, screen.start), cancel: i === screen.cancel, act: () => engine.answer(i),
      })),
    };
  },
  draw(pen, screen, game) {
    const box = choice.box(screen);
    panel(pen, box.x, box.y, box.w, box.h);
    for (const { id, label, x, y, w, h } of choice.layout(screen, game).buttons) {
      const lit = game.over === id;
      if (lit) pen.panel('ui_mark', x - 2, y + 1, w + 4, h - 2, ...MARK);
      pen.text(label, x + 14, y, w - 28, h, { size: box.size, align: 'left', colour: lit ? '#fff' : YELLOW, edge: '#000' });
    }
  },
};

// --- Names and words ------------------------------------------------------------------

const ENTRY = { x: 200, y: 190, w: 400, h: 200 };
const name = {
  pictures: () => ['pc_frmslct'],
  layout(screen, { engine, texts }) {
    screen.typed ??= screen.value;
    const done = () => engine.answer(screen.typed.trim());
    return {
      name: texts.text(`ui:player.${screen.key}.ask`),
      fields: [{
        id: 'name', type: 'text', label: texts.text(`ui:player.${screen.key}.ask`), value: screen.typed, most: 10,
        x: ENTRY.x + 60, y: ENTRY.y + 74, w: ENTRY.w - 120, h: 44, change: (value) => { screen.typed = value; }, enter: done,
      }],
      buttons: [{ id: 'ok', label: texts.text('ui:keys.done'), x: ENTRY.x + 125, y: ENTRY.y + 134, w: 150, h: 44, act: done }],
    };
  },
  draw(pen, screen, game) {
    const { x, y, w, h } = ENTRY;
    panel(pen, x, y, w, h);
    const { name: heading, buttons } = name.layout(screen, game);
    pen.text(heading, x + 24, y + 26, w - 48, 40, { size: 20, colour: YELLOW });
    for (const button of buttons) plate(pen, game, button);
  },
};

const WORD_BOX = { x: 175, y: 170, w: 450, h: 132 };
const word = {
  pictures: () => ['pc_frmkey1', 'pc_frmslct'],
  layout(screen, { engine, texts }) {
    screen.typed ??= '';
    const { x, y, w, h } = WORD_BOX;
    const done = () => { if (screen.typed.trim()) engine.answer(screen.typed.trim()); };
    const buttons = [
      { id: 'ok', label: texts.text('ui:keys.done'), x: x + 10, y: y + h + 14, w: 130, h: 46, disabled: !screen.typed.trim(), act: done },
      { id: 'leave', label: texts.text('ui:keys.leave'), x: x + w - 140, y: y + h + 14, w: 130, h: 46, cancel: true, act: () => engine.answer(null) },
    ];
    if (screen.suggested !== null) {
      buttons.push({
        id: 'suggest', label: texts.text('ui:keys.suggest'), x: x + 150, y: y + h + 14, w: w - 300, h: 46, act: () => engine.answer(screen.suggested),
      });
    }
    return {
      name: texts.text('ui:keys.word'),
      fields: [{
        id: 'word', type: 'text', label: texts.text('ui:keys.word'), value: screen.typed, most: 24, light: true,
        x: x + 28, y: y + 58, w: w - 56, h: 48, change: (value) => { screen.typed = value; }, enter: done,
      }],
      buttons,
    };
  },
  draw(pen, screen, game) {
    const { x, y, w, h } = WORD_BOX;
    pen.picture('pc_frmkey1', x, y, { w, h });
    pen.fill('#fff', x + 19, y + 12, w - 55, 40);
    pen.text(game.texts.text('ui:keys.word'), x + 28, y + 14, w - 70, 36, { size: 18, align: 'left', colour: '#2b4c8a' });
    for (const button of word.layout(screen, game).buttons) plate(pen, game, button, { size: 17 });
  },
};

// --- Title ------------------------------------------------------------------------------

const TITLE = ['new', 'load', 'album', 'quiz', 'option'];
const NEW = { rei: 0, asuka: 4 };
const ATTRACT = 7;
const FRAMES = 60;

const title = {
  pictures: () => ['pc_tit01', 'ui_logo', 'sl_bg0', 'sl_bg1', 'pc_frmslct', 'ui_mark'],
  layout(screen, { engine, texts, languages, language, setLanguage }) {
    if (screen.girls) {
      return {
        name: texts.text('ui:title.new'),
        buttons: [
          ...['rei', 'asuka'].map((girl, i) => ({
            id: girl, label: texts.text(`ui:title.${girl}`), x: 400 * i, y: 60, w: 400, h: 450, start: i === 0, act: () => engine.answer(NEW[girl]),
          })),
          { id: 'back', label: texts.text('ui:title.back'), x: 325, y: 536, w: 150, h: 46, cancel: true, act: () => { screen.girls = false; } },
        ],
      };
    }
    const act = {
      new: () => { screen.girls = true; },
      load: () => engine.answer('load'),
      album: () => engine.answer('album'),
      quiz: () => engine.answer('quiz'),
      option: () => engine.answer('options'),
    };
    return {
      name: texts.text('ui:page.title'),
      buttons: TITLE.map((id, i) => ({
        id, label: texts.text(`ui:title.${id}`), x: 470, y: 292 + 50 * i, w: 260, h: 44, start: i === 0, act: act[id],
      })),
      fields: languages.length > 1 ? [{
        id: 'language', type: 'select', label: texts.text('ui:option.language'), value: language(), x: 470, y: 546, w: 260, h: 40,
        choices: languages.map(({ id, label }) => ({ value: id, label, lang: id })), change: setLanguage,
      }] : [],
    };
  },
  /** With nobody there, the opening plays again. */
  update(screen, { engine, idle }) {
    const alone = Math.min(idle(), engine.frame - screen.asked);
    if (!screen.girls && alone > screen.seconds * FRAMES) engine.answer(ATTRACT);
  },
  draw(pen, screen, game) {
    const { texts, store } = game;
    const { buttons } = title.layout(screen, game);
    if (screen.girls) {
      pen.fill('#000', 0, 0, STAGE.width, STAGE.height);
      ['rei', 'asuka'].forEach((girl, i) => {
        const lit = game.over === girl || !['rei', 'asuka'].includes(game.over);
        pen.ctx.save();
        pen.ctx.beginPath();
        pen.ctx.rect(400 * i, 0, 400, 600);
        pen.ctx.clip();
        pen.sprite(`sl_bg${i}`, 0, 400, 300);
        if (!lit) pen.fill('#000', 400 * i, 0, 400, 600, 0.6);
        pen.ctx.restore();
        pen.text(texts.text(`ui:title.${girl}`), 400 * i + 30, 430, 340, 60, { size: 40, colour: game.over === girl ? '#fff' : i ? '#ff6a5c' : '#7fb0ff', edge: '#000', weight: 700 });
      });
      plate(pen, game, buttons.at(-1));
      return;
    }
    pen.picture('pc_tit01', 0, 0);
    pen.picture('ui_logo', 430, 36, { w: 340, h: 200 });
    for (const button of buttons) plate(pen, game, button);
    if (store.blocked) pen.text(texts.text('ui:save.blocked'), 24, 520, 420, 64, { size: 16, rows: 3, line: 20, align: 'left', colour: '#ffd3d3', edge: '#000' });
  },
};

// --- Saved games ----------------------------------------------------------------------------

const slotPlace = (slot) => ({ x: 34 + 368 * Math.floor(slot / 9), y: 76 + 50 * (slot % 9), w: 364, h: 46 });

/** `use`: load, save, or prize, which adds the quiz's prize to a saved game. */
const files = (use) => ({
  pictures: () => ['ui_files', 'pc_frmslct', 'ui_mark'],
  layout(screen, { engine, store, texts }) {
    const saving = use === 'save';
    screen.saves ??= store.saves();
    const write = (slot) => () => {
      const done = store.save(slot, screen.state);
      screen.saves = null;
      ask(screen, texts.text(done ? 'ui:save.done' : 'ui:save.failed'), { ...OK, act: () => { if (done) engine.answer(true); } });
    };
    const add = (slot) => () => {
      const done = store.reward(slot, screen.prize, MONEY.most);
      ask(screen, texts.text(done ? 'ui:save.done' : 'ui:save.failed'), { ...OK, act: () => { if (done) engine.answer(true); } });
      screen.saves = null;
    };
    const act = (save, slot) => () => {
      if (use === 'prize') ask(screen, texts.text('ui:quiz.prize.add'), ...question(add(slot)));
      else if (saving) ask(screen, texts.text(save ? 'ui:save.overwrite' : 'ui:save.ask'), ...question(write(slot)));
      else ask(screen, texts.text('ui:load.ask'), ...question(() => engine.answer(save)));
    };
    const newest = screen.saves.reduce((best, save, slot) => (save && (best < 0 || save.at > screen.saves[best].at) ? slot : best), -1);
    return {
      name: texts.text(use === 'load' ? 'ui:menu.load' : 'ui:menu.save'),
      buttons: [
        ...screen.saves.map((save, slot) => ({
          id: `slot${slot}`, slot, save, ...slotPlace(slot), disabled: !saving && !save, start: slot === Math.max(0, newest), act: act(save, slot),
          label: save ? `${slot + 1}: ${texts.text(`ui:slot.${save.girl}`)} ${date(texts, save.month, save.day)}` : `${slot + 1}: ${texts.text('ui:slot.empty')}`,
        })),
        { id: 'exit', label: texts.text('ui:button.exit'), x: 325, y: 532, w: 150, h: 42, cancel: true, start: !saving && newest < 0, act: () => {
          if (use === 'prize') ask(screen, texts.text('ui:quiz.prize.lose'), ...question(() => engine.answer(false)));
          else engine.answer(saving ? false : null);
        } },
      ],
    };
  },
  draw(pen, screen, game) {
    const { texts } = game;
    pen.fill('#000', 0, 0, STAGE.width, STAGE.height);
    pen.picture('ui_files', 0, 0);
    const { name: heading, buttons } = files(use).layout(screen, game);
    pen.text(heading, 40, 24, 300, 44, { size: 30, align: 'left', weight: 700 });
    if (use === 'load' && screen.saves.every((save) => !save)) pen.text(texts.text('ui:load.none'), 360, 24, 390, 44, { size: 18, align: 'right', colour: YELLOW });
    for (const button of buttons) {
      if (button.slot === undefined) {
        plate(pen, game, button);
        continue;
      }
      const { id, slot, save, x, y, w, h, disabled } = button;
      const lit = game.over === id && !disabled && !screen.dialog;
      pen.fill(save ? '#0b1c46' : '#0a0f1c', x, y, w, h);
      pen.ctx.strokeStyle = lit ? '#ff3b2f' : '#4b5d80';
      pen.ctx.lineWidth = lit ? 3 : 1;
      pen.ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
      pen.text(String(slot + 1), x + 6, y, 34, h, { size: 22, colour: '#ffb84d', weight: 700 });
      if (!save) {
        pen.text(texts.text('ui:slot.empty'), x + 48, y, w - 60, h, { size: 16, align: 'left', colour: DIM });
        continue;
      }
      pen.text(texts.text(`ui:slot.${save.girl}`), x + 46, y + 4, 90, 22, { size: 18, align: 'left', colour: save.girl === 'rei' ? '#9cc4ff' : '#ff9c8f' });
      pen.text(date(texts, save.month, save.day), x + 138, y + 4, 110, 22, { size: 18, align: 'left' });
      pen.text(money(texts, save.gold), x + 250, y + 4, w - 260, 22, { size: 16, align: 'right', colour: GREEN });
      pen.text(moment(texts, save.at), x + 46, y + 26, w - 60, 16, { size: 12, align: 'left', colour: '#b3c3d6', weight: 400 });
    }
    drawDialog(pen, screen, game);
  },
});

function moment(texts, at) {
  const time = new Date(at);
  return texts.text('ui:date.time', {
    year: time.getFullYear(), month: texts.text(`ui:month.${time.getMonth() + 1}`), day: time.getDate(),
    hour: String(time.getHours()).padStart(2, '0'), minute: String(time.getMinutes()).padStart(2, '0'),
  });
}

// --- Options --------------------------------------------------------------------------------------

/** The settings by subject. `fullscreen` is left out where the browser has none. */
const GROUPS = {
  sound: ['volume', 'bgm', 'se', 'voice', 'playerVoice', 'output'],
  language: ['language', 'fullscreen'],
  version: ['script', 'voices', 'opening', 'theme', 'cap'],
  battle: ['battle', 'movies'],
  saves: ['export', 'import'],
};
const ALBUM = ['ui:gallery.album', 'ui:gallery.videos', 'ui:gallery.flowchart', 'ui:gallery.music'];
const LABELS = {
  volume: 'ui:page.volume', fullscreen: 'ui:page.fullscreen', playerVoice: 'ui:option.player_voice', voices: 'ui:option.endings',
  battle: 'ui:option.battle_view', movies: 'ui:option.battle_movies', export: 'ui:save.export', import: 'ui:save.import',
};
const labelOf = (row) => LABELS[row] ?? `ui:option.${row}`;
const VALUES = { cap: (value) => `ui:option.cap.${value}`, theme: (value) => `ui:option.theme.${value}` };
const valueOf = (option, value) => VALUES[option]?.(value) ?? (typeof value === 'boolean' ? (value ? 'ui:option.on' : 'ui:option.not') : `ui:option.${value}`);
const ORDER = { bgm: ['off', 'low', 'middle', 'high'], se: ['off', 'low', 'middle', 'high'], voice: ['off', 'low', 'middle', 'high'] };

const LEFT = 40; // where labels and whole rows begin
const VALUE = 320; // where the values begin
const RIGHT = 760;
const GAP = 6;
const rowPlace = (row) => ({ y: 76 + 74 * row, h: 68 });
const wholeRow = (row) => ({ x: LEFT, w: RIGHT - LEFT, ...rowPlace(row) });

const options = {
  pictures: () => ['ui_files', 'pc_frmslct', 'ui_mark'],
  /** First the subjects, then the settings of `screen.group`. `rows` are the settings that need a label drawn beside them. */
  layout(screen, game) {
    const { engine, store, texts, languages, language, setLanguage, setOption, fullscreen, exportSaves, importSaves } = game;
    const rowsOf = (group) => GROUPS[group].filter((row) => row !== 'fullscreen' || fullscreen);
    const label = (row) => texts.text(labelOf(row));
    const leave = { x: RIGHT - 150, y: 526, w: 150, h: 48, cancel: true };
    if (!screen.group) {
      return {
        name: texts.text('ui:option.heading'),
        buttons: [
          ...Object.keys(GROUPS).map((group, row) => {
            const contents = rowsOf(group).map(label);
            return {
              id: `group.${group}`, label: texts.text(`ui:option.group.${group}`), hint: contents.join(', '), contents: contents.join(' / '),
              ...wholeRow(row), start: group === (screen.last ?? 'sound'), act: () => { screen.group = screen.last = group; },
            };
          }),
          // The pause menu lies over a scene, and the album would play another one inside it.
          ...(engine.paused ? [] : [{
            id: 'album', label: texts.text('ui:option.group.album'), hint: ALBUM.map((id) => texts.text(id)).join(', '), contents: ALBUM.map((id) => texts.text(id)).join(' / '),
            ...wholeRow(Object.keys(GROUPS).length), start: screen.last === 'album', act: () => { screen.last = 'album'; engine.answer('album'); },
          }]),
          { id: 'exit', label: texts.text('ui:button.exit'), ...leave, act: () => engine.answer(true) },
        ],
      };
    }
    const said = (id) => () => ask(screen, texts.text(id), OK);
    const act = {
      export: exportSaves,
      import: () => ask(screen, texts.text('ui:save.import.ask'), ...question(() => importSaves((good) => said(good ? 'ui:save.import.done' : 'ui:load.wrong')()))),
    };
    const fields = [];
    const buttons = [];
    const rows = rowsOf(screen.group);
    rows.forEach((option, row) => {
      const place = { x: VALUE, w: RIGHT - VALUE, ...rowPlace(row) };
      if (act[option]) buttons.push({ id: option, label: label(option), ...wholeRow(row), start: row === 0, act: act[option] });
      else if (option === 'language') {
        fields.push({
          id: option, type: 'select', label: label(option), value: language(), ...place, start: row === 0,
          choices: languages.map(({ id, label: name }) => ({ value: id, label: name, lang: id })), change: setLanguage,
        });
      } else if (option === 'volume') {
        const { volume } = store.options;
        fields.push({
          id: option, type: 'range', label: label(option), value: volume, step: 0.05, ...place, w: place.w - PERCENT, start: row === 0,
          said: volume.toLocaleString(language(), { style: 'percent' }), change: (value) => setOption(option, Number(value)),
        });
      } else {
        const full = option === 'fullscreen';
        const values = full ? [true, false] : ORDER[option] ?? OPTIONS[option];
        const w = (place.w + GAP) / values.length;
        values.forEach((value, i) => {
          const name = texts.text(valueOf(option, value));
          buttons.push({
            id: `${option}.${value}`, label: `${label(option)}: ${name}`, value: name, ...place, x: VALUE + w * i, w: w - GAP,
            pressed: (full ? fullscreen.on : store.options[option]) === value, start: row === 0 && i === 0,
            act: () => (full ? fullscreen.set(value) : setOption(option, value)),
          });
        });
      }
    });
    buttons.push({ id: 'back', label: texts.text('ui:title.back'), ...leave, act: () => { screen.group = null; } });
    return { name: texts.text(`ui:option.group.${screen.group}`), rows: rows.map((option) => (act[option] ? '' : label(option))), fields, buttons };
  },
  draw(pen, screen, game) {
    pen.fill('#000', 0, 0, STAGE.width, STAGE.height);
    pen.picture('ui_files', 0, 0);
    const { name: heading, rows = [], fields = [], buttons } = options.layout(screen, game);
    pen.text(heading, LEFT, 24, RIGHT - LEFT, 44, { size: 30, align: 'left', weight: 700 });
    rows.forEach((label, row) => {
      const { y, h } = rowPlace(row);
      pen.text(label, LEFT, y, VALUE - LEFT - 16, h, { size: 20, rows: 2, line: 24, align: 'left', colour: '#d5e2f7' });
    });
    for (const button of buttons) {
      const { x, y, w, h, label, value, contents, pressed } = button;
      plate(pen, game, { ...button, label: contents ? '' : value ?? label }, { size: 17, on: pressed });
      if (!contents) continue;
      pen.text(label, x + 20, y, VALUE - x - 36, h, { size: 20, align: 'left', colour: game.over === button.id ? '#fff' : YELLOW, edge: '#000' });
      pen.text(contents, VALUE, y, x + w - VALUE - 16, h, { size: 15, rows: 2, line: 20, align: 'left', colour: game.over === button.id ? '#fff' : '#d5e2f7', edge: '#000' });
    }
    for (const field of fields) if (field.type === 'range') slider(pen, game, field);
    drawDialog(pen, screen, game);
  },
};

export const SCREENS = {
  commands, pause, log, picture, status, change, schedule, town, items, choice, name, word, title, options, load: files('load'), save: files('save'), prize: files('prize'),
  ...albumScreens, ...chartScreens, ...musicScreens, ...quizScreens,
};

export const pictures = (screen, engine) => (screen.kind === 'room' ? roomPictures(screen.state) : SCREENS[screen.kind].pictures(screen, engine));
