// Draws the game: the room, the scenes, the battles and the open menus, on an 800x600 stage.
// Scenes come with positions from the PS2's 640x448 screen; windows and frames are the PC version's.

import { Canvas } from './canvas.js';
import { animationFrame, Pen, reduceMotion, STAGE, SX, SY } from './pen.js';
import { CUT_IN } from './engine.js';
import { drawRoom, SCREENS } from './screens.js';

/** The frames every scene needs. */
export const BASE = ['ui_window', 'ui_window_battle', 'pc_frmmes1v', 'pc_frmmes1w', 'pc_frmmes2v', 'pc_frmmes2w', 'ui_face', 'ui_face_battle',
  'rse0', 'rse1', 'rse2', 'rse6', 'pc_frmeve1', 'pc_frmeve2', 'pc_frmslct', 'ui_mark', 'pc_clnd01', 'pc_clnd1sj1', 'pc_clnd1sj2'];

// The two text windows. Lines are as long as on the PS2: 22 wide letters.
const WINDOW = [
  { picture: 'ui_window', x: 170, y: 411, text: [20, 18, 560, 146], size: 25, line: 34, rows: 4, colour: '#6b4300', weight: 500, next: [286, 165, 'pc_frmmes1'] },
  { picture: 'ui_window_battle', x: 37, y: 360, text: [34, 14, 446, 101], size: 20, line: 27, rows: 3, colour: '#ffc800', weight: 500, next: [5, 98, 'pc_frmmes2'] },
];
const NEXT_BLINK = 12; // frames
const BATTLE_FACE = 1; // speaking from an Eva

// Event pictures: size on the stage, and the frame around it with the place of the picture in it.
const EVENT = [
  { w: 282, h: 218, frame: 'pc_frmeve1', inner: [6, 11, 270, 200] },
  { w: 412, h: 315, frame: 'pc_frmeve2', inner: [6, 7, 400, 300] },
];
const STATUS_SLOTS = [[-168, -180], [144, -180], [-168, 180], [144, 180]];
const ANGEL_SLOT = 3;
const CUT_IN_SLOT = 11;
const MAP_SLOT = 13;
// The map on the DS's page, 192 pixels wide, and in its films. Drawn four times as large it is as big as the PS2's.
const MAP = { page: [0, 60, 192, 107], film: [0, 20, 192, 107], scale: 4 };
const CALENDAR = { month: [24, 32, 15, 23], day: [71, 82, 29, 44], weekday: [22, 143, 40, 41] };
const LED = '#e8b400';

/** Menus that are part of the stage: a scene goes on over them. */
const UNDER = new Set(['commands', 'status', 'schedule', 'town', 'items']);

/** Two of the same kind of picture follow each other without a gap. */
function changing({ name, next }, frame, draw) {
  const t = next ? Math.min(1, (frame - next.from) / 20) : 0;
  if (t < 1) draw(name, 1);
  if (t > 0) draw(next.name, t);
}

export class Stage {
  constructor(canvas, assets, game) {
    this.canvas = canvas;
    this.game = game;
    this.ctx = new Canvas(canvas.getContext('2d', { alpha: false }));
    this.pen = new Pen(this.ctx, assets);
    canvas.addEventListener('contextrestored', () => this.ctx.forget()); // the browser had taken its memory away
  }

  /** Match the canvas to its size on screen, so text stays sharp when enlarged. */
  resize() {
    const scale = Math.min(2.5, Math.max(1, (this.canvas.clientWidth * devicePixelRatio) / STAGE.width));
    this.canvas.width = Math.round(STAGE.width * scale);
    this.canvas.height = Math.round(STAGE.height * scale);
    this.scale = scale;
    this.ctx.forget();
  }

