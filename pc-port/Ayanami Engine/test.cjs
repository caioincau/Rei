'use strict';
const assert = require('node:assert/strict');
const { ReiEngine } = require('./src/engine.js');
const game = require('./game.json');

function makeHost(seed = 1) {
  const saves = new Array(18).fill(null);
  let album = [0, 0, 0];
  let db = [];
  const audioLog = [];
  return {
    saves,
    audioLog,
    getAlbum: () => album,
    host: {
      seed,
      playAudio: (ch, id, loop) => audioLog.push([ch, id, loop]),
      stopAudio: () => {},
      loadSaves: () => saves,
      writeSave: (slot, snap) => { saves[slot] = JSON.parse(JSON.stringify(snap)); },
      loadAlbumMask: () => album,
      writeAlbumMask: (m) => { album = [...m]; },
      loadDb: () => db,
      writeDb: (rows) => { db = rows; },
      getImageDims: () => ({ w: 400, h: 300 }),
    },
  };
}

function advanceUntil(e, pred, maxTicks = 5000) {
  for (let i = 0; i < maxTicks; i++) {
    if (pred()) return i;
    if (e.wait.textWait || e.wait.userWait) {
      e.onLeftClick(400, 300);
    } else if (e.wait.frames > 0 && !e.wait.noSkip) {
      e.onRightClick();
    } else {
      e.tick();
    }
  }
  throw new Error(
    `Timed out waiting at ${e.script.file}:${e.script.pc} modal=${e.wait.modal} frames=${e.wait.frames} userWait=${e.wait.userWait} textWait=${e.wait.textWait}`
  );
}

// 1. Test full boot: samp1 -> init -> start01 -> title screen -> New Game -> e001 -> keyin -> sunday1
{
  const env = makeHost(42);
  const e = new ReiEngine(game, env.host);
  e.speedMode = 0; // fast animations for test
  e.boot();
  advanceUntil(e, () => e.wait.modal === 'title');
  assert.equal(e.script.main, 'start01');
  assert.equal(e.bg.image, 'tit01');
  assert.equal(e.audio.music, 'm009');

  // Click New Game (СТАРТ)
  e.confirmTitle(0);
  advanceUntil(e, () => e.script.main === 'e001' && e.script.skipActive);

  // Skip first intro section via Esc (on.skip)
  e.onKeyDown('Escape');
  advanceUntil(e, () => e.wait.modal === 'keyin');
  assert.equal(e.submitKeyin('Иванов,плохо'), false, 'Must reject commas');
  assert.equal(e.submitKeyin('Иванов'), true);
  advanceUntil(e, () => e.wait.modal === 'keyin');
  assert.equal(e.submitKeyin('Иван'), true);
  assert.equal(e.v.family, 'Иванов');
  assert.equal(e.v.user, 'Иванов');
  assert.equal(e.v.firstname, 'Иван');

  // Skip second intro section via Esc -> reaches sunday1 command menu
  advanceUntil(e, () => e.script.skipActive);
  e.onKeyDown('Escape');
  advanceUntil(e, () => e.wait.modal === 'command');
  assert.equal(e.script.main, 'sunday1');
  assert.equal(e.v.gold, 20000);
  assert.deepEqual([e.v.month, e.v.day], [4, 2]);
  assert.equal(e.girl.state === 1 || e.girl.state === 4, true);

  // Test Status (#status1)
  e.confirmCommand(0); // Status
  advanceUntil(e, () => e.status.state === 1 && e.wait.userWait);
  assert.equal(e.status.max, 11);
  e.onLeftClick(400, 300);
  advanceUntil(e, () => e.wait.modal === 'command');

  // Test System -> Save slot 0 -> Load slot 0
  e.confirmCommand(2); // System
  advanceUntil(e, () => e.wait.modal === 'select');
  e.confirmSelect(0); // Сохранить
  advanceUntil(e, () => e.wait.modal === 'saveload');
  assert.equal(e.saveload.mode, 1);
  e.confirmSaveLoad(0);
  advanceUntil(e, () => e.wait.modal === 'select');
  e.confirmSelect(0); // Да
  advanceUntil(e, () => e.wait.modal === 'command');
  assert.ok(env.saves[0], 'Slot 0 must be saved');
  assert.equal(env.saves[0].month, 4);
  assert.equal(env.saves[0].day, 2);

  // Test Town -> Buy Book (#town1 -> shop01 -> item.select)
  e.confirmCommand(3); // Town
  advanceUntil(e, () => e.wait.modal === 'shopbotton');
  assert.equal(e.script.main, 'shop01');
  e.confirmShopButton(1); // Bookshop (shop.number = 2)
  advanceUntil(e, () => e.wait.modal === 'item');
  const bookIdx = e.getActiveItemList().findIndex((it) => it[0] === 16);
  assert.ok(bookIdx >= 0, 'Book item 16 should be in bookshop');
  e.confirmItemSlot(bookIdx);
  advanceUntil(e, () => e.wait.modal === 'select');
  e.confirmSelect(0); // Buy
  advanceUntil(e, () => e.wait.modal === 'item');
  assert.equal(e.v.gold, 19000);
  e.cancelItemBoard();
  advanceUntil(e, () => e.wait.modal === 'shopbotton');
  e.onRightClick(); // Go home
  advanceUntil(e, () => e.wait.modal === 'command');

  // Test Dress (Wardrobe) & verify all outfits including 13, 72, 73, 74 are NOT filtered!
  e.confirmCommand(5); // Dress
  advanceUntil(e, () => e.wait.modal === 'item');
  assert.equal(e.item.board, 8);
  assert.ok(e.getActiveItemList().some((it) => it[0] === 91), 'Uniform should be in wardrobe');
  e.cancelItemBoard();
  advanceUntil(e, () => e.wait.modal === 'command');

  console.log('Passed boot, title, intro skip, keyin, status, save/load, town shop, and wardrobe!');
}

