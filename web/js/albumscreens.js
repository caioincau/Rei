// The Album menu, the album and the videos. The last two share the PS2's album page with its eleven places.

import { wasSeen } from './chartscreen.js';
import { STAGE, SX, SY } from './pen.js';
import { caption, cover, MARK, panel, plate, YELLOW } from './parts.js';
import { coarse } from './touch.js';

const INK = '#123070'; // of what is written on the frame

// --- Album menu ---------------------------------------------------------------------------

const ENTRIES = [
  { id: 'album', picture: 'h018' }, { id: 'videos', picture: 'h033' },
  { id: 'flowchart', picture: 'h023' }, { id: 'music', picture: 'h032' },
];
const TILE = { w: 292, h: 192, name: 40 };

const gallery = {
  pictures: () => ['ui_album', 'pc_frmslct', 'ui_mark', ...ENTRIES.map(({ picture }) => picture)],
  layout(screen, { engine, texts }) {
    return {
      name: texts.text('ui:title.album'),
      buttons: [
        ...ENTRIES.map(({ id, picture }, i) => ({
          id, picture, label: texts.text(`ui:gallery.${id}`), hint: texts.text(`ui:gallery.${id}.about`), w: TILE.w, h: TILE.h,
          x: 104 + 300 * (i % 2), y: 112 + 200 * Math.floor(i / 2), start: id === (screen.last ?? 'album'),
          act: () => { screen.last = id; engine.answer(id); },
        })),
        { id: 'exit', label: texts.text('ui:button.exit'), x: 572, y: 531, w: 136, h: 38, cancel: true, act: () => engine.answer(null) },
      ],
    };
  },
  draw(pen, screen, game) {
    const { name: heading, buttons } = gallery.layout(screen, game);
    pen.fill('#000', 0, 0, STAGE.width, STAGE.height);
    pen.picture('ui_album', 0, 0);
    pen.text(heading, 260, 42, 280, 44, { size: 30, weight: 700 });
    panel(pen, 88, 98, 624, 420);
    for (const button of buttons) {
      const { id, picture, label, x, y, w, h } = button;
      if (!picture) {
        plate(pen, game, button, { size: 17 });
        continue;
      }
      const lit = game.over === id;
      cover(pen, picture, x, y, w, h);
      if (!lit) pen.fill('#000814', x, y, w, h, 0.35);
      pen.fill('#000814', x, y + h - TILE.name, w, TILE.name, 0.8);
      if (lit) pen.panel('ui_mark', x - 4, y - 4, w + 8, h + 8, ...MARK, 0.75);
      pen.ctx.strokeStyle = lit ? '#fff' : '#5b6f93';
      pen.ctx.lineWidth = 2;
      pen.ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      pen.text(label, x + 12, y + h - TILE.name, w - 24, TILE.name, { size: 21, colour: lit ? '#fff' : YELLOW, edge: '#000' });
    }
    const about = buttons.find(({ id }) => id === game.over)?.hint ?? game.texts.text('ui:gallery.about');
    pen.text(about, 92, 531, 470, 38, { size: 16, rows: 2, line: 19, align: 'left' });
  },
};

// --- A page of pictures -----------------------------------------------------------------------

const PICTURES = 11;
const thumb = (i) => ({ x: 107 + 153 * (i % 4), y: 154 + 129 * Math.floor(i / 4), w: 125, h: 95 });
const ON_THE_PAGE = ['ui_album', 'pc_albcrs1', 'pc_frmslct', 'ui_mark'];

/**
 * The buttons of a page: the sections above, up to eleven entries, and the way to the other pages and out.
 * An entry is { label, picture, disabled, act }: without a picture its label stands there, and without either a question mark.
 */
function page(screen, { engine, texts }, sections, entries) {
  const pages = Math.ceil(entries.length / PICTURES);
  const turn = (by) => () => { screen.page = (screen.page + by + pages) % pages; };
  const w = 650 / sections.length;
  return {
    pages,
    buttons: [
      ...sections.map((label, i) => ({
        id: `section${i}`, label, x: 80 + w * i, y: 104, w: w - 8, h: 40, pressed: i === screen.section, start: i === screen.section,
        act: () => Object.assign(screen, { section: i, page: 0 }),
      })),
      ...entries.slice(screen.page * PICTURES, (screen.page + 1) * PICTURES).map((entry, i) => ({ ...entry, id: `picture${i}`, entry, ...thumb(i) })),
      { id: 'previous', label: texts.text('ui:page.previous'), x: 562, y: 413, w: 76, h: 45, disabled: pages < 2, turn: -1, act: turn(-1) },
      { id: 'next', label: texts.text('ui:page.next'), x: 562, y: 460, w: 76, h: 45, disabled: pages < 2, turn: 1, act: turn(1) },
      { id: 'exit', label: texts.text('ui:album.exit'), x: 645, y: 413, w: 48, h: 93, cancel: true, act: () => engine.answer(null) },
    ],
  };
}

