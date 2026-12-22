// The flowchart of the Album menu: the scenes of a route in their order, its chance scenes and its endings.
// data/flowchart.json has the pages; tools/flowchart.py says how they are written.

import { STAGE } from './pen.js';
import { caption, cover, date, DIM, MARK, plate, YELLOW } from './parts.js';
import { coarse } from './touch.js';

const BODY = { x: 52, y: 122, w: 696 };
const ROUTE = { w: 156, h: 56, across: 180, down: 76 }; // a scene, and how far it is to the next one
const ANY = { w: 132, h: 56, across: 141, down: 64, columns: 5 };
const ENDING = { x: 196, w: 102, h: 52, across: 111, down: 62, columns: 5 };
const GROUP = { w: 118, h: 52 };
const TABS = { x: 40, y: 70, w: 720, h: 40, gap: 4 };
const OUT = 14; // how far a line runs beside the page
const LINE = '#7d90b5';
const BATTLE = '#ff6a5c';

/** Every scene of a page with its place: { ...scene, x, y, w, h }. */
function places({ scenes, groups }) {
  if (scenes?.[0].at) return scenes.map((scene) => ({ ...scene, x: BODY.x + ROUTE.across * scene.at[0], y: BODY.y + ROUTE.down * scene.at[1], w: ROUTE.w, h: ROUTE.h }));
  if (scenes) return scenes.map((scene, i) => ({ ...scene, x: BODY.x + ANY.across * (i % ANY.columns), y: BODY.y + ANY.down * Math.floor(i / ANY.columns), w: ANY.w, h: ANY.h }));
  return rows(groups).flatMap(({ scenes: inside, row }) => inside.map((scene, i) => (
    { ...scene, x: ENDING.x + ENDING.across * (i % ENDING.columns), y: BODY.y + ENDING.down * (row + Math.floor(i / ENDING.columns)), w: ENDING.w, h: ENDING.h })));
}

/** The groups of an ending page, each with its first row. */
function rows(groups) {
  let row = 0;
  return groups.map((group) => {
    const placed = { ...group, row };
    row += Math.ceil(group.scenes.length / ENDING.columns);
    return placed;
  });
}

const pagesOf = (data, girl) => data.flowchart[girl];
const everyScene = (pages) => pages.flatMap(({ scenes, groups }) => scenes ?? groups.flatMap((group) => group.scenes));

/** Did the player see it? What was played before the flowchart kept count is known by its pictures. */
export const wasSeen = ({ script, pictures = [] }, store) => store.hasPlayed(script) || pictures.some((picture) => store.hasSeen(picture));

/** The day and the past a scene needs to play on its own. */
export const pastOf = ({ replays }, { from, pictures = [], when }) => ({ ...(from && { date: from }), ...replays[pictures[0]], ...when });

function days(texts, { from, to }) {
  if (!from) return '';
  if (!to) return date(texts, ...from);
  if (from[0] === to[0]) return texts.text('ui:flow.days', { month: texts.text(`ui:month.${from[0]}`), from: from[1], to: to[1] });
  return texts.text('ui:flow.span', { from: date(texts, ...from), to: date(texts, ...to) });
}

/** The abilities an ending asks for, the highest first: "Knowledge, Reasoning 300+ / Strength 200+". */
function needs({ data, language, texts }, girl, script) {
  const list = new Intl.ListFormat(language(), { style: 'narrow' });
  const { scripts, rules } = data.endings[girl];
  const { least = {} } = rules.find(({ ending }) => ending === scripts.indexOf(script) + 1) ?? {};
  const amounts = new Map();
  for (const [stat, amount] of Object.entries(least)) if (stat < 12) amounts.set(amount, [...amounts.get(amount) ?? [], stat]);
  const every = Object.keys(least).filter((stat) => stat < 12).length === 12;
  const parts = [...amounts].sort(([a], [b]) => b - a).map(([amount, stats], i) => texts.text('ui:flow.least', {
    amount, stats: every && i === amounts.size - 1 ? texts.text('ui:flow.rest') : list.format(stats.map((stat) => texts.text(`stat:${stat}`))),
  }));
  return parts.join(' / ');
}

