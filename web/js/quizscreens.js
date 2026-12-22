// How the quiz looks: title, subject, team, the rounds and the result. quiz.js decides what happens.

import { nameRows } from './i18n.js';
import { ask, DIM, drawDialog, GREEN, inside, OK, plate, question, range, YELLOW } from './parts.js';
import { reduceMotion, STAGE } from './pen.js';
import { doing } from './quiz.js';
import { coarse } from './touch.js';

const AMBER = '#ffb52e';
const RED = '#ff4b2b';
const FACE = [120, 130];
const SECOND = 60;
const SPIN = 80; // frames until the subject is drawn
const GATE = 32; // frames of the doors opening
const RAINBOW = ['#ff5a00', '#ffb400', '#ffe600', '#b8f000', '#2be000'];
const YOU = 'player';

const back = (texts, act, place = {}) => ({ id: 'back', label: texts.text('ui:quiz.back'), x: 24, y: 536, w: 150, h: 46, cancel: true, act, ...place });
const nameOf = (texts, who) => texts.text(who === YOU ? 'ui:quiz.player' : `quiz:name.${who}`);

/** The digits behind everything, dimmed so that text on them can be read. */
function digits(pen, dim = 0.55) {
  pen.fill('#000', 0, 0, STAGE.width, STAGE.height);
  for (const x of [0, 400]) pen.picture('ds_quiz_result0', x, 0, { w: 400, h: 600 });
  pen.fill('#000', 0, 0, STAGE.width, STAGE.height, dim);
}

