// Tests web/js/canvas.js with a made-up canvas: a frame like the one before is not painted, any other one is.
//   node tools/check_canvas.mjs
import assert from 'node:assert/strict';

globalThis.HTMLVideoElement = class {};
const { Canvas } = await import('../web/js/canvas.js');

/** A context that writes down what it is told. */
function made() {
  const told = [];
  const context = new Proxy({ font: '10px sans-serif', globalAlpha: 1, fillStyle: '#000' }, {
    get: (own, name) => own[name] ?? (name === 'measureText' ? (string) => ({ width: string.length, font: own.font }) : (...values) => { told.push([name, ...values]); }),
    set(own, name, value) { own[name] = value; told.push([`${name}=`, value]); return true; },
  });
  const canvas = new Canvas(context);
  const frame = (draw) => {
    told.length = 0;
    canvas.begin();
    draw(canvas);
    return canvas.end();
  };
  return { canvas, told, frame };
}
const box = (x, colour = '#fff') => (ctx) => { ctx.fillStyle = colour; ctx.fillRect(x, 0, 5, 5); };

const tests = {
  'a frame is painted once, as it was drawn'() {
    const { frame, told } = made();
    assert.equal(frame(box(1)), true);
    assert.deepEqual(told, [['fillStyle=', '#fff'], ['fillRect', 1, 0, 5, 5]]);
    assert.equal(frame(box(1)), false);
    assert.deepEqual(told, []);
  },
  'any difference paints all of it'() {
    const { frame, told } = made();
    const two = (x) => (ctx) => { box(1)(ctx); box(x)(ctx); };
    frame(two(2));
    for (const draw of [two(3), box(1), two(3), (ctx) => { two(3)(ctx); ctx.stroke(); }, box(1, '#000')]) {
      assert.equal(frame(draw), true);
      const { length } = told;
      assert.ok(length >= 2 && told[0][0] === 'fillStyle=');
      assert.equal(frame(draw), false);
    }
  },
  'a film is painted every time'() {
    const { frame } = made();
    const film = new HTMLVideoElement();
    const draw = (ctx) => ctx.drawImage(film, 0, 0);
    assert.ok(frame(draw) && frame(draw) && frame(draw));
  },
  'a cleared canvas is painted again, and so is one whose drawing broke off'() {
    const { canvas, frame } = made();
    frame(box(1));
    canvas.forget();
    assert.equal(frame(box(1)), true);
    assert.throws(() => frame(() => { throw new Error('broken'); }));
    assert.equal(frame(box(1)), true);
    assert.equal(frame(box(1)), false);
  },
  'settings read as on a real canvas'() {
    const { canvas, frame } = made();
    frame((ctx) => {
      ctx.globalAlpha = 0.5;
      ctx.globalAlpha *= 0.5;
      for (const wrong of [NaN, -1, 2]) ctx.globalAlpha = wrong;
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.restore();
    });
    assert.equal(canvas.globalAlpha, 0.25);
    canvas.font = '20px serif';
    assert.deepEqual(canvas.measureText('abc'), { width: 3, font: '20px serif' });
  },
  'what it does not know fails at once'() {
    const { canvas } = made();
    assert.throws(() => { canvas.shadowBlur = 3; }, TypeError);
    assert.throws(() => canvas.ellipse(0, 0, 1, 1, 0, 0, 1), TypeError);
  },
};

let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try {
    test();
    console.log(`ok    ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n      ${error.message.replaceAll('\n', '\n      ')}`);
  }
}
process.exitCode = failed ? 1 : 0;
