// What the menus share: buttons and sliders as they are drawn, questions over a menu, dates and money.

import { STAGE } from './pen.js';
import { coarse } from './touch.js';

export const YELLOW = '#ffe600';
export const GREEN = '#3cff5a';
export const DIM = '#9aa4b5';
export const SELECT = [[143, 16, 81], [16, 16, 9]]; // the PC's choice window in nine parts
export const MARK = [[16, 16, 16], [8, 16, 8]];

export const EFFECT = { cancel: 'rse0', move: 'rse1', decide: 'rse2', refuse: 'rse6' };

export const range = (n) => Array.from({ length: n }, (_, i) => i);
export const inside = (value, low, high) => Math.min(high, Math.max(low, value));

export const panel = (pen, x, y, w, h) => pen.panel('pc_frmslct', x, y, w, h, ...SELECT);

/** A drawn button: a dark plate, lit when the pointer or the keyboard is on it. */
export function plate(pen, game, button, { size = 20, on = false } = {}) {
  const { x, y, w, h, label, disabled } = button;
  const lit = game.over === button.id && !disabled;
  pen.fill('#000814', x, y, w, h, 0.85);
  if (on) pen.fill('#1c4a86', x, y, w, h, 0.9);
  if (lit) pen.panel('ui_mark', x - 4, y - 4, w + 8, h + 8, ...MARK, 0.75);
  pen.ctx.strokeStyle = lit ? '#fff' : on ? YELLOW : '#5b6f93';
  pen.ctx.lineWidth = 2;
  pen.ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  pen.text(label, x + 6, y, w - 12, h, { size, colour: disabled ? DIM : lit || on ? '#fff' : YELLOW, edge: '#000' });
}

export const HANDLE = 24; // of a slider: as wide as in style.css
export const PERCENT = 74; // the place of the number beside it

/** A slider: a plate that is filled up to its handle, and its value beside it. */
export function slider(pen, game, { id, x, y, w, h, value, said }) {
  const at = x + (w - HANDLE) * value;
  plate(pen, game, { x, y, w, h });
  pen.fill('#1c4a86', x + 2, y + 2, at - x, h - 4, 0.9);
  plate(pen, game, { id, x: at, y, w: HANDLE, h }, { on: true });
  pen.text(said, x + w, y, PERCENT, h, { size: 20, align: 'right', colour: '#d5e2f7' });
}

/** A title in a small box. Rather than leave a letter or two alone in the last line, it goes on one line, a little smaller. */
export function caption(pen, text, x, y, w, h, { size, rows, ...how }) {
  const few = (pen.typeset(text, { w, size, rows, weight: 600 }).lines.at(-1) ?? '').trim().length <= 4;
  const single = few && size * pen.typeset(text, { w, size, weight: 600 }).scale >= 12;
  pen.text(text, x, y, w, h, { size, rows: single ? 1 : rows, ...how });
}

/** Fill a box with the middle of a picture. */
export function cover(pen, name, x, y, w, h, alpha = 1) {
  const image = pen.assets.get(name)?.image;
  if (!image) return;
  const k = Math.min(image.naturalWidth / w, image.naturalHeight / h);
  pen.picture(name, x, y, { w, h, from: [(image.naturalWidth - w * k) / 2, (image.naturalHeight - h * k) / 2, w * k, h * k], alpha });
}

/** A question or a message over any menu. While it is open, only its own buttons work. */
export function ask(screen, text, ...answers) { screen.dialog = { text, answers }; }

const DIALOG = coarse.matches ? { w: 520, h: 230, button: [190, 68] } : { w: 460, h: 190, button: [150, 44] };
export function dialogLayout(screen, { texts }) {
  const { answers } = screen.dialog;
  const [x, y] = [(STAGE.width - DIALOG.w) / 2, (STAGE.height - DIALOG.h) / 2];
  const [w, h] = DIALOG.button;
  const gap = 24;
  const left = x + (DIALOG.w - answers.length * w - (answers.length - 1) * gap) / 2;
  return {
    name: screen.dialog.text,
    buttons: answers.map(({ label, act, cancel, start }, i) => ({
      id: `dialog${i}`, label: texts.text(label), x: left + i * (w + gap), y: y + DIALOG.h - 18 - h, w, h, cancel, start,
      act: () => { screen.dialog = null; act?.(); },
    })),
  };
}
export function drawDialog(pen, screen, game) {
  if (!screen.dialog) return;
  pen.fill('#000', 0, 0, STAGE.width, STAGE.height, 0.45);
  const [x, y] = [(STAGE.width - DIALOG.w) / 2, (STAGE.height - DIALOG.h) / 2];
  panel(pen, x, y, DIALOG.w, DIALOG.h);
  pen.text(screen.dialog.text, x + 26, y + 26, DIALOG.w - 52, 92, { size: 20, rows: 3, line: 28 });
  for (const button of dialogLayout(screen, game).buttons) plate(pen, game, button);
}
export const OK = { label: 'ui:button.ok', cancel: true, start: true };
export const question = (act) => [{ label: 'ui:button.yes', act }, { label: 'ui:button.no', cancel: true, start: true }];

export const date = (texts, month, day) => texts.text('ui:date.day', { month: texts.text(`ui:month.${month}`), day });
export const money = (texts, amount) => texts.text('ui:price', { price: amount.toLocaleString('en') });