function drawPage(pen, screen, game, { name: heading, buttons, pages }) {
  pen.fill('#000', 0, 0, STAGE.width, STAGE.height);
  pen.picture('ui_album', 0, 0);
  pen.text(heading, 260, 42, 280, 44, { size: 30, weight: 700 });
  pen.text(game.texts.text('ui:album.page', { page: screen.page + 1, pages }), 300, 531, 200, 34, { size: 20 });
  let shown = coarse.matches && buttons.some(({ look }) => look) ? game.texts.text('ui:page.look') : '';
  for (const button of buttons) {
    const { id, x, y, w, h, entry, label, pressed, disabled } = button;
    const lit = game.over === id;
    if (id.startsWith('section')) {
      plate(pen, game, button, { size: 15, on: pressed });
    } else if (entry) {
      if (entry.disabled) pen.text('？', x, y, w, h, { size: 34, colour: '#e8eefb', edge: '#5b6fa8' });
      else if (entry.picture) cover(pen, entry.picture, x, y, w, h);
      else {
        pen.fill('#0b1c46', x, y, w, h);
        caption(pen, label, x + 5, y + 6, w - 10, h - 12, { size: 15, rows: 4, line: 19 });
      }
      if (lit) {
        shown = label;
        if (!entry.disabled) pen.picture('pc_albcrs1', x - 5, y - 4);
        else { // not found yet: only a paler place with an edge
          pen.fill('#fff', x, y, w, h, 0.3);
          pen.ctx.strokeStyle = INK;
          pen.ctx.lineWidth = 2;
          pen.ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
        }
      }
    } else if (id === 'exit') {
      if (lit) pen.fill('#ffe600', x, y, w, h, 0.4);
      pen.text(label, x + 2, y, w - 4, h, { size: 16, colour: INK });
    } else if (['previous', 'next'].includes(id)) {
      if (lit) pen.fill('#ffe600', x, y, w, h, 0.4);
      const [cx, cy, up] = [x + w / 2, y + h / 2, id === 'previous' ? -1 : 1];
      pen.ctx.fillStyle = disabled ? '#8291bd' : INK;
      pen.ctx.beginPath();
      pen.ctx.moveTo(cx, cy + 13 * up);
      pen.ctx.lineTo(cx - 18, cy - 9 * up);
      pen.ctx.lineTo(cx + 18, cy - 9 * up);
      pen.ctx.fill();
    } else {
      plate(pen, game, button, { size: 16 });
    }
  }
  if (shown) pen.text(shown, 90, 568, 620, 28, { size: 17, colour: '#d5e2f7' });
}

// --- Album ------------------------------------------------------------------------------------

const SECTIONS = [
  { list: 'rei_endings', girl: 'rei', name: 'ending' }, { list: 'rei', girl: 'rei', name: 'event' },
  { list: 'asuka_endings', girl: 'asuka', name: 'ending' }, { list: 'asuka', girl: 'asuka', name: 'event' },
  { list: 'extras', girl: 'rei', name: 'extra' },
];
const nameOf = (texts, { picture, script, movie }) => texts.text(`album:${picture ?? script ?? movie}`);

function albumEntries(screen, { data, store }) {
  return data.album[SECTIONS[screen.section].list].map((entry) => ({ ...entry, when: data.replays[entry.picture], seen: !entry.picture || store.hasSeen(entry.picture) }));
}

