// Opens the built game in a real browser, goes through all its menus by their buttons, and reports errors of the page,
// texts that do not fit, and buttons that lie over each other or do not light up. A picture of each screen goes to work/screens/.
//   node tools/check_page.mjs [chrome|webkit] [phone] [language, such as ja] [WIDTHxHEIGHT] [names…]
// With "phone" all of it is on a touch screen, where some buttons are larger. The walks touch and upright always are.
// It needs Playwright (npx playwright-core once is enough) and the game served at http://localhost:8123 or $GAME.

import { mkdirSync } from 'node:fs';
import { address, browser } from './browser.mjs';

const words = process.argv.slice(2);
const kind = words.includes('webkit') ? 'webkit' : 'chrome';
const language = words.find((word) => /^[a-z]{2}$/.test(word)) ?? 'ja';
const [width, height] = (words.find((word) => /^\d+x\d+$/.test(word)) ?? '800x600').split('x').map(Number);
const only = words.filter((word) => !['chrome', 'webkit', 'phone', language].includes(word) && !/^\d+x\d+$/.test(word));
const folder = new URL(`../work/screens/${kind}${words.includes('phone') ? '-phone' : ''}-${language}-${width}x${height}/`, import.meta.url);
mkdirSync(folder, { recursive: true });

/** What the page gets to help the check: everything is done by the ids of the buttons, so it works in every language. */
async function helpers() {
  const [main, { layout }, { Pen }, { neighbour }] = await Promise.all(['main', 'screens', 'pen', 'controls'].map((name) => import(`/js/${name}.js`)));
  const { engine, store, stage } = main;
  const rest = (ms) => new Promise((done) => { setTimeout(done, ms); });
  const small = new Map();
  const cut = new Set();
  const { typeset, text } = Pen.prototype;
  let drawing = false; // a text may also be set only to measure it
  Pen.prototype.text = function drawn(...how) { drawing = true; try { text.apply(this, how); } finally { drawing = false; } };
  Pen.prototype.typeset = function measured(string, how) {
    const set = typeset.call(this, string, how);
    if (!drawing) return set;
    const size = how.size * set.scale;
    if (size < 11 && how.size >= 11) small.set(string, Math.round(size * 10) / 10);
    if (set.lines.length > Math.max(how.rows ?? 1, 1) / (how.tight ? set.scale : 1) + 0.01) cut.add(string);
    this.ctx.font = set.font;
    if ((how.rows ?? 1) === 1 && this.ctx.measureText(set.lines[0]).width > how.w * 1.02) cut.add(string);
    return set;
  };
  const buttons = () => layout(engine.screen, stage.game).buttons;
  const lit = new Set(); // buttons that were seen to light up
  const copy = Object.assign(document.createElement('canvas'), { width: 800, height: 600 }).getContext('2d', { willReadFrequently: true });
  /** There is no ring around the button the keyboard is on, so the drawing has to show which one it is. */
  function unlit() {
    const { screen } = engine;
    const { game } = stage;
    const todo = screen ? buttons().filter(({ id, disabled, scene, entry, unseen }) => (!disabled || scene || entry) && !unseen && !lit.has(`${screen.kind}.${id}`)) : [];
    if (!todo.length) return [];
    const [over, before] = [game.over, { ...screen }];
    const look = ({ id, x, y, w, h }, on) => {
      game.over = on ? id : null;
      stage.draw(engine);
      copy.drawImage(stage.canvas, 0, 0, 800, 600);
      return new Uint32Array(copy.getImageData(...[x, y, w, h].map(Math.round)).data.buffer);
    };
    const dark = todo.filter((button) => {
      const plain = look(button, false);
      const changed = look(button, true).reduce((n, pixel, i) => n + (pixel !== plain[i]), 0);
      if (changed < Math.min(plain.length / 50, 1000)) return true; // the two girls fill half the stage each, and only the name changes
      lit.add(`${screen.kind}.${button.id}`);
      return false;
    });
    for (const key of Object.keys(screen)) if (!(key in before)) delete screen[key]; // some menus note what was lit
    Object.assign(screen, before);
    game.over = over;
    return dark.map(({ label }) => `${label} does not light up`);
  }
  const check = {
    small, cut, engine, store, rest,
    redraw: () => { stage.ctx.forget(); stage.draw(engine); },
    player: stage.game.player,
    layout: () => layout(engine.screen, stage.game),
    kind: () => engine.screen?.kind ?? null,
    ids: () => (engine.screen ? buttons().filter(({ disabled }) => !disabled).map(({ id }) => id) : []),
    /** Go on, faster than the clock, until a menu is open. */
    async on(stop, ms = 30000) {
      const until = performance.now() + ms;
      while (performance.now() < until) {
        if (stop?.()) return 'stopped';
        if (engine.screen && !stop) return check.kind();
        for (let i = 0; i < 60 && !engine.screen; i++) {
          if (stop?.()) return 'stopped';
          if (i % 6 === 0) engine.press();
          engine.tick();
        }
        await rest(0);
      }
      throw new Error(`Nothing came after ${engine.script}:${engine.line}`);
    },
    async push(...wanted) {
      for (const id of wanted) {
        await rest(60); // the page builds its buttons with the next frame
        const find = () => (engine.screen ? buttons().findIndex((button) => button.id === id) : -1);
        for (let i = 0; i < 100 && find() < 0; i++) await rest(30); // a menu may still be waiting for its pictures
        if (find() < 0) throw new Error(`no button ${id} in ${check.kind()}: ${check.ids().join(' ')}`);
        await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }); // now its button is there
        const { look } = buttons()[find()];
        const button = document.querySelectorAll('#menu > button')[find()];
        button.click();
        if (look && stage.game.over === id) button.click(); // the first tap of a finger only tells about it
        await rest(60);
        for (let i = 0; i < 100 && engine.screen?.active && engine.screen.answer !== undefined; i++) await rest(30); // a busy computer may take longer to hear it
      }
      return check.kind();
    },
    /** A game of one's own making. */
    async game(girl, { date, ...change } = {}) {
      const state = engine.newState(girl);
      Object.assign(state, change);
      if (date) state.setDate(...date);
      state.updateBonus();
      store.save(0, state);
      engine.start('title', 'main');
      await check.on();
      await check.push('load', 'slot0', 'dialog0');
      return check.on();
    },
    /** Buttons over each other, out of the stage, smaller than a finger on a phone or not lit when chosen. */
    boxes() {
      const list = [...document.querySelectorAll('#menu > *')].map((element) => [element.getAttribute('aria-label') ?? element.id, element.getBoundingClientRect()]);
      const stageBox = document.querySelector('#screen').getBoundingClientRect();
      const faults = [];
      list.forEach(([name, a], i) => {
        if (!name) faults.push('a control without a name');
        if (a.left < stageBox.left - 1 || a.right > stageBox.right + 1 || a.top < stageBox.top - 1 || a.bottom > stageBox.bottom + 1) faults.push(`${name} leaves the stage`);
        for (const [other, b] of list.slice(i + 1)) {
          if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) faults.push(`${name} lies over ${other}`);
        }
      });
      // Whoever plays by keyboard must get to every control with the arrow keys.
      const boxes = [...document.querySelectorAll('#menu > :is(button:not([aria-disabled]), select, input[type="range"])')].map((element) => Object.assign(element.getBoundingClientRect(), { element }));
      if (boxes.length) {
        const reached = new Set([boxes.find(({ element }) => element === document.activeElement) ?? boxes[0]]);
        for (const box of reached) for (const way of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const next = neighbour(box, boxes, way); if (next) reached.add(next); }
        boxes.filter((box) => !reached.has(box)).forEach(({ element }) => faults.push(`${element.getAttribute('aria-label')} is out of reach of the arrow keys`));
      }
      faults.push(...unlit());
      const { outlineStyle, outlineColor } = getComputedStyle(document.activeElement);
      if (document.activeElement.matches(':focus-visible') && outlineStyle !== 'none' && outlineColor !== 'rgba(0, 0, 0, 0)') faults.push(`a ring around ${document.activeElement.getAttribute('aria-label')}`);
      const { scrollWidth, clientWidth } = document.documentElement;
      if (scrollWidth > clientWidth) faults.push(`the page is ${scrollWidth - clientWidth} px too wide`);
      return { faults, smallest: list.length ? Math.round(Math.min(...list.flatMap(([, { width: w, height: h }]) => [w, h]))) : null };
    },
  };
  globalThis.check = check;
}