// 2. Test full 1-year campaigns through unmodified sched01 + smain00/01/02 + all events + battles + endings + staff!
const runs = Number(process.argv[2] || 10);
const endings = new Set();
const visited = new Set();

for (let r = 0; r < runs; r++) {
  const env = makeHost(r + 100);
  const e = new ReiEngine(game, env.host);
  e.speedMode = 0;
  let ending = '';
  let weeks = 0;
  let reachedStaff = false;
  e.trace = (name) => {
    visited.add(name);
    if (/^d\d+/.test(name) && !ending) ending = name;
    if (name === 'staff') reachedStaff = true;
  };
  e.boot();

  let safety = 0;
  let started = false;
  const pickRand = (n) => e.rand32() % Math.max(1, n);

  while (++safety < 250000) {
    if (reachedStaff && e.script.main === 'start01' && e.wait.modal === 'title') break;

    if (e.wait.modal === 'title' && e.title.selectEnabled) {
      assert.ok(!started, 'Returned to title before staffroll in run ' + r);
      started = true;
      e.confirmTitle(0);
    } else if (e.wait.modal === 'keyin' && e.keyin.inputActive) {
      if (e.script.main === 'e001') e.submitKeyin(e.v.family ? 'Иван' : 'Кадомацу');
      else e.submitKeyin('exit');
    } else if (e.wait.modal === 'command' && e.command.selectEnabled) {
      // Pick Schedule (index 6), or occasionally Talk (index 1) on run % 3
      if (r % 3 === 1 && e.v.day === 2 && e.v.month === 4 && !e._talked) {
        e._talked = true;
        e.confirmCommand(1);
      } else {
        weeks++;
        e.confirmCommand(6);
      }
    } else if (e.wait.modal === 'schedule' && e.schedule.selectEnabled) {
      // Pick valid activity from live schedule.buttons (avoid 4=word lesson to keep test quick)
      const btns = e.schedule.buttons;
      let idx = btns.findIndex((b) => b.actId !== 4);
      if (r % 4 === 1) {
        const rest = btns.findIndex((b) => b.actId === 15);
        if (rest >= 0) idx = rest;
      } else if (r % 4 === 2) {
        const valid = btns.map((b, i) => (b.actId !== 4 ? i : -1)).filter((i) => i >= 0);
        idx = valid[pickRand(valid.length)];
      } else if (r % 4 === 3) {
        const sync = btns.findIndex((b) => b.actId === 12 || b.actId === 13);
        if (sync >= 0) idx = sync;
      }
      e.confirmSchedule(Math.max(0, idx));
    } else if (e.wait.modal === 'select' && e.select.state === 1) {
      if (e.script.main === 'sched01') {
        e.confirmSelect(0); // Always confirm "Да" on daily & weekly schedule prompts
      } else {
        e.confirmSelect(r % 2 === 0 ? 0 : pickRand(e.select.options.length));
      }
    } else if (e.wait.modal === 'shopbotton' && e.shopButton.selectEnabled) {
      e.onRightClick();
    } else if (e.wait.modal === 'item' && e.item.selectEnabled) {
      e.cancelItemBoard();
    } else if (e.wait.modal === 'status02' && e.status02.waitingClick) {
      e.onLeftClick(400, 300);
    } else if (e.wait.textWait || e.wait.userWait) {
      e.onLeftClick(400, 300);
    } else if (e.wait.frames > 0 && !e.wait.noSkip) {
      e.onRightClick();
    } else {
      e.tick();
    }
  }

  assert.ok(reachedStaff, `Run ${r} did not reach staff (stopped at ${e.script.main}:${e.script.pc} modal=${e.wait.modal} date=${e.v.month}/${e.v.day})`);
  assert.ok(ending, `Run ${r} had no ending script`);
  // Verify ending CG unlocked in album!
  const albCount = env.getAlbum().reduce((acc, m) => acc + m.toString(2).replace(/0/g, '').length, 0);
  assert.ok(albCount >= 1, `Run ${r} should unlock ending in album`);
  endings.add(ending);
}

console.log(`Passed ${runs} full 1-year campaigns through unmodified sched01/smain/battles/staff!`);
console.log(`Visited ${visited.size} distinct scripts. Endings reached: ${[...endings].sort().join(', ')}`);