const album = {
  pictures: () => ON_THE_PAGE,
  layout(screen, game) {
    const { engine, texts } = game;
    const entries = albumEntries(screen, game);
    const { girl } = SECTIONS[screen.section];
    const play = ({ script, movie, when }) => () => engine.answer({ girl, script, movie, when });
    if (screen.shown !== undefined) {
      const entry = entries[screen.shown];
      const next = (by) => () => {
        const open = entries.flatMap(({ seen, picture }, n) => (seen && picture ? [n] : []));
        screen.shown = open[(open.indexOf(screen.shown) + by + open.length) % open.length];
      };
      return {
        name: nameOf(texts, entry),
        buttons: [
          { id: 'back', label: texts.text('ui:title.back'), x: 20, y: 540, w: 130, h: 44, cancel: true, start: true, act: () => { screen.shown = undefined; } },
          { id: 'earlier', label: texts.text('ui:page.previous'), x: 160, y: 540, w: 110, h: 44, turn: -1, act: next(-1) },
          { id: 'later', label: texts.text('ui:page.next'), x: 280, y: 540, w: 110, h: 44, turn: 1, act: next(1) },
          ...(entry.when === null ? [] : [{ id: 'replay', label: texts.text('ui:album.replay'), x: 600, y: 540, w: 180, h: 44, act: play(entry) }]),
        ],
      };
    }
    const sections = SECTIONS.map(({ name, girl: whose, list }) => (
      list === 'extras' ? texts.text('ui:album.extra') : `${texts.text(`ui:slot.${whose}`)} ${texts.text(`ui:album.${name}`)}`));
    return {
      name: texts.text('ui:title.album'),
      ...page(screen, game, sections, entries.map((entry, n) => ({
        label: entry.seen ? nameOf(texts, entry) : texts.text('ui:album.unseen'), picture: entry.picture, disabled: !entry.seen,
        act: entry.picture ? () => { screen.shown = n; } : play(entry),
      }))),
    };
  },
  draw(pen, screen, game) {
    const laid = album.layout(screen, game);
    if (screen.shown === undefined) {
      drawPage(pen, screen, game, laid);
      return;
    }
    const { picture } = albumEntries(screen, game)[screen.shown];
    const [w, h] = pen.assets.get(picture)?.size ?? [640, 448];
    const k = Math.min(1, 640 / w, 448 / h);
    pen.fill('#000', 0, 0, STAGE.width, STAGE.height);
    pen.picture(picture, 400 - (w * k * SX) / 2, 300 - (h * k * SY) / 2, { w: w * k * SX, h: h * k * SY });
    pen.fill('#000', 0, 490, 800, 110, 0.6);
    pen.text(laid.name, 20, 494, 760, 42, { size: 22, edge: '#000' });
    for (const button of laid.buttons) plate(pen, game, button, { size: 17 });
  },
};

// --- Videos -------------------------------------------------------------------------------------

/** The openings and what runs after an ending. The staff roll of the game has two songs. */
const FILMS = [
  { movie: 'eva_op', label: 'album:eva_op', picture: 'still_eva_op' },
  { movie: 'ds_op', label: 'album:ds_op', picture: 'still_ds_op' },
  { girl: 'rei', script: 'staffroll', theme: 'classic', label: 'ui:videos.classic', picture: 'staff05' },
  { girl: 'rei', script: 'staffroll', theme: 'refrain', label: 'ui:videos.refrain', picture: 'staff17' },
  { movie: 'staff', label: 'ui:videos.staff', picture: 'still_staff' },
];
const VIDEOS = ['films', 'rei', 'asuka', 'pc'];

/** The films can always be watched, an ending only once it was played in the story. */
function videoEntries(section, { data, store, texts }) {
  if (section === 'films') return FILMS.map(({ label, picture, ...scene }) => ({ label: texts.text(label), picture, scene }));
  const list = section === 'pc' ? data.album.extras.filter(({ picture }) => picture) : data.album[`${section}_endings`];
  return list.map((entry) => {
    const played = wasSeen({ script: entry.script, pictures: [entry.picture] }, store);
    return {
      label: played ? nameOf(texts, entry) : texts.text('ui:album.unseen'), disabled: !played,
      picture: store.hasSeen(entry.picture) ? entry.picture : undefined,
      scene: { girl: section === 'asuka' ? 'asuka' : 'rei', script: entry.script, when: data.replays[entry.picture] },
    };
  });
}

const videos = {
  pictures: () => [...ON_THE_PAGE, ...FILMS.map(({ picture }) => picture)],
  layout(screen, game) {
    const { engine, texts } = game;
    const entries = videoEntries(VIDEOS[screen.section], game);
    const sections = VIDEOS.map((id) => (
      ['rei', 'asuka'].includes(id) ? `${texts.text(`ui:slot.${id}`)} ${texts.text('ui:album.ending')}` : texts.text(`ui:videos.section.${id}`)));
    const open = entries.filter(({ disabled }) => !disabled).map(({ scene }) => scene);
    const { pages, buttons } = page(screen, game, sections, entries.map(({ scene, ...entry }) => ({ ...entry, look: true, act: () => engine.answer(scene) })));
    return {
      name: texts.text('ui:gallery.videos'), pages,
      buttons: [...buttons, { id: 'all', label: texts.text('ui:videos.all'), x: 92, y: 531, w: 180, h: 38, disabled: !open.length, act: () => engine.answer(open) }],
    };
  },
  draw(pen, screen, game) { drawPage(pen, screen, game, videos.layout(screen, game)); },
};

export const albumScreens = { gallery, album, videos };
