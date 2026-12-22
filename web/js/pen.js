// Draws on the 800x600 stage: pictures, frames of a strip, stretched panels and text that fits its box.
// A picture that has not arrived yet is left out; asking for it fetches it.

import { font, wrap } from './i18n.js';

export const STAGE = { width: 800, height: 600 };
/** The PS2's 640x448 screen, stretched to 4:3 as a TV showed it. */
export const SX = 800 / 640;
export const SY = 600 / 448;

const SMALLEST = 0.55; // of the wanted letter size, for a translation much longer than the original
const REMEMBERED = 400;
const LATIN = /^[\u0021-\u052f\u2010-\u2027]+$/; // and Greek and Cyrillic: letters that form words

// Hold times in the PS2's animation steps double as loop markers.
const LOOP_START = 0xf100;
const LOOP_END = 0xf200;

/** With the system's "reduce motion" setting on: no shaking, no flashing, and looping frames hold still. */
export const reduceMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: false };

/** Which frame of an animation shows after `time` ticks. */
export function animationFrame(steps, time) {
  if (!steps?.length) return 0;
  const start = steps.findIndex(([ticks]) => ticks === LOOP_START) + 1; // 0 when there is no marker
  const loops = steps.some(([ticks]) => ticks === LOOP_END);
  const timed = steps.filter(([ticks]) => ticks !== LOOP_START && ticks !== LOOP_END);
  const intro = timed.slice(0, Math.max(0, start - 1)).reduce((sum, [ticks]) => sum + ticks, 0);
  const total = timed.reduce((sum, [ticks]) => sum + ticks, 0);
  if (loops && reduceMotion.matches) time = Math.min(time, intro);
  else if (loops && time >= total) time = intro + ((time - intro) % (total - intro));
  for (const [ticks, frame] of timed) {
    if (ticks === 0 || time < ticks) return frame;
    time -= ticks;
  }
  return timed.at(-1)[1];
}

export class Pen {
  #set = new Map(); // texts that are laid out already

  constructor(context, assets) {
    this.ctx = context;
    this.assets = assets;
  }

  /** A whole picture, or with `from` [x, y, w, h] a part of it, at its own size unless `w` and `h` say otherwise. */
  picture(name, x, y, { w, h, from, alpha = 1 } = {}) {
    const found = this.assets.get(name);
    if (!found || alpha <= 0) return;
    const { image } = found;
    const [sx, sy, sw, sh] = from ?? [0, 0, image.naturalWidth, image.naturalHeight];
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(image, sx, sy, sw, sh, x, y, w ?? sw, h ?? sh);
    this.ctx.globalAlpha = 1;
  }

  /** One frame of a PS2 strip with its origin at x, y; `clip` cuts its width, in PS2 units. */
  sprite(name, index, x, y, { clip = Infinity, kx = SX, ky = SY, alpha = 1 } = {}) {
    const found = this.assets.get(name);
    const [sx, width, height, dx, dy] = found?.frames?.[index] ?? [];
    const shown = Math.min(width, clip);
    if (!(shown > 0) || alpha <= 0) return;
    const [px, py] = found.scale ?? [1, 1]; // picture pixels for each PS2 unit
    this.ctx.globalAlpha *= alpha;
    this.ctx.drawImage(found.image, sx, 0, shown * px, height * py, x + dx * kx, y + dy * ky, shown * kx, height * ky);
    this.ctx.globalAlpha = 1;
  }

  /** The frame of a strip's animation at a time. */
  step(name, animation, time) { return animationFrame(this.assets.get(name)?.anim?.[animation], time); }

  /** A picture whose corners keep their size: `columns` and `rows` are [first, middle, last] of the source. */
  panel(name, x, y, w, h, columns, rows, alpha = 1) {
    const found = this.assets.get(name);
    if (!found) return;
    this.ctx.globalAlpha = alpha;
    const spans = ([first, middle, last], size) => [[0, first, 0, first], [first, middle, first, size - first - last], [first + middle, last, size - last, last]];
    for (const [sy, sh, dy, dh] of spans(rows, h)) {
      for (const [sx, sw, dx, dw] of spans(columns, w)) {
        if (dw > 0 && dh > 0) this.ctx.drawImage(found.image, sx, sy, sw, sh, x + dx, y + dy, dw, dh);
      }
    }
    this.ctx.globalAlpha = 1;
  }

  fill(colour, x, y, w, h, alpha = 1) {
    this.ctx.globalAlpha = alpha;
    this.ctx.fillStyle = colour;
    this.ctx.fillRect(x, y, w, h);
    this.ctx.globalAlpha = 1;
  }

  /** The lines of a text in the largest letters, up to `size`, that fit `w` in at most `rows` lines. */
  typeset(string, { w, size, rows = 1, weight = 400, language, tight = false }) {
    const family = font(language);
    const key = [string, w, size, rows, weight, tight, family].join('|');
    const known = this.#set.get(key);
    if (known) return known;
    const measure = (line) => this.ctx.measureText(line.trimEnd()).width;
    let scale = 1;
    let lines;
    while (true) {
      this.ctx.font = `${weight} ${size * scale}px ${family}`;
      lines = rows === 1 ? [string.replaceAll('\n', ' ')] : wrap(string, w, measure);
      const words = rows === 1 || string.split(/\s+/).every((word) => !LATIN.test(word) || measure(word) <= w); // no word is cut in two
      const fits = lines.length * (tight ? scale : 1) <= rows && words && (rows > 1 || measure(lines[0]) <= w);
      if (fits || scale <= SMALLEST) break;
      scale -= 0.05;
    }
    const set = { lines, scale, font: this.ctx.font };
    if (this.#set.size >= REMEMBERED) this.#set.clear();
    this.#set.set(key, set);
    return set;
  }

  /** A text in a box. `line` is the height of a row, `edge` the colour of an outline. */
  text(string, x, y, w, h, { size = 20, rows = 1, line = size * 1.25, align = 'center', valign = 'middle', colour = '#fff', edge, weight = 600, language, shown = Infinity, tight } = {}) {
    if (!string) return;
    const { ctx } = this;
    const set = this.typeset(string, { w, size, rows, weight, language, tight });
    const height = tight ? line * set.scale : line;
    const top = valign === 'top' ? y : y + (h - height * set.lines.length) / 2;
    ctx.font = set.font;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    const at = align === 'center' ? x + w / 2 : align === 'right' ? x + w : x;
    let rest = shown;
    set.lines.forEach((whole, i) => {
      if (rest <= 0) return;
      const part = whole.slice(0, rest);
      const middle = top + height * (i + 0.5);
      // A text too wide even in the smallest letters is pressed together.
      if (edge) {
        ctx.strokeStyle = edge;
        ctx.lineWidth = Math.max(2, size * 0.22);
        ctx.strokeText(part, at, middle, rows === 1 ? w : undefined);
      }
      ctx.fillStyle = colour;
      ctx.fillText(part, at, middle, rows === 1 ? w : undefined);
      rest -= whole.length;
    });
    ctx.textAlign = 'start';
  }
}