const ALL = { gold: 123456, items: [77, 87, 24], stats: Array.from({ length: 24 }, (_, n) => (n < 12 ? 120 + 25 * n : n === 12 ? 10 : 150)) };

/** Each check: what it does, with `run` for code in the page and `shot` for a picture. */
const CHECKS = {
  async title({ run, shot }) {
    await run(() => check.on());
    await shot('title');
    await run(() => check.push('new'));
    await shot('girls');
    await run(() => check.push('back', 'option'));
    await shot('options');
    await run(() => check.push('group.version', 'script.ds', 'cap.999', 'script.ps2', 'cap.500', 'back', 'group.battle', 'battle.ds', 'battle.ps2', 'back', 'group.saves', 'import'));
    await shot('options_question');
    await run(() => check.push('dialog1', 'back', 'exit', 'load'));
    await shot('load_empty');
    await run(() => check.push('exit'));
  },
  async album({ run, shot }) {
    await run(async () => {
      for (const entries of Object.values(check.engine.data.album)) for (const { picture } of entries) if (picture) check.store.see(picture);
      await check.on();
      await check.push('album', 'album');
    });
    for (let i = 0; i < 5; i++) {
      await run((n) => check.push(`section${n}`), i);
      await shot(`album_${i}`, 900);
    }
    await run(() => check.push('section1', 'next', 'picture2'));
    await shot('album_picture', 700);
    await run(async () => { await check.push('replay'); await check.on(() => check.engine.view.window.open && check.engine.view.window.shown > 5); });
    await shot('album_replay', 700);
    const back = await run(async () => { for (let i = 0; i < 60 && check.kind() !== 'album'; i++) { await check.on(); if (check.kind() !== 'album') await check.push(check.ids()[0]); } return check.kind(); });
    if (back !== 'album') throw new Error(`The replay came back to ${back}`);
  },
  async room({ run, shot }) {
    await run(async (all) => { await check.on(); await check.game('rei', all); }, ALL);
    await shot('room', 600);
    await run(() => check.push('system'));
    await shot('room_system');
    await run(async () => { await check.push('save'); await check.on(); });
    await shot('save');
    await run(() => check.push('slot3'));
    await shot('save_question');
    await run(async () => { await check.push('dialog0', 'dialog0'); await check.on(); await check.push('schedule'); await check.on(); });
    await shot('schedule', 700);
    await run(async () => { await check.push('exit'); await check.on(); await check.push('status'); await check.rest(300); });
    await shot('status');
    await run(async () => { check.engine.press(); await check.on(); await check.push('goods'); await check.on(); });
    await shot('goods', 500);
    await run(async () => { await check.push('exit'); await check.on(); await check.push('costume'); await check.on(); });
    await shot('costume', 500);
  },
  async asuka({ run, shot }) {
    await run(async (all) => { await check.on(); await check.game('asuka', { ...all, date: [7, 2] }); }, ALL);
    await shot('asuka_room', 600);
    await run(async () => { await check.push('schedule'); await check.on(); });
    await shot('asuka_schedule', 700);
    await run(async () => { await check.push('exit'); await check.on(); await check.push('talk'); await check.on(() => check.engine.view.window.shown > 6); });
    await shot('asuka_talk', 500);
  },
  async town({ run, shot }) {
    await run(async (all) => { await check.on(); await check.game('rei', { ...all, date: [4, 9] }); await check.push('town'); await check.on(); }, ALL);
    for (let i = 0; i < 20 && (await run(() => check.kind())) !== 'town'; i++) await run(async () => { await check.push(check.ids()[0]); await check.on(); });
    await shot('town', 600);
    for (const place of [0, 1, 2, 3, 4, 5, 6, 9]) {
      const now = await run(async (n) => {
        await check.push(`place${n}`);
        for (let i = 0; i < 12; i++) { await check.on(); if (['items', 'town', 'commands'].includes(check.kind())) break; await check.push(check.ids()[0]); }
        return check.kind();
      }, place);
      if (now !== 'items') { say(`place ${place} opened ${now}`); if (now !== 'town') break; continue; }
      await shot(`shop_${place}`, 500);
      await run(async () => { await check.push('exit'); for (let i = 0; i < 12; i++) { await check.on(); if (['town', 'commands'].includes(check.kind())) break; await check.push(check.ids()[0]); } });
      if ((await run(() => check.kind())) !== 'town') { say(`after shop ${place}: ${await run(() => check.kind())}`); break; }
    }
    // The comic market is only there on August 13 and December 31, for those who own its catalogue.
    await run(async (all) => { check.engine.start('title', 'main'); await check.on(); await check.game('rei', { ...all, items: [40], date: [8, 13] }); await check.push('town'); await check.on(); }, ALL);
    for (let i = 0; i < 20 && !(await run(() => check.kind() === 'town')); i++) await run(async () => { await check.push(check.ids()[0]); await check.on(); });
    await shot('town_market', 600);
    await run(async () => { await check.push('place8'); for (let i = 0; i < 30 && check.kind() !== 'items'; i++) { await check.on(); if (check.kind() !== 'items') await check.push(check.ids()[0]); } });
    await shot('shop_8', 500);
  },
  async talk({ run, shot, page }) {
    await run(async (all) => {
      await check.on(); await check.game('rei', all);
      const { engine } = check;
      engine.start('aya', 'sa_ment');
    }, ALL);
    let seen = 0;
    for (let i = 0; i < 14 && seen < 3; i++) {
      const now = await run(() => check.on());
      if (now === 'word') {
        await page.fill('#menu input', 'ペンペン');
        await shot('word');
        await run(() => check.push('ok'));
        seen++;
      } else if (now === 'choice') {
        await shot(`choice_${seen}`);
        await run(() => check.push(check.ids()[0]));
        seen++;
      } else if (now === 'commands') break;
      else await run(() => check.push(check.ids()[0]));
    }
  },
  async battle({ run, shot }) {
    for (const view of ['ps2', 'ds']) {
      await run((v) => { check.store.setOption('battle', v); check.store.setOption('movies', false); return check.on(); }, view);
      await run(() => { const { engine } = check; engine.state = engine.newState('rei'); engine.start('aya', 'scr_ea012'); });
      await run(() => check.on(() => check.engine.view.status.size > 0 && check.engine.view.objects.size > 2));
      await shot(`battle_${view}`, 900);
      await run(() => { check.engine.start('title', 'main'); });
    }
  },
  async ending({ run, shot }) {
    await run(async () => { await check.on(); const { engine } = check; engine.state = engine.newState('rei'); engine.start('aya', 'scr_da11'); await check.on(() => engine.view.window.shown > 6); });
    await shot('ending', 800);
    await run(async () => { const { engine } = check; engine.start('aya', 'staffroll'); for (let i = 0; i < 500; i++) engine.tick(); await check.rest(500); });
    await shot('staff', 500);
  },
  async quiz({ run, shot }) {
    await run(async () => { await check.on(); await check.push('quiz'); await check.on(); });
    await shot('quiz_title');
    await run(() => check.push('help'));
    await run(() => check.on());
    await shot('quiz_help');
    await run(async () => {
      check.store.save(0, check.engine.newState('rei'));
      check.store.saveQuiz({ level: 40, cleared: 41, failed: 7, left: 900, people: { player: { played: 48, passed: 12, right: 130, wrong: 44 }, asuka: { played: 20, passed: 0, right: 61, wrong: 13 } } });
      check.engine.start('title', 'main');
      await check.on(); await check.push('quiz'); await check.on(); await check.push('start'); await check.on();
    });
    await shot('quiz_genre', 1600);
    await run(async () => { await check.push('go'); await check.on(); });
    await shot('quiz_members');
    const three = await run(async () => {
      const { engine } = check;
      while (engine.screen?.kind === 'quizmembers' && !engine.screen.dialog) { await check.push(check.ids()[0]); await check.on(); }
      return engine.screen.team;
    });
    await shot('quiz_members_full');
    await run(async () => { await check.push('dialog0'); await check.rest(900); await check.on(); });
    say(`team ${three.join(' ')}`);
    await shot('quiz_list', 900);
    await run(async () => { await check.push(check.ids()[0]); await check.on(); });
    await shot('quiz_question');
    await run(async () => {
      const { engine } = check;
      engine.screen.drawn = { genre: 1, round: 10, order: true };
      engine.screen.question = 3;
      await check.push('answer2', 'answer0');
    });
    await shot('quiz_order');
    await run(async () => { await check.push('back'); });
    await shot('quiz_leave');
    await run(async () => { await check.push('dialog0'); await check.on(); });
    await shot('quiz_result');
    await run(async () => { await check.push('ok'); await check.on(); });
    await shot('quiz_again');
  },
};

