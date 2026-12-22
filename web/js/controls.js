// Real buttons and fields over the drawn ones, so mouse, touch, keyboard and screen readers work as on any page.

import { EFFECT } from './parts.js';
import { STAGE } from './pen.js';
import { layout } from './screens.js';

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

  /** `play(effect)` plays the sound of a menu. */
  constructor(root, game, play) {
    this.#root = root;
    this.#game = game;
    this.#play = play;
    root.addEventListener('focusin', () => this.#mark());
    addEventListener('pointerdown', ({ pointerType }) => { this.#keyboard = false; this.#finger = pointerType === 'touch'; }, true);
    root.addEventListener('click', (event) => { if (event.target === root && this.#finger) this.#nearest(event); });
    addEventListener('pointermove', (event) => this.#moved(event), { capture: true, passive: true });
    // Other keys light nothing up: they are pressed in the story and in shortcuts too. The arrows are in `key`.
    addEventListener('keydown', ({ key, ctrlKey, metaKey }) => { if (key === 'Tab' && !ctrlKey && !metaKey) this.#keyboard = true; }, true);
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
        Object.assign(element, { type: 'text', value: control.value, maxLength: control.most, autocomplete: 'off', spellcheck: false });
        element.classList.toggle('light', Boolean(control.light));
      } else if (control.type === 'range') {
        Object.assign(element, { type: 'range', min: 0, max: 1, step: control.step });
        element.addEventListener('change', () => this.#play(EFFECT.move)); // to hear how loud it is now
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

  #over(id) {
    this.#hover = id;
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

  /** What the drawing lights up: what the mouse is on, else what the keyboard is on. */
  #mark() {
    const focused = [...this.#elements].find(([, element]) => element === document.activeElement)?.[0];
    this.#game.over = this.#hover ?? (this.#keyboard ? focused ?? null : null);
  }

  #press(id) {
    const control = this.#current.get(id);
    if (!control) return;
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
    for (const element of this.#elements.values()) {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      const away = Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
      if (away < least) [best, least] = [element, away];
    }
    if (best?.dataset.kind === 'button') best.click();
    else best?.focus();
  }

  #begin() {
    const controls = [...this.#current.values()].filter(({ disabled }) => !disabled);
    const first = controls.find(({ type }) => type === 'text') ?? controls.find(({ start }) => start) ?? controls[0];
    this.#elements.get(first?.id)?.focus({ preventScroll: true, focusVisible: this.#keyboard });
  }

  /** What Escape and a right click do. False when the menu has no button for it. */
  cancel() {
    const control = [...this.#current.values()].find(({ cancel, escape }) => cancel || escape);
    if (control) this.#press(control.id);
    return Boolean(control);
  }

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
    if (field && !field.type && this.#game.over === null && (direction || key === 'Enter' || key === ' ')) {
      // Nothing is lit up yet: the first key only shows where the keyboard is, and presses nothing unseen.
      event.preventDefault();
      if (event.repeat) return; // still held from the story
      this.#keyboard = true;
      this.#mark();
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
