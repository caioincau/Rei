// Real buttons and fields over the drawn ones, so mouse, touch, keyboard and screen readers work as on any page.

import { EFFECT, HANDLE } from './parts.js';
import { STAGE } from './pen.js';
import { layout } from './screens.js';
import { across } from './touch.js';

const REACH = 22; // how far beside a small button a finger may land, in CSS pixels
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** The nearest control in a direction, by where they are now. One that overlaps the way straight ahead wins. */
export function neighbour(from, boxes, [dx, dy]) {
  let best = null;
  let least = Infinity;
  for (const box of boxes) {
    if (box === from) continue;
    const gap = dx > 0 ? box.left - from.right : dx < 0 ? from.left - box.right : dy > 0 ? box.top - from.bottom : from.top - box.bottom;
    if (gap < -4) continue; // it is not on that side
    const overlap = dx ? Math.min(from.bottom, box.bottom) - Math.max(from.top, box.top) : Math.min(from.right, box.right) - Math.max(from.left, box.left);
    const offset = dx ? Math.abs((from.top + from.bottom - box.top - box.bottom) / 2) : Math.abs((from.left + from.right - box.left - box.right) / 2);
    const cost = overlap > 0 ? gap + offset / 100 : 10000 + gap + 2 * offset;
    if (cost < least) [best, least] = [box, cost];
  }
  return best;
}

export class Controls {
  #root;
  #game;
  #play;
  #elements = new Map(); // id: element
  #current = new Map(); // id: button or field as laid out last
  #signature = '';
  #context;
  #dialog;
  #hover = null;
  #keyboard = false; // the player moves with the arrows or Tab, and has not touched the mouse since
  #mouse = ''; // where it was last
  #finger = false; // the last press came from a finger
  #wrote = false; // a text field was in use when it began
  #touched = null; // the button under a finger
  #looked = null; // what a finger has chosen to read about. The next tap on it presses it