  draw({ view, frame }) {
    const { ctx, pen, scale } = this;
    ctx.begin();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingQuality = 'medium'; // 'high' looks the same here, but on a large window Chrome falls to 10 frames a second with it
    ctx.globalAlpha = 1;
    ctx.lineJoin = 'round'; // a frame may not depend on the one before it: that one may never have been painted
    pen.fill('#000', 0, 0, STAGE.width, STAGE.height);

    const objects = [...view.objects.values()].sort((a, b) => a.z - b.z);
    const background = () => {
      if (view.background && view.backgroundAlpha === 1 && view.nextRoom && view.room?.girl === view.nextRoom.girl) {
        drawRoom(pen, view.room, 1, view.nextRoom, view.mix); // the same room, perhaps with something new in it
        return;
      }
      this.#background(view.background, view.backgroundAlpha, view.room);
      this.#background(view.nextBackground, view.mix, view.nextRoom);
    };
    if (view.behind) background();
    if (view.girl) this.#girl(view.girl, view.girlAlpha);
    const map = view.objects.get(MAP_SLOT);
    const ds = map?.name.startsWith('ds_radar'); // its films have markers of their own
    for (const object of objects) {
      if (ds && object === map) this.#map(map, view.map, frame);
      else if (!ds || object === view.objects.get(CUT_IN_SLOT)) this.#object(object, frame);
    }
    if (!view.behind) background();
    for (const [slot, panel] of view.status) this.#status(slot, panel, frame);
    const open = (wanted) => view.screens.some(({ kind }) => kind === wanted);
    const bare = open('picture'); // the player wants to see the picture without what lies over it
    if (view.calendar && !bare) this.#calendar(view.calendar);
    if (!bare) this.#menus(view, frame, true);
    if (view.event) this.#event(view.event);
    if (view.item !== null && !bare) this.#item(view.item);
    if (view.movie) this.#movie(view.movie);
    if (!bare) for (const face of view.faces.values()) this.#face(face, frame);
    const { window, tone } = view;
    const told = open('change'); // how her abilities changed is also told in the dark
    const text = window.open && !bare;
    if (text && !told) this.#window(window, frame);
    if (tone.alpha > 0) pen.fill(tone.colour === 1 ? '#fff' : '#000', 0, 0, STAGE.width, STAGE.height, tone.alpha);
    if (text && told) this.#window(window, frame);
    if (!bare) this.#menus(view, frame, false);
    ctx.end();
  }

  /** Nothing flickers for players who asked for less movement, or while the story runs at many times its speed. */
  get #still() { return reduceMotion.matches || this.game.engine.hurrying; }