/** What the foot of the page says about a scene. */
function about(game, girl, scene) {
  const { texts } = game;
  return [days(texts, scene), scene.how && texts.text(scene.how), needs(game, girl, scene.script)].filter(Boolean).join('\n');
}

const flowchart = {
  pictures: () => ['ui_files', 'h023', 'pc_frmslct', 'ui_mark'],
  layout(screen, game) {
    const { data, engine, store, texts, setOption } = game;
    screen.girl ??= engine.state?.girl ?? 'rei';
    const { girl } = screen;
    const { reveal } = store.options;
    const pages = pagesOf(data, girl);
    const w = (TABS.w + TABS.gap) / pages.length;
    const play = (scene) => () => engine.answer({ girl, script: scene.script, when: pastOf(data, scene) });
    const all = everyScene(pages);
    return {
      name: texts.text('ui:gallery.flowchart'),
      seen: texts.text('ui:flow.seen', { seen: all.filter((scene) => wasSeen(scene, store)).length, all: all.length }),
      buttons: [
        ...['rei', 'asuka'].map((id, i) => ({
          id, label: texts.text(`ui:slot.${id}`), x: 520 + 122 * i, y: 24, w: 118, h: 40, pressed: id === girl,
          act: () => Object.assign(screen, { girl: id, page: id === girl ? screen.page : 0 }),
        })),
        ...pages.map(({ name }, i) => ({
          id: `page${i}`, label: texts.text(`ui:flow.page.${name}`), x: TABS.x + w * i, y: TABS.y, w: w - TABS.gap, h: TABS.h,
          pressed: i === screen.page, start: i === screen.page, turn: i - screen.page, act: () => { screen.page = i; },
        })),
        ...places(pages[screen.page]).map((scene) => {
          const { script, title, x, y, w: width, h } = scene;
          const seen = wasSeen(scene, store);
          return {
            id: script, scene, seen, shown: seen || reveal, x, y, w: width, h, disabled: !seen && !reveal, look: true,
            label: texts.text(seen || reveal ? title : 'ui:album.unseen'), hint: [days(texts, scene), !seen && reveal ? texts.text('ui:album.unseen') : ''].filter(Boolean).join('. '),
            act: play(scene),
          };
        }),
        { id: 'reveal', label: texts.text('ui:flow.reveal'), x: 40, y: 526, w: 168, h: 48, pressed: reveal, act: () => setOption('reveal', !reveal) },
        { id: 'exit', label: texts.text('ui:button.exit'), x: 610, y: 526, w: 150, h: 48, cancel: true, act: () => engine.answer(null) },
      ],
    };
  },
  draw(pen, screen, game) {
    const { data, texts } = game;
    const { name: heading, seen: count, buttons } = flowchart.layout(screen, game);
    const page = pagesOf(data, screen.girl)[screen.page];
    pen.fill('#000', 0, 0, STAGE.width, STAGE.height);
    pen.picture('ui_files', 0, 0);
    cover(pen, 'h023', 24, 18, 752, 564, 0.28);
    pen.text(heading, 40, 24, 260, 40, { size: 30, align: 'left', weight: 700, edge: '#000' });
    pen.text(count, 306, 24, 200, 40, { size: 17, align: 'right', colour: '#d5e2f7', edge: '#000' });
    drawLines(pen, page);
    for (const { name, row } of page.groups ? rows(page.groups) : []) {
      const y = BODY.y + ENDING.down * row;
      pen.fill('#0b1c46', BODY.x, y, GROUP.w, GROUP.h);
      pen.text(texts.text(`ui:flow.group.${name}`), BODY.x + 6, y + 2, GROUP.w - 12, GROUP.h - 4, { size: 15, rows: 2, line: 18 });
    }
    let lit = null;
    for (const button of buttons) {
      const { id, scene } = button;
      if (scene) {
        drawScene(pen, game, button);
        if (game.over === id) lit = button;
      } else plate(pen, game, button, { size: /^page/.test(id) ? 15 : 17, on: button.pressed });
    }
    const text = lit ? [lit.label, about(game, screen.girl, lit.scene)].filter(Boolean).join('\n') : `${texts.text(coarse.matches ? 'ui:page.look' : 'ui:flow.choose')}\n${texts.text('ui:flow.help')}`;
    pen.text(text, 220, 516, 378, 66, { size: 14, rows: 4, line: 16.5, edge: '#000' });
  },
};

