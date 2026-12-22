// Touch screens: what a finger does besides tapping, and the landscape picture of a phone.

const query = (text) => globalThis.matchMedia?.(text) ?? { matches: false };

/** A finger is the way to point here: a phone or a tablet. Small buttons are drawn larger then. */
export const coarse = query('(pointer: coarse)');
/** Tablets are wider, and a 4:3 picture is large on them whichever way they are held. */
export const phone = coarse.matches && Math.min(screen.width, screen.height) < 600;

const STILL = 10; // CSS pixels a finger may move and still be tapping or holding
const HOLD = 500; // ms
const QUICK = 800; // ms a swipe may take
const OWN = 'input, select'; // these do something of their own with a finger

/**
 * A phone plays in landscape. Android turns the screen for a page that fills it (main.js asks for that). An iPhone
 * offers a page neither, so style.css turns the game itself while the phone is upright.
 */
export function landscape(on) { document.documentElement.classList.toggle('landscape', on); }

/** Is the game turned a quarter right now? style.css knows. */
const turned = () => getComputedStyle(document.documentElement).getPropertyValue('--turned').trim() === '1';

/** A way on the screen, as the game stands. */
const asPlayed = (dx, dy) => (turned() ? [dy, -dx] : [dx, dy]);

/** How far across an element a touch is, from 0 to 1. */
export function across(element, { clientX, clientY }) {
  const { left, top, width, height } = element.getBoundingClientRect();
  return turned() ? (clientY - top) / height : (clientX - left) / width;
}

/**
 * Tell apart what one finger does on `area`. Each touch is only one of these:
 * - a tap, which the browser makes a click of;
 * - a hold: `hold(event)` is called while the finger is still down and says whether it did something. It may answer with a
 *   function, which is called when the finger lifts. If it did nothing, this was a slow tap, and not every browser makes
 *   a click of that: `slow(event)` has to;
 * - a swipe: `swipe(way)` with left, right, up or down says whether it did something.
 * `touch(event)` hears where a finger came down, and `touch(null)` when it lifts or turns out not to be tapping.
 */
export function gestures(area, { touch, hold, slow, swipe }) {
  let now = null; // the touch going on
  let finger = false; // the last press came from a finger
  let swallow = false; // the click that may follow is not meant

  const over = () => {
    if (!now) return;
    clearTimeout(now.timer);
    now.release?.();
    now = null;
    touch(null);
  };

  area.addEventListener('pointerdown', (event) => {
    finger = event.pointerType === 'touch';
    if (!event.isPrimary) return;
    over(); // its end can get lost when the button under it goes away
    swallow = false;
    if (!finger) return;
    if (event.target.matches(OWN)) return;
    const { pointerId: id, clientX: x, clientY: y, timeStamp: at } = event;
    const mine = now = { id, x, y, at, is: null };
    touch(event);
    mine.timer = setTimeout(() => {
      const done = hold(event);
      mine.is = done ? 'hold' : 'slow';
      if (!done) return;
      if (typeof done === 'function') mine.release = done;
      touch(null);
      navigator.vibrate?.(20);
    }, HOLD);
  }, true);

  addEventListener('pointermove', ({ pointerId, clientX, clientY }) => {
    if (pointerId !== now?.id || (now.is && now.is !== 'slow') || Math.hypot(clientX - now.x, clientY - now.y) <= STILL) return;
    clearTimeout(now.timer);
    now.is = 'move';
    touch(null);
  }, { capture: true, passive: true });

  addEventListener('pointerup', (event) => {
    const { pointerId, clientX, clientY, timeStamp } = event;
    if (pointerId !== now?.id) return;
    const { x, y, at, is } = now;
    over();
    if (is === 'hold' || is === 'slow') swallow = true;
    if (is === 'slow') slow(event);
    if (is !== 'move' || timeStamp - at > QUICK) return;
    const [dx, dy] = asPlayed(clientX - x, clientY - y);
    const [far, near] = [Math.abs(dx), Math.abs(dy)].sort((a, b) => b - a);
    if (far < Math.min(innerWidth, innerHeight) / 8 || far < 2 * near) return;
    swallow = swipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  }, true);
  addEventListener('pointercancel', ({ pointerId }) => { if (pointerId === now?.id) over(); }, true);

  area.addEventListener('click', (event) => {
    if (!swallow || !event.isTrusted) return;
    swallow = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);

  // Android's own long press. In a text field it brings up "Paste".
  area.addEventListener('contextmenu', (event) => {
    if (!finger || event.target.matches('input[type="text"]')) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);
}