/** For the walks through a scene: real keys, and waiting for what they do. */
const story = ({ run, page }) => ({
  async key(...names) { for (const name of names) { await page.keyboard.press(name); await page.waitForTimeout(150); } },
  wait: (what, good, more) => page.waitForFunction(good, more, { timeout: 15000 }).catch(async () => {
    throw new Error(`${what}: ${await run(() => `${check.kind()} at ${check.engine.script}:${check.engine.line}, ${check.engine.paused ? 'held' : 'running'}`)}`);
  }),
  scene: (name) => run(async (script) => {
    const { engine } = check;
    await check.on();
    engine.state = engine.newState('rei');
    engine.start('aya', script);
    await check.on(() => engine.view.window.shown > 3);
  }, name),
});

Object.assign(CHECKS, {
  /** Days that are already decided, and a day on which she is ill. */
  async days({ run, shot }) {
    await run(async () => {
      await check.on();
      const state = check.engine.newState('rei');
      const { sick } = check.engine.data.rules;
      state.stats[sick.stat] = state.stats[sick.over] + 60;
      state.plan(2, 8, true);
      state.plan(4, 11, true);
      Object.assign(state, { gold: 5000 });
      state.updateBonus();
      check.store.save(0, state);
      check.engine.start('title', 'main');
      await check.on();
      await check.push('load', 'slot0', 'dialog0');
      await check.on();
    });
    await shot('days_ill', 600);
    await run(async () => { await check.push('schedule'); await check.on(); });
    await shot('days_locked', 700);
    const locked = await run(() => check.engine.screen.days.filter(({ locked: fixed }) => fixed).length);
    if (locked !== 2) throw new Error(`${locked} days are decided, not 2`);
  },
  /** Only the keyboard: from the title into the options, a new game, her room and back. */
  async keys({ run, shot, page }) {
    const ready = async () => { // the next drawn frame gives a menu its buttons and its focus
      await run(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
      await page.waitForFunction(() => document.activeElement.closest('#menu'));
    };
    await run(() => check.on());
    await ready();
    const at = () => run(() => [check.kind(), document.activeElement.getAttribute('aria-label')]);
    const key = async (...names) => { for (const name of names) { await page.keyboard.press(name); await page.waitForTimeout(130); } };
    const expect = async (what, good) => { const now = await at(); if (!good(now)) throw new Error(`${what}: ${now.join(', ')}`); };
    const label = (id) => run((name) => check.engine.texts.text(name), id);
    const [option, goods, schedule] = [await label('ui:title.option'), await label('ui:menu.goods'), await label('ui:menu.schedule')];
    const lit = () => run(async () => (await import('/js/main.js')).stage.game.over);
    const dark = async (what) => { const id = await lit(); if (id !== null) throw new Error(`${what}: ${id} is lit up`); };
    await dark('a menu just opened');
    await key('Shift', 'a');
    await dark('keys that do not move');
    for (const name of ['Enter', 'Space']) { // the first key only shows where the keyboard is
      await key(name);
      await expect(`${name} on a menu without light`, ([now]) => now === 'title');
      if (await lit() !== 'new') throw new Error(`${name} lit up ${await lit()}`);
      await page.mouse.move(5, name === 'Enter' ? 5 : 9);
      await page.waitForTimeout(60);
      await dark('the mouse moved beside the buttons');
    }
    // The mouse rests on one button and the keyboard is on another: a key presses neither, it shows where the keyboard is.
    const start = await label('ui:title.new');
    const rest = async () => {
      const { x, y } = await run((name) => {
        const { left, top, width, height } = [...document.querySelectorAll('#menu > button')].find((button) => button.getAttribute('aria-label') === name).getBoundingClientRect();
        return { x: left + width / 2, y: top + height / 2 };
      }, option);
      await page.mouse.move(x, y);
      await page.waitForTimeout(60);
      if (await lit() !== 'option') throw new Error(`the mouse on the options lit up ${await lit()}`);
    };
    const away = async (to) => {
      await page.mouse.move(5, to);
      await page.waitForTimeout(60);
      await dark('the mouse moved beside the buttons');
    };
    for (const name of ['Enter', 'Space']) {
      await rest();
      await key(name);
      await expect(`${name} with the mouse on another button`, ([now, on]) => now === 'title' && on === start);
      if (await lit() !== 'new') throw new Error(`${name} with the mouse on another button lit up ${await lit()}`);
      await away(name === 'Enter' ? 13 : 17);
    }
    await rest();
    await key(kind === 'webkit' ? 'Alt+Tab' : 'Tab'); // it takes the light with it, as the arrows do
    await expect('Tab with the mouse on another button', ([now, on]) => now === 'title' && on !== start && on !== option);
    if (await lit() !== 'load') throw new Error(`Tab with the mouse on another button lit up ${await lit()}`);
    await key(kind === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab');
    await away(21);
    await key('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown');
    await expect('down to the options', ([, name]) => name === option);
    await shot('keys_title');
    await key('Enter');
    await run(() => check.on());
    await ready();
    await expect('Enter', ([now]) => now === 'options');
    const [volume, sound] = [await label('ui:page.volume'), await label('ui:option.group.sound')];
    const loud = () => run(() => Math.round(100 * check.store.options.volume));
    await key('Enter');
    await expect('Enter on the sound', ([, name]) => name === volume);
    await key('ArrowLeft', 'ArrowLeft', 'ArrowUp');
    if ((await loud()) !== 90) throw new Error(`twice to the left and up: ${await loud()} %`);
    await shot('keys_volume');
    await key('ArrowDown');
    await expect('down from the volume', ([, name]) => name !== volume);
    await key('Escape');
    await expect('Escape from the sound', ([now, name]) => now === 'options' && name.startsWith(sound));
    await key('ArrowDown', 'Enter', 'ArrowDown');
    await expect('down from the languages', ([, name]) => name && name !== volume);
    if ((await run(() => check.engine.texts.language().id)) !== language) throw new Error('the arrow keys changed the language');
    await key('Escape', 'Escape');
    await run(() => check.on());
    await expect('Escape', ([now]) => now === 'title');
    await run(async () => { await check.game('rei', {}); });
    await ready();
    await expect('her room', ([now, name]) => now === 'commands' && name === schedule);
    await key('ArrowUp');
    await expect('up', ([, name]) => name === goods);
    await key('Space');
    await run(() => check.on());
    await ready();
    await expect('Space', ([now]) => now === 'items');
    await key('Escape');
    await run(() => check.on());
    await expect('Escape', ([now]) => now === 'commands');
    await ready();
    await key(kind === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab'); // Safari only stops at buttons with the option key
    await expect('back with Tab', ([, name]) => name && name !== schedule);
    await run(async () => { await check.push('goods'); await check.on(); });
    await ready();
    const { x, y } = await page.locator('#screen').boundingBox();
    await page.mouse.click(x + 5, y + 5, { button: 'right' });
    await page.waitForTimeout(200);
    await run(() => check.on());
    await expect('a right click', ([now]) => now === 'commands');
  },
  /** Every setting is in one of the groups, once; the flowchart and the music player have theirs on their own pages. The volume by mouse and after a reload, full screen, and the way back in the game. */
  async settings({ run, shot, page }) {
    await run(async () => { await check.on(); await check.push('option'); });
    await shot('settings');
    const groups = (await run(() => check.ids())).filter((id) => id.startsWith('group.'));
    const found = [];
    for (const group of groups) {
      await run((id) => check.push(id), group);
      await shot(`settings_${group.slice(6)}`);
      found.push(...await run(() => { const { fields, buttons } = check.layout(); return [...fields, ...buttons].map(({ id }) => id).filter((id) => id !== 'back'); }));
      await run(() => check.push('back'));
    }
    const wanted = await run(async () => {
      const { OPTIONS } = await import('/js/store.js');
      return ['volume', 'language', 'export', 'import', ...(document.fullscreenEnabled ? ['fullscreen.true', 'fullscreen.false'] : []),
        ...Object.entries(OPTIONS).filter(([name]) => !['reveal', 'repeat'].includes(name)).flatMap(([name, values]) => values.map((value) => `${name}.${value}`))];
    });
    if (found.toSorted().join() !== wanted.toSorted().join()) throw new Error(`the settings are ${found.join(' ')}, not ${wanted.join(' ')}`);

    const box = (id) => run((name) => {
      const { fields, buttons } = check.layout();
      const { x, y, width: w, height: h } = document.querySelector('#menu').children[[...fields, ...buttons].findIndex((one) => one.id === name)].getBoundingClientRect();
      return { x, y, w, h };
    }, id);
    const click = async (id, share = 0.5) => { const { x, y, w, h } = await box(id); await page.mouse.click(x + w * share, y + h / 2); await page.waitForTimeout(150); };
    await run(() => check.push('group.sound'));
    for (const share of [0.02, 0.3, 0.98]) {
      await click('volume', share);
      const [value, handle] = await run(() => { const { volume } = check.store.options; const { x, w } = check.layout().fields[0]; return [volume, (24 / 2 + (w - 24) * volume) / w]; });
      if (Math.abs(handle - share) > 0.04) throw new Error(`a click at ${share} of the slider set ${value}, where the handle is drawn at ${handle.toFixed(2)}`);
    }
    await click('volume', 0.3);
    await shot('settings_volume');
    const kept = await run(() => check.store.options.volume);

    await run(() => check.push('back', 'group.language'));
    if (await run(() => document.fullscreenEnabled)) {
      const state = () => run(() => [Boolean(document.fullscreenElement), ...check.layout().buttons.slice(0, 2).map(({ pressed }) => pressed)].join());
      const wait = async (good) => { for (let i = 0; i < 40 && (await state()) !== good; i++) await page.waitForTimeout(50); if ((await state()) !== good) throw new Error(`full screen: ${await state()}, not ${good}`); };
      if (await run(() => matchMedia('(pointer: coarse)').matches)) { // Start has filled the screen of a phone
        await wait('true,true,false');
        await click('fullscreen.false');
      }
      await wait('false,false,true');
      await click('fullscreen.true');
      await wait('true,true,false');
      await run(() => document.exitFullscreen()); // as the browser does for Esc
      await wait('false,false,true');
    }

    await page.reload();
    await page.click('#begin');
    await run(helpers);
    if ((await run(() => check.store.options.volume)) !== kept) throw new Error('the volume was not kept');
    await run(async (all) => { await check.on(); await check.game('rei', all); await check.push('system', 'option'); await check.on(); await check.push('group.battle'); }, ALL);
    await shot('settings_in_game');
    const { x, y } = await page.locator('#screen').boundingBox();
    const way = [];
    for (let i = 0; i < 2; i++) {
      await page.mouse.click(x + 5, y + 5, { button: 'right' });
      await page.waitForTimeout(200);
      way.push(await run(async () => { await check.on(); return check.engine.screen.group ?? check.kind(); }));
    }
    if (way.join() !== 'options,commands') throw new Error(`two right clicks: ${way}`);
  },
  /** Esc over a scene, a choice, her room and a scene of the album; every way out of the pause menu. */
  async pause({ run, shot, page }) {
    const { key, wait, scene } = story({ run, page });
    const now = () => run(() => { const { engine } = check; return [engine.frame, engine.script, engine.line, engine.view.window.text, engine.view.window.shown].join('|'); });
    const heard = () => run(() => check.engine.sound.playing('voice') ?? null);
    await run(() => check.on());
    await key('Escape');
    await wait('no pause at the title', () => check.kind() === 'title' && !check.engine.paused);

    await scene('scr_ea003');
    await run(async () => { // a voice that is still speaking
      const { engine } = check;
      const id = Object.keys(await (await fetch('/assets/manifest.json')).json()).find((name) => /^voice\d+$/.test(name));
      engine.assets.want([id]);
      for (let i = 0; i < 200 && !engine.assets.ready(id); i++) await check.rest(30);
      engine.sound.play('voice', id);
    });
    const voice = await heard();
    await key('Escape');
    await wait('Escape', () => check.kind() === 'pause' && document.activeElement.closest('#menu'));
    if (await heard()) throw new Error('the voice speaks on in the pause');
    await shot('pause');
    const held = await now();
    await page.waitForTimeout(400);
    if ((await now()) !== held) throw new Error('the scene goes on in the pause');
    await key('Escape');
    await wait('Escape from the pause', () => !check.engine.paused && document.activeElement.id === 'next');
    if (!voice || (await heard()) !== voice) throw new Error(`the voice ${voice} came back as ${await heard()}`);

    const box = await page.locator('#screen').boundingBox();
    const right = () => page.mouse.click(box.x + 5, box.y + 5, { button: 'right' });
    await right();
    await wait('a right click', () => check.kind() === 'pause');
    await right();
    await wait('a second right click', () => !check.engine.paused);

    await run(async () => { await check.on(); });
    await wait('a choice', () => check.kind() === 'choice');
    await key('Escape');
    await wait('Escape over a choice', () => check.kind() === 'pause' && document.activeElement.closest('#menu'));
    await shot('pause_choice');
    await key('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter'); // the first only lights a button up
    await wait('the settings', () => check.kind() === 'options');
    await key('Escape');
    await wait('back from the settings', () => check.kind() === 'pause');
    await run(() => check.push('load'));
    await wait('the saved games', () => check.kind() === 'load');
    await key('Escape');
    await wait('back from the saved games', () => check.kind() === 'pause');
    // The log opens at the line on the stage, and leads back to the first one.
    const logged = () => run(() => { const { pages, page = pages.length - 1 } = check.engine.screen; return { page, last: pages.length - 1, texts: pages[page].map(({ text }) => text) }; });
    await run(() => { const { log } = check.engine; log.unshift(...log, ...log); }); // more than one page in every language
    await run(() => check.push('log'));
    await wait('the log', () => check.kind() === 'log' && check.engine.screen.pages);
    await shot('log');
    const newest = await logged();
    const said = await run(() => check.engine.log.map(({ text }) => text));
    if (newest.last < 1 || newest.page !== newest.last || newest.texts.at(-1) !== said.at(-1)) throw new Error(`the log opens at page ${newest.page} of ${newest.last}: ${newest.texts.at(-1)}`);
    await run(async () => { while (check.ids().includes('previous')) await check.push('previous'); });
    await shot('log_first');
    const oldest = await logged();
    if (oldest.page !== 0 || oldest.texts[0] !== said[0]) throw new Error(`the log begins with ${oldest.texts[0]}`);
    await key('Escape');
    await wait('back from the log', () => check.kind() === 'pause');

    // The picture alone: nothing of the text, the portraits or the menus. A click, Enter and Escape lead back.
    const drawn = () => run(() => { // what is written on the canvas
      const { prototype } = CanvasRenderingContext2D;
      const { fillText } = prototype;
      const words = [];
      prototype.fillText = function noted(...how) { words.push(how[0]); return fillText.apply(this, how); };
      check.redraw();
      prototype.fillText = fillText;
      return words;
    });
    if (!(await drawn()).length) throw new Error('the pause menu is not drawn');
    for (const [way, act] of [['a click', () => page.mouse.click(box.x + 200, box.y + 200)], ['Enter', () => key('Enter')], ['Escape', () => key('Escape')]]) {
      await run(() => check.push('picture'));
      await wait('the picture', () => check.kind() === 'picture');
      const words = await drawn();
      if (words.length) throw new Error(`over the picture: ${words}`);
      if (way === 'a click') await shot('picture');
      await act();
      await wait(`${way} on the picture`, () => check.kind() === 'pause');
    }
    await run(() => check.push('resume'));
    await wait('the choice again', () => check.kind() === 'choice' && check.engine.view.window.open);
    await key('Escape');
    await wait('Escape once more', () => check.kind() === 'pause');
    await run(() => check.push('title'));
    await shot('pause_title');
    await key('Escape');
    await wait('no', () => check.kind() === 'pause' && !check.engine.screen.dialog);
    await run(() => check.push('title', 'dialog0'));
    await wait('the title', () => check.kind() === 'title' && !check.engine.unsaved);

    await run(async (all) => { await check.game('rei', all); }, ALL);
    await wait('her room', () => check.kind() === 'commands' && document.activeElement.closest('#menu'));
    await key('Escape');
    await wait('Escape in her room', () => check.kind() === 'commands' && check.engine.screen.system);
    await key('Escape');
    await wait('back in her room', () => check.kind() === 'commands' && !check.engine.screen.system);

    await run(async () => {
      check.engine.start('title', 'title');
      for (const { picture } of check.engine.data.album.rei) if (picture) check.store.see(picture);
      await check.on();
      await check.push('album', 'album', 'section1', 'picture2', 'replay');
      await check.on(() => check.engine.view.window.open && check.engine.view.window.shown > 5);
    });
    await key('Escape');
    await wait('a pause in the album', () => check.kind() === 'pause');
    await shot('pause_album');
    await run(() => check.push('album'));
    await wait('the album again', () => check.kind() === 'album' && !check.engine.replaying);
  },
  /** Ctrl held in a scene: the lines go by until it is let go. Not when it is only tapped or part of a shortcut. */
  async skip({ run, shot, page }) {
    const { wait, scene } = story({ run, page });
    await scene('scr_ea028'); // 44 lines before its choice
    const lines = await run(() => { // counts them as they come
      const { engine } = check;
      const { onLine } = engine;
      check.lines = [];
      engine.onLine = (...how) => { check.lines.push(how[0]); onLine(...how); };
      return check.lines.length;
    });
    const count = () => run(() => check.lines.length);
    const hold = async (ms, ...more) => {
      await page.keyboard.down('Control');
      for (const name of more) await page.keyboard.press(name);
      await page.waitForTimeout(ms);
      const seen = await count();
      await page.keyboard.up('Control');
      return seen;
    };
    if ((await hold(100)) !== lines) throw new Error('a tap on Ctrl skips text');
    if ((await hold(700, 'Shift')) !== lines) throw new Error('Ctrl with another key skips text');
    await page.keyboard.down('Control');
    await wait('Ctrl', () => check.lines.length >= 6);
    await shot('skip', 0);
    await page.keyboard.up('Control');
    const after = await count();
    await page.waitForTimeout(500);
    if ((await count()) > after + 1) throw new Error('the lines go on without Ctrl');
    if (await run(() => check.engine.hurrying || (check.engine.view.window.text && document.querySelector('#line').textContent !== check.lines.at(-1)))) throw new Error('the last line is not told');
    await page.keyboard.down('Control');
    await wait('a choice stops it', () => check.kind() === 'choice');
    await page.waitForTimeout(500);
    await wait('the choice waits', () => check.kind() === 'choice');
    await shot('skip_choice');
    const { x, y } = await run(() => { const { left, top } = document.querySelector('#menu > button').getBoundingClientRect(); return { x: left + 20, y: top + 5 }; });
    const before = await count();
    await page.mouse.click(x, y, { button: 'right' }); // what a click with Ctrl is on a Mac
    await wait('it goes on after the choice', (n) => check.kind() !== 'pause' && check.lines.length > n + 3, before);
    await page.keyboard.press('Escape');
    await wait('Escape', () => check.kind() === 'pause' && !check.engine.hurry);
    await page.keyboard.up('Control');
  },
  /** A whole round with three members: every verdict, the prize, the next level, and time running out. */
  async round({ run, shot }) {
    const start = (level) => run(async (n) => {
      check.store.save(0, check.engine.newState('rei'));
      check.store.saveQuiz({ level: n, cleared: n, failed: 0, left: 0, people: {} });
      check.engine.start('title', 'main');
      await check.on(); await check.push('quiz'); await check.on(); await check.push('start'); await check.on(); await check.push('go'); await check.on();
      while (check.kind() === 'quizmembers') {
        const { screen } = check.engine;
        const [first] = check.ids();
        await check.push(first);
        // The game answers with the next frame. Until then the old buttons are still there, and the wrong one would be next.
        for (let i = 0; i < 100 && check.engine.screen === screen && check.ids()[0] === first; i++) await check.rest(30);
        await check.on();
      }
    }, level);
    await start(75);
    let last = null;
    const seen = new Set();
    for (let turn = 0; turn < 150; turn++) {
      const now = await run(async (before) => {
        const { engine } = check;
        const play = () => engine.view.screens.find(({ kind }) => kind === 'quizplay');
        const name = () => (play()?.speech ? 'speech' : play()?.banner ?? null);
        await check.on(() => engine.screen || (name() && name() !== before));
        return [check.kind(), name()];
      }, last);
      const [menu, name] = now;
      last = name;
      if (name && !seen.has(name)) { seen.add(name); await shot(`round_${name}`, 60); }
      if (menu === 'quizplay' && !seen.has('list') && await run(() => check.engine.screen.solved.filter(Boolean).length > 3)) { seen.add('list'); await shot('round_list'); }
      if (menu === 'quizresult') break;
      if (menu !== 'quizplay') continue;
      await run(async (n) => {
        const { engine } = check;
        const order = engine.screen.drawn.order;
        await check.push(check.ids()[0]);
        for (let i = 0; i < 100 && engine.screen?.part === 'list'; i++) await check.rest(30); // the question opens with the next frame
        engine.answer(n === 0 ? 'pass' : n === 1 ? (order ? '3210' : '1') : order ? '0123' : '0');
        await check.rest(30);
      }, seen.has('pass') ? (seen.has('wrong') ? 2 : 1) : 0);
    }
    await shot('round_result');
    await run(async () => { await check.push('ok'); await check.on(); });
    await shot('round_prize');
    say(`seen: ${[...seen].join(' ')}; ${await run(() => `${check.engine.screen.dialog.text} / ${JSON.stringify(check.store.quiz)}`)}`);
    const before = await run(() => check.store.load(0).gold);
    for (let i = 0; i < 6 && (await run(() => check.kind())) !== 'quizgenre'; i++) { await shot(`round_after${i}`); await run(async () => { await check.push(check.engine.screen.dialog ? 'dialog0' : check.ids()[0]); await check.on(); }); }
    say(`gold ${before} -> ${await run(() => check.store.load(0).gold)}, now ${await run(() => check.kind())}`);
    await start(75);
    await run(async () => {
      const find = () => check.engine.view.screens.find(({ kind }) => kind === 'quizplay');
      for (let i = 0; i < 200 && !find(); i++) await check.rest(30); // its pictures may still be loading
      const play = find();
      play.left = 20;
      await check.on(() => play.banner === 'time_up');
    });
    await shot('round_time_up', 60);
  },
  /** The movies of the album, watched for a moment and stopped. */
  async movies({ run, shot }) {
    await run(async () => { await check.on(); await check.push('album', 'album', 'section4'); });
    const movies = await run(() => check.engine.data.album.extras.flatMap(({ movie }, n) => (movie ? [[movie, n]] : [])));
    for (const [movie, n] of movies) {
      await run(async (at) => {
        await check.push('section4');
        for (let i = 0; i < Math.floor(at / 11); i++) await check.push('next');
        await check.push(`picture${at % 11}`);
      }, n);
      const time = await run(async () => { const until = performance.now() + 9000; while (!(check.engine.view.movie?.video?.currentTime > 1.5) && performance.now() < until) await check.rest(50); return check.engine.view.movie?.video?.currentTime ?? null; });
      if (!(time > 1)) throw new Error(`${movie} does not play: ${time}`);
      await shot(`movie_${movie}`, 100);
      await run(() => check.on());
    }
  },
  /** The Album menu, also from the options, and its videos: everything can be watched without having been found. */
  async videos({ run, shot, page }) {
    const { key, wait } = story({ run, page });
    const album = () => run(() => JSON.parse(check.store.export()).album.length);
    await run(async () => { await check.on(); await check.push('option', 'album'); });
    await shot('gallery', 300);
    await run(() => check.push('exit'));
    await wait('the options again', () => check.kind() === 'options');
    await run(() => check.push('exit', 'album', 'videos'));
    const open = () => run(() => check.layout().buttons.filter(({ entry, disabled }) => entry && !disabled).map(({ label }) => label).join());
    for (const section of ['section1', 'section2', 'section3']) {
      await run((id) => check.push(id), section);
      if (await open()) throw new Error(`open before any ending was played, in ${section}: ${await open()}`);
      if (await run(() => check.ids().includes('all'))) throw new Error(`"all" without an ending, in ${section}`);
    }
    await shot('videos_locked', 300);
    await run(() => { const [{ script }, { picture }] = [check.engine.data.album.asuka_endings[14], check.engine.data.album.rei_endings[2]]; check.engine.album.visit(script); check.engine.album.see(picture); });
    const before = await album();
    for (let i = 0; i < 4; i++) {
      await run((n) => check.push(`section${n}`), i);
      await shot(`videos_${i}`, 300);
    }
    await run(async () => { await check.push('section2', 'next', 'picture3'); await check.on(() => check.engine.view.window.open && check.engine.view.window.shown > 5); });
    await shot('videos_ending', 500);
    await key('Escape');
    await wait('a pause in an ending', () => check.kind() === 'pause');
    await run(() => check.push('album'));
    await wait('the videos after an ending', () => check.kind() === 'videos' && !check.engine.replaying);
    await run(() => check.push('section0', 'all'));
    const playing = () => check.engine.view.movie?.video?.currentTime > 0.5 && check.engine.view.movie.video.currentSrc;
    await wait('the first film', playing);
    const first = await run(playing);
    await run(() => check.engine.press());
    await page.waitForFunction((one) => check.engine.view.movie?.video?.currentTime > 0.5 && check.engine.view.movie.video.currentSrc !== one, first, { timeout: 15000 });
    await key('Escape');
    await wait('a pause in a film', () => check.kind() === 'pause');
    await run(() => check.push('album'));
    await wait('the videos after a film', () => check.kind() === 'videos' && !check.engine.replaying);
    if ((await album()) !== before) throw new Error('watching a video put pictures into the album');
    await run(() => check.push('exit', 'exit'));
    await wait('the title', () => check.kind() === 'title');
  },
  /** Every page of the flowchart, and a scene played from it. */
  async flowchart({ run, shot, page }) {
    const { key, wait } = story({ run, page });
    await run(async () => { await check.on(); check.engine.album.visit('scr_ea001'); await check.push('album', 'flowchart'); });
    await wait('the flowchart', () => check.kind() === 'flowchart');
    const open = () => run(() => check.layout().buttons.filter(({ scene, disabled }) => scene && !disabled).map(({ id }) => id).join());
    if ((await open()) !== 'scr_ea001') throw new Error(`Open before anything was played: ${await open()}`);
    await shot('flowchart_unseen');
    await run(() => check.push('reveal'));
    for (const girl of ['rei', 'asuka']) {
      await run((id) => check.push(id), girl);
      const pages = await run((id) => check.engine.data.flowchart[id].length, girl);
      for (let i = 0; i < pages; i++) {
        await run((n) => check.push(`page${n}`), i);
        await shot(`flowchart_${girl}_${i}`, 60);
      }
    }
    await run(async () => { await check.push('rei', 'page0', 'scr_ea004'); await check.on(() => check.engine.view.window.open && check.engine.view.window.shown > 5); });
    await shot('flowchart_scene', 300);
    await key('Escape');
    await wait('a pause in a scene', () => check.kind() === 'pause');
    await run(() => check.push('album'));
    await wait('the flowchart again', () => check.kind() === 'flowchart' && !check.engine.replaying);
    if (await run(() => check.store.hasPlayed('scr_ea004'))) throw new Error('a scene played from the flowchart counts as seen');
  },
  /** The music player by its buttons and sliders. The song of the title waits meanwhile. */
  async music({ run, shot, page }) {
    const { key, wait } = story({ run, page });
    const state = () => run(() => { const { tune, state: now, position, length } = check.player; return { tune, now, position, length }; });
    const want = async (what, good) => { const now = await state(); if (!good(now)) throw new Error(`${what}: ${JSON.stringify(now)}`); };
    await run(async () => { check.store.setOption('bgm', 'high'); check.engine.start('title', 'title'); await check.on(); await check.push('album', 'music'); });
    await wait('the song of the title', () => check.player.state === 'playing' && check.player.position > 0.5);
    if (await run(() => check.engine.sound.playing('bgm'))) throw new Error('two songs at once');
    await shot('music', 300);
    await run(() => check.push('bgm7'));
    await wait('a tune', () => check.player.tune === 'bgm7' && check.player.position > 0.5);
    await run(() => check.push('play'));
    const { position } = await state();
    await page.waitForTimeout(400);
    await want('held', (now) => now.now === 'paused' && now.position === position);
    await shot('music_paused');
    await page.focus('#menu input[type="range"]');
    for (let i = 0; i < 10; i++) await key('ArrowRight');
    await want('sought', (now) => now.position > position + 0.15 * now.length);
    await run(() => check.push('play', 'repeat.off', 'next'));
    await wait('the next tune', () => check.player.tune === 'bgm8' && check.player.state === 'playing');
    await wait('the tune after it, by itself', () => check.player.tune === 'bgm1');
    await run(() => check.push('stop', 'exit'));
    await wait('the title song again', () => check.kind() === 'gallery' && check.engine.sound.playing('bgm') === 'bgm15');
    await want('silent', (now) => now.now === 'stopped');
  },
  /** Everything into a file, everything gone, and back from the file. */
  async saves({ run, shot, page }) {
    await run(async () => {
      await check.on();
      const state = check.engine.newState('asuka');
      state.gold = 4321;
      check.store.save(17, state);
      check.store.see('ab045');
      check.store.saveQuiz({ level: 12, cleared: 12, failed: 1, left: 60, people: { player: { played: 13, passed: 2, right: 40, wrong: 9 } } });
      check.store.setOption('cap', 999);
      await check.push('option', 'group.saves');
    });
    const [file] = await Promise.all([page.waitForEvent('download'), run(() => check.push('export'))]);
    const path = await file.path();
    const kept = await run(() => check.store.export());
    if (!/^ayanami-\d{4}-\d\d-\d\d\.json$/.test(file.suggestedFilename())) throw new Error(`called ${file.suggestedFilename()}`);
    await run(() => {
      for (const key of Object.keys(localStorage)) localStorage.removeItem(key);
      return check.store.import(JSON.stringify({ format: 'ayanami-raising-project', version: 1, options: { language: check.store.options.language }, saves: new Array(18).fill(null), album: [], quiz: null }));
    });
    const load = async (what) => {
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), run(() => check.push('import', 'dialog0'))]);
      await chooser.setFiles(what);
      await page.waitForTimeout(500);
      const said = await run(() => check.engine.screen.dialog?.text);
      await run(() => check.push('dialog0'));
      return said;
    };
    const [good, bad] = await run(() => ['ui:save.import.done', 'ui:load.wrong'].map((id) => check.engine.texts.text(id)));
    const wrong = { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"something else"}') };
    if ((await load(wrong)) !== bad) throw new Error('a wrong file was taken');
    if ((await load(path)) !== good) throw new Error('our own file was refused');
    if ((await run(() => check.store.export())) !== kept) throw new Error('it did not come back as it was');
    await run(() => check.push('back', 'exit', 'load'));
    await shot('saves_back');
    await page.reload();
    await page.click('#begin');
    await run(helpers);
    const again = await run(async () => { await check.on(); return [check.store.load(17)?.gold, check.store.hasSeen('ab045'), check.store.quiz?.level, check.store.options.cap]; });
    if (JSON.stringify(again) !== '[4321,true,12,999]') throw new Error(`after a new start: ${again}`);
  },
  /** The DS's words, for a line the two versions tell differently, and a page without movement. */
  async versions({ run, shot, page }) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await run(async (all) => {
      await check.on();
      await check.push('option', 'group.version', 'script.ds', 'opening.ds', 'voices.pc', 'back', 'exit');
      await check.game('rei', all);
      await check.push('schedule');
      await check.on();
    }, ALL);
    await shot('still_schedule', 30);
    const [differs, shown] = await run(async (language) => {
      const { engine } = check;
      const lines = await (await fetch('/data/lang/ja-ds.json')).json();
      const own = await fetch(`/data/lang/${language}-ds.json`).then((answer) => (answer.ok ? answer.json() : {}));
      const { rei } = engine.data.scripts;
      const [id, script] = Object.keys(lines).map((key) => [key, key.split(':')[0]]).find(([key, name]) => name.startsWith('scr_ea') && !lines[key].includes('{') && rei[name]?.some(([, text]) => text === key));
      engine.state = engine.newState('rei');
      engine.start('aya', script);
      engine.line = rei[script].findIndex(([, text]) => text === id);
      await check.on(() => engine.view.window.shown > 3);
      return [own[id] || lines[id], engine.view.window.text];
    }, language);
    const { languages } = await run(async () => (await fetch('/data/lang/index.json')).json());
    const { parts } = languages.find(({ id }) => id === language);
    if (parts.includes('story') && !parts.includes('ds')) return; // it shows its own line of the PS2 then
    const plain = (text) => text.replace(/\{[^}]*\}|\s/g, '').slice(-6);
    if (!shown.replace(/\s/g, '').includes(plain(differs))) throw new Error(`the DS says ${differs}, the page ${shown}`);
    await shot('ds_words', 400);
  },
});