  #menus(view, frame, under) {
    for (const screen of view.screens) {
      if (UNDER.has(screen.kind) === under) SCREENS[screen.kind].draw(this.pen, screen, this.game, frame - screen.since);
    }
  }

  #background(name, alpha, room) {
    if (!name || alpha <= 0) return;
    if (name === 'ROOM') drawRoom(this.pen, room, alpha);
    else this.pen.picture(name, 0, 0, { w: STAGE.width, h: STAGE.height, alpha });
  }

  #girl(name, alpha) {
    const [width, height] = this.pen.assets.get(name)?.size ?? [];
    const [w, h] = [width * SX, height * SY];
    this.pen.picture(name, (STAGE.width - w) / 2, STAGE.height - h, { w, h, alpha });
  }

  /** The DS's map under the PS2's rules: shown, faded and changed like the PS2's own. `film` plays on it. */
  #map(map, film, frame) {
    const { pen, ctx } = this;
    const { page, film: part, scale } = MAP;
    const [w, h] = [page[2] * scale, page[3] * scale];
    const [left, top] = [(STAGE.width - w) / 2, map.y * SY - h / 2];
    const alpha = Math.max(0, map.alpha / 255);
    ctx.imageSmoothingEnabled = false;
    changing(map, frame, (name, share) => {
      const at = pen.assets.get(name)?.frames?.[pen.step(name, 0, frame - map.since)]?.[0];
      if (at !== undefined) pen.picture(name, left, top, { from: [at, ...page.slice(1)], w, h, alpha: alpha * share });
    });
    const video = film?.film?.done ? undefined : film?.film?.frame;
    if (video) {
      const k = video.videoWidth / page[2];
      ctx.globalAlpha = alpha;
      ctx.drawImage(video, ...part.map((n) => n * k), left, top, w, h);
      ctx.globalAlpha = 1;
    } else if (film && !film.film) {
      const { name, last, since } = film;
      const frames = pen.assets.get(name)?.frames ?? [];
      let n = Math.floor((frame - since) / 6);
      if (n >= frames.length) n = last ? frames.length - last + ((n - frames.length) % last) : -1;
      if (frames[n]) pen.picture(name, left, top, { from: [frames[n][0], ...part.slice(1)], w, h, alpha });
    }
    ctx.imageSmoothingEnabled = true;
  }

  #object(object, frame) {
    if (object.alpha <= 0) return;
    const { pen, ctx } = this;
    let { x, y } = object;
    const { shake, blink } = this.#still ? {} : object;
    if (shake && frame < shake.until) {
      const side = (frame - shake.from) % 4 < 2 ? 1 : -1;
      x += shake.x * side;
      y += shake.y * side;
    }
    const sprite = (name, alpha) => {
      const index = object.animation === undefined ? pen.step(name, 0, frame - object.since) : pen.step(name, object.animation, frame - object.since);
      const { frames } = pen.assets.get(name) ?? {};
      if (frames && name.startsWith('ds_cut')) { // a DS picture starts at its corner and is a little smaller
        const [w, h] = [CUT_IN.width * SX, CUT_IN.height * SY];
        pen.sprite(name, index, x * SX - w / 2, y * SY - h / 2, { kx: w / frames[0][1], ky: h / frames[0][2], alpha: alpha * (object.alpha / 255) });
      } else {
        pen.sprite(name, index, x * SX, y * SY, { alpha: alpha * (object.alpha / 255) });
      }
    };
    changing(object, frame, sprite);
    if (blink && frame < blink.until && (frame - blink.from) % blink.period < blink.on) {
      // Adding a fifth of the picture to itself gives the game's 1.2x flash.
      ctx.globalCompositeOperation = 'lighter';
      sprite(object.name, 0.2);
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  #status(slot, { kind, slide, hp, atk, dfn, blink }, frame) {
    const { pen } = this;
    const [dx, dy] = STATUS_SLOTS[slot];
    const x = (320 + dx + (1 - slide) * 320 * Math.sign(dx)) * SX;
    const y = (224 + dy) * SY;
    pen.sprite(`b_stts${String(kind).padStart(2, '0')}`, 0, x, y);
    if (slot === ANGEL_SLOT) {
      pen.sprite('b_status', 2, x - 95 * SX, y - 11 * SY, { clip: (hp[0] / 150) * 72 });
    } else {
      pen.sprite('b_status', 0, x - 16 * SX, y - 15 * SY, { clip: (hp[0] / 150) * 130 });
      for (const [value, right] of [[atk[0], 11], [dfn[0], 99]]) {
        [...String(value)].reverse().forEach((digit, i) => pen.sprite('b_status', 4 + Number(digit), x + (right - 12 * i) * SX, y + 5 * SY));
      }
    }
    if (blink && !this.#still && frame - blink.from < 60 && (frame - blink.from) % 10 < 5) {
      this.ctx.globalCompositeOperation = 'lighter';
      pen.sprite(`b_stts${String(kind).padStart(2, '0')}`, 0, x, y, { alpha: 0.4 });
      this.ctx.globalCompositeOperation = 'source-over';
    }
  }

  #movie({ frame, width, height }) {
    if (!frame) return;
    const [w, h] = [width * SX, height * SY];
    this.ctx.drawImage(frame, (STAGE.width - w) / 2, (STAGE.height - h) / 2, w, h);
  }

  #event({ x, y, large, picture, next, mix, alpha }) {
    const { w, h, frame, inner: [ix, iy, iw, ih] } = EVENT[large ? 1 : 0];
    const image = this.pen.assets.get(frame)?.image;
    if (!image) return;
    const left = STAGE.width / 2 + x * SX - w / 2;
    const top = STAGE.height / 2 + y * SY - h / 2;
    const [kx, ky] = [w / iw, h / ih];
    this.pen.picture(frame, left - ix * kx, top - iy * ky, { w: image.naturalWidth * kx, h: image.naturalHeight * ky, alpha });
    this.pen.picture(picture, left, top, { w, h, alpha });
    if (next) this.pen.picture(next, left, top, { w, h, alpha: alpha * mix });
  }

  #face({ x, y, type, name, since }, frame) {
    const [left, top] = [x * SX, y * SY];
    const alpha = Math.min(1, (frame - since + 1) / 8);
    this.pen.picture(type === BATTLE_FACE ? 'ui_face_battle' : 'ui_face', left, top, { alpha });
    this.pen.picture(name, left + 5, top + 10, { w: 120, h: 130, alpha });
  }

  #window({ type, text, language, shown, waiting, since }, frame) {
    const { picture, x, y, text: [left, top, w, h], next: [nx, ny, mark], ...style } = WINDOW[type] ?? WINDOW[0];
    this.pen.picture(picture, x, y);
    this.pen.text(text, x + left, y + top, w, h, { ...style, align: 'left', valign: 'top', tight: true, language, shown });
    if (waiting) {
      const on = this.#still || (frame - since) % (2 * NEXT_BLINK) < NEXT_BLINK;
      this.pen.picture(`${mark}${on ? 'v' : 'w'}`, x + nx, y + ny);
    }
  }

  #calendar({ month, day, weekday }) {
    const { pen } = this;
    pen.picture('pc_clnd01', 0, 0);
    const digits = (sheet, value, [x, y, w, h]) => [...String(value)].forEach((digit, i, all) => {
      pen.picture(sheet, x + (2 - all.length) * (w / 2) + i * w, y, { from: [Number(digit) * w, 0, w, h], w, h });
    });
    digits('pc_clnd1sj2', month, CALENDAR.month);
    digits('pc_clnd1sj1', day, CALENDAR.day);
    pen.text(this.game.texts.text(`ui:weekday.${weekday}`), ...CALENDAR.weekday, { size: 22, colour: LED, weight: 700 });
  }

  /** The card of something she wishes for. */
  #item(item) {
    const [x, y, w, h] = [270, 150, 260, 190];
    this.pen.panel('pc_frmslct', x, y, w, h, [143, 16, 81], [16, 16, 9]);
    const [sheet, index] = this.game.data.items[item].icon;
    this.pen.sprite(sheet, index, x + w / 2, y + 75, { kx: 1.5, ky: 1.5 });
    this.pen.text(this.game.texts.text(`item:${item}.name`), x + 20, y + 130, w - 40, 44, { size: 20, rows: 2, line: 22 });
  }
}