function box(pen, x, y, w, h, colour = AMBER, fill = '#000') {
  pen.fill(fill, x, y, w, h);
  pen.ctx.strokeStyle = colour;
  pen.ctx.lineWidth = 2;
  pen.ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

const figure = (pen, data, who, pose, x, y, w = 96) => pen.sprite(`ds_quiz_chibi${Object.keys(data.quiz.members).indexOf(who)}`, pose, x, y, { kx: w / 106.667, ky: (w * 64) / 72 / 99.5 });
const face = (pen, name, x, y, w, alpha = 1) => pen.picture(name, x, y, { w, h: (w * FACE[1]) / FACE[0], alpha });

/** Time as on the DS: minutes, seconds, hundredths. */
const clock = (frames) => [Math.floor(frames / 3600), Math.floor(frames / 60) % 60, Math.floor(((frames % 60) * 100) / 60)].map((n) => String(n).padStart(2, '0')).join(':');

// --- Title ----------------------------------------------------------------------

const quiztitle = {
  pictures: () => ['ui_quiz_title', 'ui_mark', 'pc_frmslct'],
  layout(screen, { engine, store, texts }) {
    const reset = () => ask(screen, texts.text('ui:quiz.reset.ask'), ...question(() => {
      ask(screen, texts.text('ui:quiz.reset.done'), OK);
      store.saveQuiz(null);
      engine.answer('reset');
    }));
    const button = (id, label, i, more) => ({ id, label: texts.text(label), x: 24 + 190 * i, y: 536, w: 180, h: 46, act: () => engine.answer(id), ...more });
    return {
      name: texts.text('ui:quiz.title'),
      buttons: [
        button('start', 'ui:quiz.start', 0, { start: true }), button('help', 'ui:quiz.help', 1),
        button('reset', 'ui:quiz.reset', 2, { act: reset, disabled: !store.quiz }), button('back', 'ui:quiz.back', 3, { cancel: true }),
      ],
    };
  },
  draw(pen, screen, game) {
    const { data, store, texts } = game;
    pen.fill('#000', 0, 0, STAGE.width, STAGE.height);
    pen.picture('ui_quiz_title', 0, 0, { w: 800, h: 462 });
    const [first, second = ''] = texts.text('ui:quiz.title').split('\n');
    pen.text(first, 20, 14, 356, 48, { size: 32, colour: '#31b4cd', edge: '#fff', weight: 800 });
    pen.text(second, 14, 68, 366, 96, { size: 76, colour: '#ffee9c', edge: '#ff8bac', weight: 800 });
    const level = store.quiz?.level ?? 0;
    pen.text(texts.text('ui:quiz.level', { level: inside(level + 1, 1, data.quiz.levels.length) }), 24, 470, 300, 30, { size: 24, align: 'left', colour: AMBER, weight: 700 });
    pen.text(texts.text('ui:quiz.note'), 24, 502, 752, 24, { size: 15, align: 'left', weight: 400 });
    for (const button of quiztitle.layout(screen, game).buttons) plate(pen, game, button);
    drawDialog(pen, screen, game);
  },
};

// --- Subject ----------------------------------------------------------------------

const quizgenre = {
  pictures: () => ['ds_quiz_result0', 'ui_mark', 'pc_frmslct'],
  layout(screen, { engine, texts }) {
    const { genre, order } = screen.drawn;
    return {
      name: `${texts.text('ui:quiz.genre')}: ${texts.text(`quiz:genre.${genre}`)}. ${texts.text(order ? 'ui:quiz.form.order' : 'ui:quiz.form.choice')}`,
      buttons: [
        { id: 'go', label: texts.text('ui:button.ok'), x: 626, y: 536, w: 150, h: 46, start: true, act: () => engine.answer(true) },
        back(texts, () => engine.answer(false)),
      ],
    };
  },
  draw(pen, screen, game, time) {
    const { texts } = game;
    const { number, level, drawn: { genre, order } } = screen;
    digits(pen, 0.35);
    pen.fill('#000', 0, 120, 800, 340);
    for (const y of [120, 192, 316, 456]) pen.fill(AMBER, 0, y, 800, 4);
    const spinning = time < SPIN && level.genres.length > 1 && !reduceMotion.matches;
    const shown = spinning ? level.genres[Math.floor(time / 6) % level.genres.length] : genre;
    pen.text(texts.text('ui:quiz.level', { level: number + 1 }), 500, 128, 276, 60, { size: 28, align: 'right', colour: AMBER, weight: 700 });
    pen.text(texts.text('ui:quiz.genre'), 24, 128, 460, 60, { size: 28, align: 'left', colour: AMBER, weight: 700 });
    pen.text(texts.text(`quiz:genre.${shown}`), 40, 200, 720, 112, { size: 72, colour: spinning ? '#8a641e' : AMBER, weight: 800 });
    pen.text(texts.text('ui:quiz.form'), 24, 324, 460, 50, { size: 28, align: 'left', colour: AMBER, weight: 700 });
    if (!spinning) pen.text(texts.text(order ? 'ui:quiz.form.order' : 'ui:quiz.form.choice'), 40, 378, 720, 70, { size: 48, colour: AMBER, weight: 800 });
    for (const button of quizgenre.layout(screen, game).buttons) plate(pen, game, button);
    drawDialog(pen, screen, game);
  },
};

// --- Team ---------------------------------------------------------------------------

const quizmembers = {
  pictures: (screen, { data }) => ['ds_quiz_result0', 'ui_mark', 'pc_frmslct', ...Object.values(data.quiz.members).map((member) => member.face)],
  layout(screen, { data, engine, texts }) {
    return {
      name: texts.text('ui:quiz.help.members'),
      buttons: [
        ...Object.keys(data.quiz.members).map((who, i) => ({
          id: who, who, label: nameOf(texts, who), x: 24 + 132 * (i % 4), y: 84 + 162 * Math.floor(i / 4), w: 126, h: 156,
          disabled: !screen.allowed.includes(who) || screen.team.includes(who), look: screen.allowed.includes(who),
          act: () => { screen.team.push(who); engine.answer(who); },
        })),
        back(texts, () => {
          if (screen.team.length) screen.team.pop();
          else engine.answer('back');
        }),
      ],
    };
  },
  draw(pen, screen, game) {
    const { data, texts } = game;
    const { allowed, team, wanted, record, hour } = screen;
    digits(pen);
    pen.fill('#000', 0, 14, 800, 58, 0.85);
    pen.text(texts.text('ui:quiz.members'), 24, 14, 270, 58, { size: 28, align: 'left', colour: AMBER, weight: 700 });
    pen.text(texts.text(coarse.matches ? 'ui:page.look' : 'ui:quiz.help.members'), 306, 16, 474, 54, { size: 18, rows: 2, line: 25, align: 'left' });
    const { buttons } = quizmembers.layout(screen, game);
    for (const button of buttons) {
      const { id, who, x, y, w, h, label } = button;
      if (!who) {
        plate(pen, game, button);
        continue;
      }
      const here = allowed.includes(who);
      const lit = game.over === id && here;
      box(pen, x, y, w, h, lit ? '#fff' : team.includes(who) ? GREEN : here ? AMBER : '#5b4a22');
      face(pen, data.quiz.members[who].face, x + 9, y + 4, 108, here && !team.includes(who) ? 1 : 0.3);
      pen.text(nameRows(label), x + 5, y + 121, w - 10, 32, { size: 16, rows: 2, line: 16, colour: here ? '#fff' : DIM });
    }
    const who = screen.about = allowed.includes(game.over) ? game.over : screen.about ?? allowed[0];
    const { skill } = data.quiz.members[who];
    const { right = 0, wrong = 0 } = record.people[who] ?? {};
    const best = Math.max(...skill);
    box(pen, 566, 84, 210, 318);
    pen.text(nameOf(texts, who), 576, 90, 190, 34, { size: 20, weight: 700 });
    const rows = [
      ['ui:quiz.state', texts.text(`quiz:doing.${doing(data.quiz, who, hour).n}`)], ['ui:quiz.right', String(right)], ['ui:quiz.wrong', String(wrong)],
      ['ui:quiz.strong', skill.flatMap((n, i) => (n === best ? [texts.text(`quiz:genre.${i}`)] : [])).join(' / ')],
    ];
    rows.forEach(([label, value], i) => {
      pen.text(texts.text(label), 578, 128 + 66 * i, 186, 26, { size: 17, align: 'left', colour: AMBER });
      pen.text(value, 578, 152 + 66 * i, 186, 34, { size: 20, align: 'right' });
    });
    range(wanted).forEach((i) => {
      const x = 200 + 192 * i;
      box(pen, x, 420, 184, 108, team[i] ? GREEN : '#8a641e');
      if (team[i]) {
        face(pen, data.quiz.members[team[i]].face, x + 6, 424, 92);
        pen.text(nameRows(nameOf(texts, team[i])), x + 102, 424, 78, 100, { size: 17, rows: 3, line: 22 });
      } else pen.text(texts.text('ui:quiz.members.empty'), x, 420, 184, 108, { size: 24, colour: DIM });
    });
    drawDialog(pen, screen, game);
  },
};

// --- A round ---------------------------------------------------------------------------

const TOPIC = (q) => ({ x: 20 + 262 * (q % 2), y: 146 + 60 * Math.floor(q / 2), w: 254, h: 54 });
const ANSWER = (i) => ({ x: 20, y: 246 + 52 * i, w: 516, h: 47 });

const quizplay = {
  pictures: (screen, { data }) => ['ds_quiz_result0', 'ui_mark', 'pc_frmslct', 'ui_face', ...[7, 8, 9, 10].map((n) => `ds_quiz_play${n}`),
    ...screen.team.map((who) => `ds_quiz_chibi${Object.keys(data.quiz.members).indexOf(who)}`)],
  layout(screen, { engine, texts }) {
    const { drawn: { round, order }, part, question: q, shuffle, row, solved } = screen;
    const leave = back(texts, () => ask(screen, texts.text('ui:quiz.quit.ask'), ...question(() => engine.answer('quit'))), { x: 676, y: 540, w: 104, h: 44 });
    if (part === 'list') {
      return {
        name: texts.text(`quiz:${round}.intro`),
        buttons: [
          ...range(10).map((n) => ({ id: `topic${n}`, n, label: texts.text(`quiz:${round}.${n}.topic`), ...TOPIC(n), disabled: solved[n] !== null, act: () => engine.answer(n) })),
          leave,
        ],
      };
    }
    const put = (choice) => () => { // the same one again takes it, and those after it, out of the row
      if (!order) engine.answer(String(choice));
      else if (row.includes(choice)) row.splice(row.indexOf(choice));
      else row.push(choice);
    };
    return {
      name: texts.text(`quiz:${round}.${q}.q`),
      buttons: [
        ...shuffle.map((choice, i) => ({
          id: `answer${i}`, choice, ...ANSWER(i), start: i === 0, pressed: order ? row.includes(choice) : undefined, act: put(choice),
          label: `${order && row.includes(choice) ? `${row.indexOf(choice) + 1}: ` : ''}${texts.text(`quiz:${round}.${q}.${choice}`)}`,
        })),
        ...(order ? [{ id: 'decide', label: texts.text('ui:button.ok'), x: 556, y: 490, w: 224, h: 44, disabled: row.length < 4, act: () => engine.answer(row.join('')) }] : []),
        { id: 'pass', label: texts.text('ui:quiz.pass'), x: 556, y: 540, w: 112, h: 44, act: () => engine.answer('pass') },
        leave,
      ],
    };
  },
  draw(pen, screen, game) {
    const { data, engine, texts } = game;
    const { drawn: { round, order }, level, team, part, solved, score, turn, speech, banner, left, pose, chosen, row, shuffle } = screen;
    digits(pen, 0.72);
    // The clock.
    pen.fill('#000', 0, 0, 800, 66);
    RAINBOW.forEach((colour, i) => { for (const y of [0, 60]) pen.fill(colour, 160 * i, y, 160, 6); });
    pen.text(texts.text('ui:quiz.time'), 20, 8, 250, 50, { size: 19, rows: 2, line: 24, align: 'left', colour: RED, weight: 700 });
    const short = left < 10 * SECOND;
    pen.text(clock(left), 270, 6, 300, 56, { size: 46, colour: short ? RED : GREEN, weight: 700 });
    pen.text(texts.text('ui:quiz.level', { level: screen.number + 1 }), 590, 8, 190, 50, { size: 22, align: 'right', colour: AMBER });
    // How many are needed.
    const done = solved.filter(Boolean).length;
    box(pen, 20, 74, 516, 62, RED);
    pen.text(`${texts.text('ui:quiz.norma')} ${level.right}`, 30, 78, 130, 26, { size: 19, align: 'left', colour: RED, weight: 700 });
    pen.text(`${texts.text('ui:quiz.remains')} ${Math.max(0, level.right - done)}`, 30, 106, 150, 26, { size: 19, align: 'left', colour: RED, weight: 700 });
    pen.text(`${texts.text('ui:quiz.cleared')} ${done}`, 396, 78, 130, 26, { size: 17, align: 'right', colour: RED });
    range(10).forEach((i) => pen.fill(i < done ? '#39d6ff' : i < level.right ? '#6a6a6a' : '#2a2a2a', 190 + 20 * i, 82, 14, 46));

    const { buttons } = quizplay.layout(screen, game);
    const mine = screen.active && !screen.dialog;
    if (part === 'list') {
      for (const button of buttons.filter(({ n }) => n !== undefined)) {
        const { id, n, x, y, w, h, label } = button;
        const by = solved[n];
        const lit = mine && game.over === id && !by;
        box(pen, x, y, w, h, lit ? '#fff' : by ? '#4a4a4a' : '#d8d8cc', lit ? '#1c4a86' : '#000');
        pen.text(String(n + 1), x + 6, y, 30, h, { size: 18, colour: AMBER });
        pen.text(label, x + 40, y, w - (by ? 142 : 50), h, { size: 21, rows: label.includes(' ') ? 2 : 1, line: 23, align: 'left', colour: by ? DIM : '#fff' });
        if (by) pen.text(nameRows(nameOf(texts, by)), x + w - 98, y, 92, h, { size: 15, rows: 2, line: 17, align: 'right', colour: '#39d6ff' });
      }
      if (!speech) {
        box(pen, 20, 462, 516, 122, AMBER);
        pen.text(texts.text(`quiz:${round}.intro`), 34, 468, 488, 110, { size: 19, rows: 4, line: 26, align: 'left' });
      }
    } else {
      box(pen, 20, 146, 516, 92, AMBER);
      pen.text(texts.text(`quiz:${round}.${screen.question}.q`), 32, 150, 492, 84, { size: 20, rows: 3, line: 27, align: 'left' });
      const place = (choice) => (chosen === null ? row.indexOf(choice) : order ? chosen.indexOf(String(choice)) : -1);
      for (const { id, choice, x, y, w, h } of buttons.filter((button) => button.choice !== undefined)) {
        const picked = order ? place(choice) >= 0 : chosen === String(choice);
        const lit = mine && game.over === id;
        const colour = !picked ? '#000' : banner === 'right' ? '#0f6b2f' : banner === 'wrong' ? '#7a1510' : '#1c4a86';
        box(pen, x, y, w, h, lit ? '#fff' : AMBER, colour);
        if (order) box(pen, x + 6, y + 6, 35, 35, AMBER);
        pen.text(order ? (picked ? String(place(choice) + 1) : '') : String(shuffle.indexOf(choice) + 1), x + 6, y + 6, 35, 35, { size: 20, colour: AMBER, weight: 700 });
        pen.text(texts.text(`quiz:${round}.${screen.question}.${choice}`), x + 52, y, w - 62, h, { size: 21, align: 'left' });
      }
    }
    if (screen.active || screen.dialog) for (const button of buttons.filter(({ n, choice }) => n === undefined && choice === undefined)) plate(pen, game, button);

    // Who answers now, and how everyone stands.
    [YOU, ...team].forEach((who, i) => {
      const y = 74 + 103 * i;
      const now = i === turn;
      box(pen, 556, y, 224, 98, now ? YELLOW : '#5b4a22', now ? '#2b1c00' : '#000');
      if (who === YOU) pen.text('?', 562, y + 4, 90, 90, { size: 54, colour: now ? YELLOW : DIM, weight: 800 });
      else figure(pen, data, who, pose[who] ?? 0, 560, y + 8, 94);
      pen.text(nameRows(nameOf(texts, who)), 656, y + 8, 118, 40, { size: 17, rows: 2, line: 20 });
      pen.text(`○ ${score[who].right}`, 656, y + 54, 58, 34, { size: 19, colour: GREEN });
      pen.text(`× ${score[who].wrong}`, 716, y + 54, 58, 34, { size: 19, colour: '#ff8a70' });
    });
    if (speech) {
      box(pen, 20, 456, 516, 132, '#fff');
      face(pen, speech.face, 26, 460, 114);
      pen.text(nameOf(texts, speech.who), 152, 460, 374, 26, { size: 17, align: 'left', colour: AMBER });
      pen.text(texts.text(`quiz:line.${speech.line}`), 152, 488, 374, 94, { size: 20, rows: 4, line: 24, align: 'left', valign: 'top' });
    }
    if (banner) {
      const colour = { right: '#39d6ff', wrong: RED, pass: YELLOW, clear: GREEN, time_up: RED }[banner];
      const [x, y, w, h] = ['clear', 'time_up'].includes(banner) ? [0, 240, 800, 120] : [20, 462, 516, 122]; // the answer stays in sight
      if (!speech) {
        box(pen, x, y, w, h, colour);
        pen.text(texts.text(`ui:quiz.banner.${banner}`), x + 20, y, w - 40, h, { size: 60, colour, weight: 800 });
      }
    }
    drawDialog(pen, screen, game);
    const opened = engine.frame - screen.gate;
    if (opened < GATE && !reduceMotion.matches) pen.picture(`ds_quiz_play${7 + Math.floor((opened / GATE) * 4)}`, 0, 0, { w: 800, h: 600 });
  },
};

// --- Result ------------------------------------------------------------------------------

/** `won`: true, false when time ran out, null when the player left. */
const outcome = (texts, { won }) => (won === null ? '' : texts.text(won ? 'ui:quiz.banner.clear' : 'ui:quiz.banner.time_up'));

const quizresult = {
  pictures: () => ['ds_quiz_result0', 'ui_mark', 'pc_frmslct'],
  layout: (screen, { engine, texts }) => ({
    name: [texts.text('ui:quiz.result'), outcome(texts, screen)].filter(Boolean).join('. '),
    buttons: [{ id: 'ok', label: texts.text('ui:button.ok'), x: 325, y: 536, w: 150, h: 46, start: true, cancel: true, act: () => engine.answer(true) }],
  }),
  draw(pen, screen, game) {
    const { data, texts } = game;
    const { won, left, score, before, team } = screen;
    digits(pen);
    pen.fill('#000', 0, 16, 800, 120, 0.85);
    pen.text(texts.text('ui:quiz.result'), 24, 20, 460, 60, { size: 46, align: 'left', colour: AMBER, weight: 800 });
    pen.text(outcome(texts, screen), 24, 84, 460, 44, { size: 28, align: 'left', colour: won ? GREEN : RED, weight: 700 });
    box(pen, 520, 30, 256, 92);
    pen.text(texts.text('ui:quiz.rest'), 532, 34, 232, 32, { size: 20, colour: AMBER });
    pen.text(clock(left), 532, 66, 232, 52, { size: 38, colour: won ? GREEN : RED, weight: 700 });
    const people = [YOU, ...team];
    const w = 184;
    const from = (800 - people.length * w - (people.length - 1) * 8) / 2;
    people.forEach((who, i) => {
      const x = from + i * (w + 8);
      box(pen, x, 152, w, 366);
      if (who === YOU) pen.text('?', x, 160, w, 120, { size: 72, colour: AMBER, weight: 800 });
      else figure(pen, data, who, won ? 1 : 2, x + (w - 140) / 2, 160, 140);
      pen.text(nameRows(nameOf(texts, who)), x + 8, 288, w - 16, 44, { size: 19, rows: 2, line: 21, weight: 700 });
      const { right = 0, wrong = 0 } = before[who] ?? {};
      const now = score[who];
      [['ui:quiz.now', now.right, now.wrong], ['ui:quiz.total', right + now.right, wrong + now.wrong]].forEach(([label, good, bad], k) => {
        const y = 340 + 88 * k;
        pen.fill(AMBER, x + 12, y, w - 24, 1);
        pen.text(texts.text(label), x + 12, y + 6, w - 24, 26, { size: 16, colour: AMBER });
        pen.text(`${texts.text('ui:quiz.right')} ${good}`, x + 8, y + 32, w - 16, 24, { size: 18, colour: GREEN });
        pen.text(`${texts.text('ui:quiz.wrong')} ${bad}`, x + 8, y + 56, w - 16, 24, { size: 18, colour: '#ff8a70' });
      });
    });
    for (const button of quizresult.layout(screen, game).buttons) plate(pen, game, button);
    drawDialog(pen, screen, game);
  },
};

export const quizScreens = { quiztitle, quizgenre, quizmembers, quizplay, quizresult };
