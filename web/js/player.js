// The music player of the Album menu: one tune after another on a channel of its own.
// A tune with a loop plays to the end of the loop and dies away, or goes round for ever when only it repeats.

import { inside } from './parts.js';

const CHANNEL = 'player';
const FADE = 4; // seconds in which a loop dies away
const BACK = 3; // seconds after which `previous` begins the same tune again

/** Every tune, in the order of the list. ui:music.<tune> is its name. */
export const TUNES = [
  'eva_op_sound', 'ds_zend', 'bgm15', 'bgm12', 'bgm6', 'bgm3', 'bgm13', 'bgm0', 'bgm10',
  'bgm5', 'bgm14', 'bgm9', 'bgm16', 'bgm7', 'bgm8', 'bgm1', 'bgm2', 'bgm11',
  'bgm4', 'bgm17', 'ds_quiz_bgm_title', 'ds_quiz_bgm_select', 'ds_quiz_bgm_squventure', 'ds_quiz_bgm_squventure2', 'ds_quiz_bgm_result',
];

export class Player {
  tune = null; // the id of the one that is on, playing or not
  state = 'stopped'; // or loading, playing, paused
  #sound;
  #assets;
  #options;
  #at = 0; // where it goes on from, while it does not play
  #lap = 0; // how often its loop has gone round
  #over = Infinity; // when the loop has died away, on the channel's clock

  /** `options()`: the player's settings, of which this needs `repeat`: all, one or off. */
  constructor(sound, assets, options) {
    this.#sound = sound;
    this.#assets = assets;
    this.#options = options;
  }

  /** On, or about to be. */
  get on() { return this.state === 'playing' || this.state === 'loading'; }

  get #file() { return this.tune && this.#assets.ready(this.tune) ? this.#assets.get(this.tune) : null; }

  /** Seconds, 0 while the tune is not here yet. */
  get length() {
    const { loop, buffer } = this.#file ?? {};
    return loop?.[1] ?? buffer?.duration ?? 0;
  }

  get position() {
    if (this.state !== 'playing') return this.#at;
    const { loop } = this.#file ?? {};
    const time = this.#sound.time(CHANNEL);
    if (!loop || time < loop[1]) return Math.min(time, this.length);
    return this.#over < Infinity ? loop[1] : loop[0] + ((time - loop[0]) % (loop[1] - loop[0]));
  }

  play(tune, at = 0) {
    if (this.tune !== tune && this.state === 'loading') this.#assets.leave([this.tune]);
    this.#sound.stop(CHANNEL);
    Object.assign(this, { tune, state: 'loading' });
    this.#at = at;
    this.#assets.want([tune]);
    this.tick();
  }

  /** Play, pause, or go on. */
  toggle() {
    if (this.on) this.#hold('paused', this.position);
    else this.play(this.tune ?? TUNES[0], this.#at);
  }

  stop() { this.#hold('stopped', 0); }

  #hold(state, at) {
    if (this.state === 'loading') this.#assets.leave([this.tune]);
    this.#sound.stop(CHANNEL);
    this.state = state;
    this.#at = at;
  }

  /** To a part of the tune, from 0 to 1. */
  seek(part) {
    const at = inside(part, 0, 0.999) * this.length;
    if (this.state === 'playing') this.play(this.tune, at);
    else this.#at = at;
  }

  /** The next tune, or with -1 the one before. */
  skip(by) {
    if (by < 0 && this.position > BACK) {
      this.#move(this.tune);
      return;
    }
    const at = TUNES.indexOf(this.tune);
    this.#move(TUNES[(at + by + TUNES.length + (at < 0 && by < 0 ? 1 : 0)) % TUNES.length]);
  }

  /** Another tune, which plays if one was playing. */
  #move(tune) {
    if (this.on) this.play(tune);
    else Object.assign(this, { tune, state: 'stopped' });
    if (!this.on) this.#at = 0;
  }

  /** Once a frame. */
  tick() {
    if (this.state === 'loading' && this.#assets.ready(this.tune)) {
      this.#sound.play(CHANNEL, this.tune, this.#at);
      this.#lap = 0;
      this.#over = Infinity;
      this.state = 'playing';
    }
    if (this.state !== 'playing') return;
    const { repeat } = this.#options();
    const loop = this.#file?.loop;
    const time = this.#sound.time(CHANNEL);
    const lap = loop ? Math.max(0, Math.floor((time - loop[0]) / (loop[1] - loop[0]))) : 0;
    if (lap > this.#lap && repeat !== 'one' && this.#over === Infinity) {
      this.#sound.fade(CHANNEL, FADE);
      this.#over = time + FADE;
    }
    this.#lap = lap;
    if (this.#sound.playing(CHANNEL) !== undefined && time < this.#over) return;
    if (repeat === 'one') this.play(this.tune);
    else if (repeat === 'all' || this.tune !== TUNES.at(-1)) this.skip(1);
    else this.stop();
  }
}