/** A scene: when it comes, and its title. A battle with an Angel has a red edge. */
function drawScene(pen, { over, texts }, { id, scene, seen, shown, label, x, y, w, h, disabled }) {
  const lit = over === id && !disabled;
  const pale = over === id && disabled; // the mouse is on it, but it cannot be played yet
  const when = scene.at ? days(texts, scene) : '';
  pen.fill('#000814', x, y, w, h, shown ? 0.88 : 0.72);
  if (lit) pen.panel('ui_mark', x - 4, y - 4, w + 8, h + 8, ...MARK, 0.75);
  pen.ctx.strokeStyle = lit || pale ? '#fff' : shown && scene.angel ? BATTLE : shown ? '#5b6f93' : '#39465f';
  pen.ctx.lineWidth = 2;
  pen.ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  if (when) pen.text(when, x + 3, y + 4, w - 6, 16, { size: 12, colour: lit || pale ? '#fff' : shown ? '#d5e2f7' : DIM, edge: '#000' });
  const top = when ? 19 : 4;
  const small = w < 120;
  caption(pen, shown ? label : '？？？', x + 3, y + top, w - 6, h - top - 3, {
    size: small ? 13 : 15, rows: small && !when ? 3 : 2, line: small ? 15 : 17, colour: lit || pale ? '#fff' : seen ? YELLOW : shown ? '#d5e2f7' : DIM, edge: '#000',
  });
}

/** The lines between the scenes, with an arrow where each one arrives. */
function drawLines(pen, page) {
  const { ctx } = pen;
  const boxes = places(page);
  ctx.strokeStyle = ctx.fillStyle = LINE;
  ctx.lineWidth = 2;
  if (page.groups) {
    for (const { row, scenes } of rows(page.groups)) {
      for (let line = 0; line * ENDING.columns < scenes.length; line++) {
        const y = BODY.y + ENDING.down * (row + line) + ENDING.h / 2;
        const from = line ? [[BODY.x + GROUP.w / 2, y - ENDING.down + ENDING.h / 2], [BODY.x + GROUP.w / 2, y]] : [[BODY.x + GROUP.w, y]];
        route(ctx, [...from, [ENDING.x, y]]);
      }
    }
  }
  for (const [a, b, out, into, row] of page.lines ?? []) route(ctx, path(boxes[a], boxes[b], out, into, row));
}

/** The corners of a line from one scene to another. */
function path(a, b, out, into, row) {
  const side = ({ x, y, w, h }, where) => ({ left: [x, y + h / 2], right: [x + w, y + h / 2], top: [x + w / 2, y], bottom: [x + w / 2, y + h] })[where];
  const [from, to] = [side(a, out), side(b, into)];
  if (row !== undefined) { // on to a lower row, through the gap above it
    const gap = BODY.y + ROUTE.down * row - (ROUTE.down - ROUTE.h) / 2;
    return [from, [from[0] + OUT, from[1]], [from[0] + OUT, gap], [to[0] - OUT, gap], [to[0] - OUT, to[1]], to];
  }
  if (out === 'right' && into === 'right') return [from, [from[0] + OUT, from[1]], [from[0] + OUT, to[1]], to];
  if (out === 'right') { // across, up or down on the way
    const middle = to[0] - (ROUTE.across - ROUTE.w) / 2;
    return [from, [middle, from[1]], [middle, to[1]], to];
  }
  if (out === 'left') return [from, [to[0], from[1]], to];
  if (into === 'right') return [from, [from[0], to[1]], to];
  return [from, to];
}

function route(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  const [[ax, ay], [x, y]] = points.filter(([px, py], i) => i === points.length - 1 || px !== points.at(-1)[0] || py !== points.at(-1)[1]).slice(-2);
  const [dx, dy] = [Math.sign(x - ax), Math.sign(y - ay)];
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - 9 * dx - 5 * dy, y - 9 * dy - 5 * dx);
  ctx.lineTo(x - 9 * dx + 5 * dy, y - 9 * dy + 5 * dx);
  ctx.fill();
}

export const chartScreens = { flowchart };