/** These walks have a phone of their own, whatever size is asked for. */
const PHONES = { touch: [844, 390], upright: [390, 844] };

/** A finger on the game. Places are those of the stage, 800x600, also when the game is turned; the black beside it is outside of that. */
async function finger({ page, run }) {
  const real = kind === 'chrome' ? await page.context().newCDPSession(page) : null; // in WebKit only a tap can be real, the rest is told to the page
  const send = real ? (type, x, y) => real.send('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type], touchPoints: type === 'up' ? [] : [{ x, y }] })
    : (type, x, y) => run(([name, clientX, clientY]) => {
      document.elementFromPoint(clientX, clientY).dispatchEvent(new PointerEvent(`pointer${name}`, { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX, clientY }));
    }, [type, x, y]);
  const place = ([x, y]) => run(([across, down]) => {
    const { left, top, right, width, height } = document.querySelector('#screen').getBoundingClientRect();
    const turned = getComputedStyle(document.documentElement).getPropertyValue('--turned').trim() === '1';
    return turned ? [right - down * width, top + across * height] : [left + across * width, top + down * height];
  }, [x / 800, y / 600]);
  /** Where a button of the menu is, or a part of it. */
  const on = (id, share = 0.5) => run(([name, part]) => {
    const { fields = [], buttons = [] } = check.layout();
    const { x, y, w, h } = [...fields, ...buttons].find((one) => one.id === name);
    return [x + w * part, y + h / 2];
  }, [id, share]);
  const at = async (where) => place(typeof where === 'string' ? await on(where) : where);
  const press = async (x, y) => { await page.touchscreen.tap(x, y); await page.waitForTimeout(150); };
  return {
    on,
    async tap(where) { await press(...await at(where)); },
    async button(id) { const { x, y, width: w, height: h } = await page.locator(id).boundingBox(); await press(x + w / 2, y + h / 2); },
    /** Touch down, go to the other places, do something there if asked, and lift. */
    async drag(from, to = [], then = null, ms = 0) {
      let last = await at(from);
      await send('down', ...last);
      for (const where of to) {
        const [x, y] = await at(where);
        for (let i = 1; i <= 5; i++) { await page.waitForTimeout(16); await send('move', last[0] + (x - last[0]) * i / 5, last[1] + (y - last[1]) * i / 5); }
        last = [x, y];
      }
      await page.waitForTimeout(ms);
      try { await then?.(); } finally { await send('up', ...last); }
      await page.waitForTimeout(150);
    },
  };
}

/** A phone: Start fills the screen in landscape; taps, holds and swipes; the two buttons beside the picture; sliders, pages and the keyboard. */
async function onPhone({ run, shot, page }) {
  const { wait, scene } = story({ run, page });
  const hand = await finger({ run, page });
  const name = await run(() => (innerWidth > innerHeight ? 'touch' : 'upright'));
  const BLACK = [-60, 300]; // left of the picture
  const kindIs = (what, id) => wait(what, (one) => check.kind() === one, id);
  const same = (what, found, wanted) => { if (String(found) !== String(wanted)) throw new Error(`${what}: ${found}, not ${wanted}`); };

  const { turned, full, share } = await run(() => {
    const { width, height } = document.querySelector('#screen').getBoundingClientRect();
    return { turned: getComputedStyle(document.documentElement).getPropertyValue('--turned').trim() === '1', full: Boolean(document.fullscreenElement) === Boolean(document.fullscreenEnabled),
      share: Math.max(width, height) / Math.min(width, height) };
  });
  same('the game is turned', turned, name === 'upright');
  same('Start filled the screen', full, true);
  if (Math.abs(share - 4 / 3) > 0.01) throw new Error(`the picture is ${share} times as wide as high`);
  await run(() => check.on());
  const blue = await run(() => [...document.querySelectorAll('*')].filter((element) => !['rgba(0, 0, 0, 0)', 'transparent', undefined].includes(getComputedStyle(element).webkitTapHighlightColor)).map(({ id, tagName }) => id || tagName));
  if (blue.length) throw new Error(`a tap colours ${blue}`);

  // A button lights up under the finger, and does nothing when the finger goes elsewhere.
  const lit = () => run(async () => (await import('/js/main.js')).stage.game.over);
  await hand.drag('album', [], async () => same('under the finger', await lit(), 'album'), 100);
  if (kind === 'webkit') await hand.tap('album'); // the touch before was only told to the page, and no click follows that
  await kindIs('a press on Album', 'gallery');
  await hand.button('#out');
  await kindIs('the Back button', 'title');
  await hand.drag('album', [[200, 300]], async () => same('beside the button', await lit(), null));
  await kindIs('a finger that went away', 'title');

  // The slider follows a finger, and a finger that rests on it does not leave the menu.
  await hand.drag('option', [], async () => same('under a finger that rests', await lit(), 'option'), 700);
  await kindIs('a slow press on Options', 'options');
  await hand.tap('group.sound');
  await wait('the settings of the sound', () => check.engine.screen.group === 'sound');
  await hand.drag(await hand.on('volume', 0.1), [await hand.on('volume', 0.8)], null, 700);
  const volume = await run(() => check.store.options.volume);
  if (Math.abs(volume - 0.8) > 0.05) throw new Error(`the slider went to ${volume}`);
  await shot(`${name}_sound`);
  await hand.drag(BLACK, [], null, 700);
  await wait('a hold goes back', () => check.kind() === 'options' && !check.engine.screen.group);
  await hand.button('#out');

  // Pages turn with a swipe. The first tap on a scene tells about it, and the second plays it.
  await kindIs('out of Options', 'title');
  await run(() => check.push('album', 'flowchart', 'reveal'));
  const turnedTo = () => run(() => check.engine.screen.page);
  await hand.drag([600, 450], [[300, 450]]);
  same('a swipe to the left', await turnedTo(), 1);
  await hand.drag([300, 450], [[600, 450]]);
  same('a swipe to the right', await turnedTo(), 0);
  await hand.tap('scr_ea001');
  await kindIs('the first tap on a scene', 'flowchart');
  same('the first tap on a scene', await lit(), 'scr_ea001');
  await shot(`${name}_flowchart`);
  await hand.tap('scr_ea001');
  await wait('the second tap on a scene', () => !check.engine.screen);
  await run(() => check.engine.start('title', 'main'));

  // The story.
  await scene('scr_ea001');
  const line = () => run(() => check.engine.line);
  for (const [what, where] of [['on the picture', [300, 200]], ['beside it', BLACK]]) {
    const before = await line();
    for (let i = 0; i < 3; i++) await hand.tap(where);
    if (await line() === before) throw new Error(`three taps ${what} do nothing`);
  }
  const hurry = () => run(() => check.engine.hurry);
  await hand.drag([300, 200], [], async () => same('a hold skips', await hurry(), true), 700);
  same('and stops', await hurry(), false);
  await hand.button('#skip');
  same('the Skip button', await hurry(), true);
  await hand.tap([300, 200]);
  same('a tap after it', await hurry(), false);
  await shot(`${name}_story`);
  await hand.drag([300, 100], [[310, 350]]);
  await kindIs('a swipe down', 'pause');
  await shot(`${name}_pause`);
  await hand.drag(BLACK, [], null, 700);
  await wait('a hold over the pause menu', () => !check.engine.paused);
  if (kind === 'chrome') { // only there a touch that rests can be real
    const { x, y } = await page.locator('#out').boundingBox();
    const real = await page.context().newCDPSession(page);
    await real.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + 20, y: y + 20 }] });
    await page.waitForTimeout(700);
    same('a finger on the Menu button skips', await hurry(), false);
    await real.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else await hand.button('#out');
  await kindIs('the Menu button', 'pause');
  await hand.button('#out');
  await wait('the Back button of the pause menu', () => !check.engine.paused);

  // The keyboard comes with a tap on the field and not before. It covers the lower half, so the field moves up.
  await run(async () => { check.engine.start('title', 'main'); await check.on(); await check.push('new', 'rei'); await check.on(); });
  const writing = () => run(() => document.activeElement.type === 'text');
  await page.waitForSelector('#menu input[type="text"]'); // the page builds it with the next frame
  same('the keyboard is up already', await writing(), false);
  await hand.tap('name');
  same('a tap on the field', await writing(), true);
  await shot(`${name}_name`);
  const low = await run(() => document.activeElement.getBoundingClientRect().bottom / innerHeight);
  if (low > 0.4) throw new Error(`the field ends at ${low.toFixed(2)} of the screen, under the keyboard`);
  await hand.tap([400, 560]);
  same('a tap beside the field', await writing(), false);
  await hand.tap('name');
  await page.keyboard.type('A');
  await hand.tap('ok');
  await wait('OK while the keyboard is up', () => !check.engine.screen || check.kind() !== 'name');
}
Object.assign(CHECKS, { touch: onPhone, upright: onPhone });

