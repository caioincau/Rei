// The music player of the Album menu: its list of tunes and the deck below it. player.js does the playing.

import { STAGE } from './pen.js';
import { cover, plate, slider, YELLOW } from './parts.js';
import { TUNES } from './player.js';

const ROWS = 9;
const LIST = { x: 40, y: 74, w: 236, h: 34, across: 242, down: 38 };
const TIME = { x: 40, y: 466, w: 580, h: 38, step: 0.02 };
const KEYS = { x: 40, y: 526, w: 62, h: 48, across: 66 };
const VOLUME = { x: 396, y: 526, w: 126, h: 48 };
const REPEAT = { x: 520, y: 424, w: 78, h: 34, across: 81 };

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const music = {
  pictures: () => ['ui_files', 'h032', 'pc_frmslct', 'ui_mark'],
  layout(screen, { engine, language, player, setOption, store, texts }) {
    const { volume, repeat } = store.options;
    const { tune, on, position, length } = player;
    const part = length ? position / length : 0;
    const keys = [
      { id: 'previous', label: texts.text('ui:page.previous'), turn: -1, act: () => player.skip(-1) },
      { id: 'play', label: texts.text(on ? 'ui:music.pause' : 'ui:music.play'), act: () => player.toggle() },
      { id: 'stop', label: texts.text('ui:music.stop'), act: () => player.stop() },
      { id: 'next', label: texts.text('ui:page.next'), turn: 1, act: () => player.skip(1) },
    ];
    return {
      name: texts.text('ui:gallery.music'),
      part,
      time: `${clock(position)} / ${clock(length)}`,
      fields: [
        // The control moves in steps, or it would be made anew every frame. The drawing shows the real place.
        { id: 'time', type: 'range', label: texts.text('ui:music.time'), ...TIME, value: Number((Math.floor(part / TIME.step + 1e-6) * TIME.step).toFixed(2)),
          said: clock(position), change: (value) => player.seek(Number(value)) },
        { id: 'volume', type: 'range', label: texts.text('ui:page.volume'), ...VOLUME, value: volume, step: 0.05,
          said: volume.toLocaleString(language(), { style: 'percent' }), change: (value) => setOption('volume', Number(value)) },
      ],
      buttons: [
        ...TUNES.map((id, i) => ({
          id, tune: true, label: texts.text(`ui:music.${id}`), x: LIST.x + LIST.across * Math.floor(i / ROWS), y: LIST.y + LIST.down * (i % ROWS), w: LIST.w, h: LIST.h,
          pressed: id === tune, start: id === (tune ?? TUNES[0]), act: () => player.play(id),
        })),
        ...['all', 'one', 'off'].map((value, i) => ({
          id: `repeat.${value}`, value: texts.text(`ui:music.repeat.${value}`), label: `${texts.text('ui:music.repeat')}: ${texts.text(`ui:music.repeat.${value}`)}`,
          x: REPEAT.x + REPEAT.across * i, y: REPEAT.y, w: REPEAT.w, h: REPEAT.h, pressed: value === repeat, act: () => setOption('repeat', value),
        })),
        ...keys.map((key, i) => ({ ...key, sign: key.id === 'play' && on ? 'pause' : key.id, x: KEYS.x + KEYS.across * i, y: KEYS.y, w: KEYS.w, h: KEYS.h })),
        { id: 'exit', label: texts.text('ui:button.exit'), x: 610, y: 526, w: 150, h: 48, cancel: true, act: () => { player.stop(); engine.answer(true); } },
      ],
    };
  },
  /** It begins with the song that was playing. */
  update(screen, { player }) {
    if (TUNES.includes(screen.song)) player.play(screen.song);
    screen.song = null;
    player.tick();
  },
  draw(pen, screen, game) {
    const { player, texts } = game;
    const { name: heading, part, time, fields, buttons } = music.layout(screen, game);
    pen.fill('#000', 0, 0, STAGE.width, STAGE.height);
    pen.picture('ui_files', 0, 0);
    cover(pen, 'h032', 24, 18, 752, 564, 0.35);
    pen.text(heading, 40, 22, 400, 44, { size: 30, align: 'left', weight: 700, edge: '#000' });
    const now = player.tune ? texts.text(`ui:music.${player.tune}`) : texts.text('ui:music.pick');
    pen.text(now, 40, REPEAT.y, 370, REPEAT.h, { size: 20, align: 'left', edge: '#000' });
    pen.text(texts.text('ui:music.repeat'), 414, REPEAT.y, 96, REPEAT.h, { size: 17, align: 'right', colour: '#d5e2f7', edge: '#000' });
    const [place, volume] = fields;
    slider(pen, game, { ...place, value: part, said: '' });
    pen.text(time, TIME.x + TIME.w, TIME.y, 760 - TIME.x - TIME.w, TIME.h, { size: 18, align: 'right', colour: '#d5e2f7', edge: '#000' });
    pen.text(texts.text('ui:page.volume'), 310, VOLUME.y, 78, VOLUME.h, { size: 17, align: 'right', colour: '#d5e2f7', edge: '#000' });
    slider(pen, game, volume);
    for (const button of buttons) {
      const { sign, value, label, pressed, tune } = button;
      plate(pen, game, { ...button, label: sign ? '' : value ?? label }, { size: tune ? 15 : 17, on: pressed });
      if (sign) drawSign(pen.ctx, sign, button, game.over === button.id ? '#fff' : YELLOW);
    }
  },
};

/** The signs on the keys of a tape deck. */
function drawSign(ctx, sign, { x, y, w, h }, colour) {
  const [cx, cy] = [x + w / 2, y + h / 2];
  const triangle = (left, way) => {
    ctx.beginPath();
    ctx.moveTo(left, cy - 10);
    ctx.lineTo(left + 14 * way, cy);
    ctx.lineTo(left, cy + 10);
    ctx.fill();
  };
  ctx.fillStyle = colour;
  if (sign === 'play') triangle(cx - 6, 1);
  else if (sign === 'pause') for (const left of [cx - 8, cx + 3]) ctx.fillRect(left, cy - 10, 5, 20);
  else if (sign === 'stop') ctx.fillRect(cx - 9, cy - 9, 18, 18);
  else {
    const way = sign === 'next' ? 1 : -1;
    triangle(cx - 9 * way, way);
    ctx.fillRect(cx + 7 * way - 2, cy - 10, 4, 20);
  }
}

export const musicScreens = { music };