  /** `play(effect)` plays the sound of a menu. */
  constructor(root, game, play) {
    this.#root = root;
    this.#game = game;
    this.#play = play;
    root.addEventListener('focusin', () => this.#mark());
    addEventListener('pointerdown', ({ pointerType }) => {
      this.#keyboard = false;
      this.#finger = pointerType === 'touch';
      this.#wrote = this.#typing;
    }, true);
    root.addEventListener('click', (event) => { if (event.target === root && this.#finger) this.beside(event); });
    // The keyboard of a phone stays until a button has done its work: when it goes, the picture moves.
    root.addEventListener('mousedown', (event) => { if (this.#finger && this.#typing && event.target !== document.activeElement) event.preventDefault(); });
    addEventListener('pointermove', (event) => this.#moved(event), { capture: true, passive: true });
    // Other keys light nothing up: they are pressed in the story and in shortcuts too. The arrows are in `key`.
    addEventListener('keydown', ({ key, ctrlKey, metaKey }) => { if (key === 'Tab' && !ctrlKey && !metaKey) this.#toKeyboard(); }, true);
    addEventListener('blur', () => { this.#keyboard = false; this.#mark(); }); // Alt+Tab goes to another window
  }

  /** Show the controls of a menu, or none. */
  sync(screen) {
    const { name = '', buttons = [], fields = [] } = screen ? layout(screen, this.#game) : {};
    this.#current = new Map([...fields, ...buttons].map((control) => [control.id, control]));
    const signature = JSON.stringify([name, [...this.#current.values()].map(({ id, label, x, y, w, h, disabled, pressed, choices, value, type }) => (
      [id, label, x, y, w, h, disabled, pressed, choices, type !== 'text' && value]))]);
    const changed = screen !== this.#context || screen?.dialog !== this.#dialog;
    if (signature === this.#signature && !changed) return;
    this.#signature = signature;
    this.#context = screen;
    this.#dialog = screen?.dialog;
    this.#build(name);
    if (!this.#current.has(this.#hover)) this.#hover = null;
    if (changed || !this.#current.has(this.#looked)) this.#looked = null;
    if (screen && (changed || !this.#root.contains(document.activeElement))) this.#begin();
    this.#mark();
  }

  #build(name) {
    this.#root.hidden = this.#current.size === 0;
    if (name) this.#root.setAttribute('aria-label', name);
    else this.#root.removeAttribute('aria-label');
    for (const [id, element] of this.#elements) {
      const control = this.#current.get(id);
      if (control && element.dataset.kind === (control.type ?? 'button')) continue;
      element.remove();
      this.#elements.delete(id);
    }
    let previous = null;
    for (const [id, control] of this.#current) {
      const element = this.#elements.get(id) ?? this.#make(id, control);
      const { x, y, w, h, label, disabled, pressed, choices, value } = control;
      for (const [side, amount] of [['left', x / STAGE.width], ['top', y / STAGE.height], ['width', w / STAGE.width], ['height', h / STAGE.height]]) {
        element.style[side] = `${100 * amount}%`;
      }
      element.setAttribute('aria-label', control.hint ? `${label}. ${control.hint}` : label);
      if (!control.type) {
        element.toggleAttribute('aria-disabled', Boolean(disabled));
        if (disabled) element.setAttribute('aria-disabled', 'true');
        element.tabIndex = disabled ? -1 : 0; // it does not light up, so Tab passes it as the arrows do
        if (pressed === undefined) element.removeAttribute('aria-pressed');
        else element.setAttribute('aria-pressed', String(pressed));
      }
      if (choices) {
        element.replaceChildren(...choices.map((choice) => Object.assign(new Option(choice.label, choice.value), { lang: choice.lang })));
        element.value = value;
      }
      if (control.type === 'range') {
        element.value = value;
        element.setAttribute('aria-valuetext', control.said);
      }
      // Only move what is out of place: moving an element takes its focus away.
      const place = previous ? previous.nextSibling : this.#root.firstChild;
      if (place !== element) this.#root.insertBefore(element, place);
      previous = element;
    }
  }

  #make(id, control) {
    const element = document.createElement(!control.type ? 'button' : control.type === 'select' ? 'select' : 'input');
    element.dataset.kind = control.type ?? 'button';
    if (!control.type) {
      element.type = 'button';
      element.addEventListener('click', () => this.#press(id));
    } else {
      if (control.type === 'text') {
        Object.assign(element, { type: 'text', value: control.value, maxLength: control.most, autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' });
        element.classList.toggle('light', Boolean(control.light));
      } else if (control.type === 'range') {
        Object.assign(element, { type: 'range', min: 0, max: 1, step: control.step });
        element.addEventListener('change', () => this.#play(EFFECT.move)); // to hear how loud it is now
        this.#follow(element, id);
      }
      element.addEventListener(control.type === 'select' ? 'change' : 'input', () => this.#current.get(id)?.change(element.value));
    }
    if (!control.type || control.type === 'range') { // these are drawn, and the drawing lights up under the mouse
      element.addEventListener('pointerenter', (event) => {
        if (event.pointerType !== 'touch') this.#over(id);
      });
      element.addEventListener('pointerleave', () => { if (this.#hover === id) this.#over(null); });
    }
    this.#elements.set(id, element);
    return element;
  }

  /** On an iPhone only the handle of a slider can be dragged, and it is small. Here the whole slider follows a finger. */
  #follow(element, id) {
    element.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
    const slide = (event) => {
      if (event.pointerType !== 'touch') return;
      const { w } = this.#current.get(id);
      const before = element.value;
      element.value = (across(element, event) * w - HANDLE / 2) / (w - HANDLE);
      if (element.value !== before) element.dispatchEvent(new Event('input'));
    };
    element.addEventListener('pointerdown', slide);
    element.addEventListener('pointermove', slide);
    element.addEventListener('pointerup', ({ pointerType }) => { if (pointerType === 'touch') element.dispatchEvent(new Event('change')); });
  }

  #over(id) {
    this.#hover = id;
    this.#looked = null;
    if (id !== null && !this.#current.get(id)?.disabled) this.#play(EFFECT.move);
    this.#mark();
  }

  /** The mouse takes over from the keyboard. A browser also reports a move when only the page under the mouse changed. */
  #moved({ screenX, screenY, pointerType, target }) {
    const place = `${screenX},${screenY}`;
    if (place === this.#mouse) return;
    this.#mouse = place;
    if (!this.#keyboard) return;
    this.#keyboard = false;
    const [id, element] = [...this.#elements].find(([, other]) => other === target) ?? [];
    if (pointerType !== 'touch' && ['button', 'range'].includes(element?.dataset.kind)) this.#hover = id; // it was on it all the time
    this.#mark();
  }

  /** The keyboard takes over from the mouse and the finger: what it is on lights up, and nothing else. */
  #toKeyboard() {
    this.#keyboard = true;
    this.#hover = null;
    this.#looked = null;
    this.#mark();
  }

  /** What the drawing lights up: what a finger or the mouse is on, else what the keyboard is on. */
  #mark() {
    const focused = [...this.#elements].find(([, element]) => element === document.activeElement)?.[0];
    this.#game.over = this.#touched ?? this.#looked ?? this.#hover ?? (this.#keyboard ? focused ?? null : null);
  }

  #press(id) {
    const control = this.#current.get(id);
    if (!control) return;
    const read = !control.look || !this.#finger || this.#keyboard || this.#looked === id;
    this.#looked = read ? null : id;
    this.#mark();
    if (!read) {
      this.#play(EFFECT.move);
      return;
    }
    if (control.disabled) {
      this.#play(EFFECT.refuse);
      return;
    }
    this.#play(control.cancel ? EFFECT.cancel : EFFECT.decide);
    control.act();
  }

  /** On a phone the drawn buttons are small: a tap just beside one means it. */
  #nearest({ clientX: x, clientY: y }) {
    let best = null;
    let least = REACH;
    for (const [id, element] of this.#elements) {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      const away = Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
      if (away < least) [best, least] = [id, away];
    }
    return best;
  }

  get #typing() { return this.#root.contains(document.activeElement) && document.activeElement.type === 'text'; }

  /** A tap that hit no button. */
  beside(event) {
    if (this.#typing) {
      // The tap that chose the field ends up beside it too, because the picture moves then.
      if (this.#wrote) document.activeElement.blur(); // away with the phone's keyboard
      return;
    }
    const element = this.#elements.get(this.#nearest(event));
    if (element?.dataset.kind === 'button') element.click();
    else element?.focus();
  }

  /** Is a finger on a button? */
  get touched() { return this.#touched !== null; }

  /** A finger came down, or with null, it is gone or not tapping: the button it is on lights up. */
  touch(event) {
    this.#touched = event && this.#nearest(event);
    if (event && this.#touched !== this.#looked) this.#looked = null;
    this.#mark();
  }

  #begin() {
    const controls = [...this.#current.values()].filter(({ disabled }) => !disabled);
    const text = controls.find(({ type }) => type === 'text');
    const others = controls.filter((control) => control !== text);
    const start = others.find((control) => control.start) ?? others[0];
    const first = this.#finger ? start ?? text : text ?? start; // a phone's keyboard covers half the picture, so it waits for a tap on the field
    this.#elements.get(first?.id)?.focus({ preventScroll: true, focusVisible: this.#keyboard });
  }

  #first(wanted) { return [...this.#current.values()].find(wanted); }

  #pressFirst(wanted) {
    const control = this.#first(wanted);
    if (control) {
      this.#looked = control.id; // no need to read about it first
      this.#press(control.id);
    }
    return Boolean(control);
  }

  /** Where Escape leads from this menu: 'back', 'on' to another menu, or null when it has no button for it. */
  get way() {
    const control = this.#first(({ cancel, escape }) => cancel || escape);
    return control ? (control.cancel ? 'back' : 'on') : null;
  }

  /** What Escape and a right click do. False when the menu has no button for it. */
  cancel() { return this.#pressFirst(({ cancel, escape }) => cancel || escape); }

  /** Open the menu that Escape opens from this one, such as the System menu of her room. False when there is none. */
  menu() { return this.#pressFirst(({ escape }) => escape); }

  /** Turn to the next page (1) or the one before (-1). False when there is none. */
  turn(by) { return this.#pressFirst(({ turn, disabled }) => turn === by && !disabled); }

  /** Handle a key while a menu is open. */
  key(event) {
    const { key, target } = event;
    if (event.isComposing) return; // Enter belongs to the Japanese keyboard then
    const id = [...this.#elements].find(([, element]) => element === target)?.[0];
    const field = this.#current.get(id);
    if (key === 'Enter' && field?.enter) {
      event.preventDefault();
      this.#play(EFFECT.decide);
      field.enter();
      return;
    }
    if (key === 'Enter' && field?.type === 'select') {
      event.preventDefault();
      if (event.repeat) return;
      if (target.showPicker) target.showPicker();
      else { // Safari cannot open the list from here, so go on to the next one
        target.selectedIndex = (target.selectedIndex + 1) % target.length;
        target.dispatchEvent(new Event('change'));
      }
      return;
    }
    const direction = ARROWS[key];
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const press = key === 'Enter' || key === ' ';
    const lit = this.#game.over;
    if (field && !field.type && !field.unseen && (lit === null ? direction || press : press && lit !== id)) {
      // The button the keyboard is on is not lit up: nothing is yet, or the one under the mouse is, which a browser
      // would not press. The first key only shows where the keyboard is, and presses nothing unseen.
      event.preventDefault();
      if (event.repeat) return; // still held from the story
      this.#toKeyboard();
      this.#play(EFFECT.move);
      return;
    }
    if (!direction) return;
    if (field?.type === 'text' && direction[0]) return; // it needs these two itself
    this.#keyboard = true;
    if (field?.type === 'range' && direction[0]) { // so does a slider
      this.#mark();
      return;
    }
    if (['select', 'range'].includes(field?.type)) event.preventDefault(); // the arrows lead on and do not change the value
    const boxes = [...this.#elements].filter(([other]) => !this.#current.get(other)?.disabled)
      .map(([, element]) => Object.assign(element.getBoundingClientRect(), { element }));
    const from = boxes.find(({ element }) => element === target);
    const to = from ? neighbour(from, boxes, direction) : null;
    if (from && !to) return;
    event.preventDefault();
    if (!from) {
      this.#begin();
      return;
    }
    this.#hover = null;
    to.element.focus({ preventScroll: true, focusVisible: true });
    this.#play(EFFECT.move);
  }
}