let failed = 0;
const lines = [];
const say = (line) => lines.push(line);
const app = await browser(kind);
const names = Object.keys(CHECKS).filter((name) => !only.length || only.includes(name));
const tooSmall = new Map();
const queue = [...names];
async function worker() {
  while (queue.length) {
    const name = queue.shift();
    const [w, h] = PHONES[name] ?? [width, height];
    const phone = (PHONES[name] || words.includes('phone')) && { screen: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
    const context = await app.newContext({ viewport: { width: w, height: h }, acceptDownloads: true, locale: language, reducedMotion: 'no-preference', ...phone });
    const page = await context.newPage();
    const problems = [];
    page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) problems.push(message.text()); });
    page.on('pageerror', (error) => problems.push(error.stack ?? String(error)));
    await page.addInitScript((id) => {
      const key = 'ayanami-raising-project.options';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ language: id, bgm: 'off', se: 'off', voice: 'off' }));
    }, language);
    const smallest = [];
    const run = (code, more) => page.evaluate(code, more);
    const shot = async (picture, wait = 250) => {
      await page.waitForTimeout(wait);
      await page.screenshot({ path: new URL(`${picture}.png`, folder).pathname.replaceAll('%20', ' ') });
      const { faults, smallest: size } = await run(() => check.boxes());
      faults.forEach((fault) => problems.push(`${picture}: ${fault}`));
      if (size !== null) smallest.push([size, picture]);
    };
    try {
      await page.goto(address);
      await page.waitForSelector('#begin', { state: 'visible' });
      if (name === names[0]) await page.screenshot({ path: new URL('start.png', folder).pathname.replaceAll('%20', ' ') });
      await (phone ? page.tap('#begin') : page.click('#begin'));
      await run(helpers);
      await CHECKS[name]({ run, shot, page });
    } catch (error) {
      problems.push(`stopped: ${error.message.split('\n')[0]}`);
      await page.screenshot({ path: new URL(`failed_${name}.png`, folder).pathname.replaceAll('%20', ' ') });
    }
    const text = await run(() => ({ small: [...check.small], cut: [...check.cut] })).catch(() => ({ small: [], cut: [] }));
    text.cut.forEach((string) => problems.push(`does not fit: ${string}`));
    text.small.forEach(([string, size]) => tooSmall.set(string, size));
    if (problems.length) failed++;
    const [least, where] = smallest.sort(([a], [b]) => a - b)[0] ?? [];
    say(`${problems.length ? 'FAULT' : 'ok   '} ${name}: smallest button ${least} px in ${where}${[...new Set(problems)].slice(0, 12).map((line) => `\n        ${line.slice(0, 300)}`).join('')}`);
    await context.close();
  }
}
await Promise.all([worker(), worker(), worker()]);
await app.close();
console.log(`${kind} ${language} ${width}x${height}\n${lines.join('\n')}`);
if (tooSmall.size) console.log(`letters under 11 of 800: ${[...tooSmall].slice(0, 30).map(([string, size]) => `${size} ${string.slice(0, 30).replaceAll('\n', ' ')}`).join(' | ')}`);
process.exitCode = failed ? 1 : 0;
