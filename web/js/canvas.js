// Stands between the game's drawing and the canvas. The game draws every frame anew, and mostly the same picture as
// before. Here a frame is written down first, and painted only when it differs from the one that is on the canvas.

/** What the game draws with. Anything else has to be added here: using it without fails at once. */
const CALLS = ['arc', 'beginPath', 'clip', 'closePath', 'drawImage', 'fill', 'fillRect', 'fillText', 'lineTo', 'moveTo', 'rect', 'setTransform', 'stroke', 'strokeRect', 'strokeText'];
const SETTINGS = ['fillStyle', 'font', 'globalAlpha', 'globalCompositeOperation', 'imageSmoothingEnabled', 'imageSmoothingQuality',
  'lineJoin', 'lineWidth', 'strokeStyle', 'textAlign', 'textBaseline'];
const SET = -1; // in the place of the number of arguments

/** A 2D context for the game to draw on, between `begin` and `end`. */
export class Canvas {
  #context;
  #settings;
  #saved = [];
  #notes = []; // one after another: a name, the number of arguments, the arguments
  #at = 0;
  #same = false; // so far this frame is like the last one
  #painted = false; // the notes are what is on the canvas

  constructor(context) {
    this.#context = context;
    this.#settings = Object.fromEntries(SETTINGS.map((name) => [name, context[name]]));
    Object.preventExtensions(this);
  }

  static {
    for (const name of CALLS) {
      this.prototype[name] = function call(...values) {
        this.#note(name);
        this.#note(values.length);
        for (const value of values) this.#note(value);
        if (values[0] instanceof HTMLVideoElement) this.#same = false; // the same film, but another picture of it
      };
    }
    for (const name of SETTINGS) {
      Object.defineProperty(this.prototype, name, {
        get() { return this.#settings[name]; },
        set(value) {
          if (name === 'globalAlpha' && !(value >= 0 && value <= 1)) return; // a real canvas passes over these too
          this.#settings[name] = value;
          this.#note(name);
          this.#note(SET);
          this.#note(value);
        },
      });
    }
  }

  #note(value) {
    if (this.#notes[this.#at] !== value) this.#same = false;
    this.#notes[this.#at++] = value;
  }

  save() {
    this.#saved.push({ ...this.#settings });
    this.#note('save');
    this.#note(0);
  }

  restore() {
    this.#settings = this.#saved.pop() ?? this.#settings;
    this.#note('restore');
    this.#note(0);
  }

  measureText(string) {
    this.#context.font = this.#settings.font;
    return this.#context.measureText(string);
  }

  begin() {
    this.#same = this.#painted;
    this.#painted = false;
    this.#at = 0;
  }

  /** The frame is complete. True when it had to be painted. */
  end() {
    const same = this.#same && this.#at === this.#notes.length;
    this.#painted = true;
    if (same) return false;
    this.#notes.length = this.#at;
    this.#paint();
    return true;
  }

  /** The canvas was cleared: paint the next frame whatever it is. */
  forget() { this.#painted = false; }

  #paint() {
    const [context, notes] = [this.#context, this.#notes];
    for (let i = 0; i < notes.length;) {
      const name = notes[i++];
      const count = notes[i++];
      if (count === SET) context[name] = notes[i++];
      else context[name](...notes.slice(i, i += count));
    }
  }
}
