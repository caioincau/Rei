// One channel each for music, effects, voices, the sound of a movie and the sounds of menus.
// A new sound on a channel replaces the old one. `player` is the music player, which music switched off does not silence.

// The builder repeats the start of each loop after its end. Looping a little late
// lands inside that repeat, so a decoder's few ms of MP3 padding cannot be heard.
const LOOP_SHIFT = 0.1;

// In decibels. The three levels of the PS2's options screen.
const OFF = -Infinity;
const MUSIC = { off: OFF, low: -20, middle: -10, high: -2 };
const REST = { off: OFF, low: -12, middle: -6, high: 0 };
const HEADROOM = -3; // music, voice and an effect together would clip at the highest level

const factor = (decibels) => 10 ** (decibels / 20);

export class Sound {
  #channels = new Map(); // channel: { node, gain, id, more, offset, since }
  #held = []; // what `release` plays on
  #get;
  #gains;

  /** `get(id)` gives a decoded sound, { buffer, loop, gain }. `gain`, in decibels, brings the versions' voices to one level. */
  constructor(get) {
    this.#get = get;
    this.context = new AudioContext();
    this.output = new GainNode(this.context, { channelCount: 2, channelCountMode: 'explicit' });
    this.output.connect(this.context.destination);
    this.#gains = Object.fromEntries(['bgm', 'se', 'voice', 'movie', 'menu', 'player'].map((channel) => {
      const gain = new GainNode(this.context);
      gain.connect(this.output);
      return [channel, gain];
    }));
  }

  /** `options`: the levels of bgm, se and voice, and output mono or stereo. `volume`: 0 to 1, for everything. */
  set({ bgm, se, voice, output }, volume) {
    this.output.channelCount = output === 'mono' ? 1 : 2;
    this.output.gain.value = volume * volume * factor(HEADROOM); // the square is closer to how loudness is heard
    for (const [channel, level] of Object.entries({ bgm: MUSIC[bgm], se: REST[se], voice: REST[voice], movie: REST[se], menu: REST[se], player: MUSIC.high })) {
      this.#gains[channel].gain.value = factor(level);
    }
  }

  decode(data) { return this.context.decodeAudioData(data); }

  /** Play a sound from `offset` seconds on, and `more` after it. */
  play(channel, id, offset = 0, more = []) {
    this.stop(channel);
    const sound = this.#get(id);
    if (!sound) return;
    const { buffer, loop, gain = 0 } = sound;
    const node = new AudioBufferSourceNode(this.context, { buffer });
    if (loop) {
      node.loop = true;
      node.loopStart = loop[0] + LOOP_SHIFT;
      node.loopEnd = loop[1] + LOOP_SHIFT;
    }
    const level = new GainNode(this.context, { gain: factor(gain) });
    node.connect(level).connect(this.#gains[channel]);
    node.onended = () => {
      if (this.#channels.get(channel)?.node !== node) return;
      this.#channels.delete(channel);
      if (more.length) this.play(channel, more[0], 0, more.slice(1));
    };
    node.start(0, offset);
    this.#channels.set(channel, { node, gain: level.gain, id, more, offset, since: this.context.currentTime });
  }

  /** The id of what a channel plays. */
  playing(channel) { return this.#channels.get(channel)?.id; }

  /** The seconds a channel has played its sound, counting on through its loops. */
  time(channel) {
    const { offset, since } = this.#channels.get(channel) ?? {};
    return since === undefined ? 0 : offset + this.context.currentTime - since;
  }

  /** Let a channel's sound die away. It has to be stopped then. */
  fade(channel, seconds) {
    const { gain } = this.#channels.get(channel) ?? {};
    gain?.setValueAtTime(gain.value, this.context.currentTime).linearRampToValueAtTime(0, this.context.currentTime + seconds);
  }

  stop(channel) {
    this.#channels.get(channel)?.node.stop();
    this.#channels.delete(channel);
  }

  stopAll() {
    this.#held.length = 0;
    for (const channel of [...this.#channels.keys()]) this.stop(channel);
  }

  /** Stop effects and voices where they are, none of which repeat. Music plays on, and a movie starts its sound itself. */
  hold() {
    for (const channel of ['se', 'voice']) {
      const { id, more } = this.#channels.get(channel) ?? {};
      if (id) this.#held.push([channel, id, this.time(channel), more]);
      this.stop(channel);
    }
    this.stop('movie');
  }

  /** Go on with what was held. */
  release() {
    for (const sound of this.#held.splice(0)) this.play(...sound);
  }
}
