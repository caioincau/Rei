// Fetches pictures, sounds and movies by name and keeps them decoded, up to a limit. What the game waits
// for comes first; what a script will need soon is fetched meanwhile.

const URGENT = 12; // requests at once
const SOON = 6;
const TRIES = 4;
const MOST = 256 * 2 ** 20; // bytes of decoded pictures and sounds
const KIND = { webp: 'image', mp3: 'sound', mp4: 'movie' };

async function fetchOk(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw Object.assign(new Error(`${url} (${response.status})`), { lost: response.status === 404 });
  return response;
}

/**
 * Data of the game. index.html preloads some of it, and only a request like the one of its <link> picks that up. Safari
 * would fetch it twice with any other mode, or with `crossorigin` on the <link>.
 */
export async function json(url, options) {
  return (await fetchOk(url, { mode: 'no-cors', credentials: 'include', ...options })).json();
}

const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });

export class Assets {
  #manifest;
  #decodeSound;
  #onFail;
  #renew;
  #renewing = null;
  #kept = new Map(); // id: { entry, bytes }, the one used longest ago first
  #bytes = 0;
  #always;
  #language;
  #shown = new Map(); // name: the id last given for it
  #urgent = [];
  #soon = [];
  #running = new Map(); // id: { urgent, stop }
  #failed = new Set();
  #unknown = new Set();

  /**
   * `decodeSound(arrayBuffer)` gives an AudioBuffer. `onFail()` is called when something the game waits for did not come.
   * `renew()` fetches the list of files again. `always`: what every scene needs. It is never put away.
   * `language()`: the one whose pictures the game shows. A picture with words in it has a file of its own for a language, `id.en`.
   */
  constructor(manifest, { decodeSound, onFail, renew, always = [], language = () => '' }) {
    this.#manifest = manifest;
    this.#always = always;
    this.#language = language;
    this.#decodeSound = decodeSound;
    this.#onFail = onFail;
    this.#renew = renew;
  }

  /** The file for a name: the one with words in the player's language, if there is one. */
  #named(id) {
    const translated = `${id}.${this.#language()}`;
    return translated in this.#manifest ? translated : id;
  }

  // A movie's sound is a file of its own.
  #parts(id) {
    const sound = `${id}_sound`;
    return sound in this.#manifest ? [this.#named(id), sound] : [this.#named(id)];
  }

  #known(id) {
    if (id in this.#manifest) return true;
    if (!this.#unknown.has(id)) console.error(`There is no file ${id}`);
    this.#unknown.add(id);
    return false;
  }

  /** Can it be shown now? A name without a file counts, so a game never waits for it. */
  ready(id) { return this.#parts(id).every((part) => this.#kept.has(part) || !this.#known(part)); }

  /** Fetch these. `soon`: they are not needed yet. */
  want(ids, { soon = false } = {}) {
    for (const id of ids.flatMap((name) => this.#parts(name))) {
      if (this.#kept.has(id) || !this.#known(id)) continue;
      if (!soon) this.#failed.delete(id);
      const running = this.#running.get(id);
      if (running && !soon) running.urgent = true; // now it may not fail without a word
      if (running || this.#urgent.includes(id)) continue;
      if (soon) {
        if (!this.#soon.includes(id)) this.#soon.push(id);
      } else {
        this.#soon = this.#soon.filter((other) => other !== id);
        this.#urgent.push(id);
      }
    }
    this.#work();
  }

  /** The game does not wait for these any longer. */
  leave(ids) {
    for (const id of ids.flatMap((name) => this.#parts(name))) {
      this.#urgent = this.#urgent.filter((other) => other !== id);
      this.#failed.delete(id);
      const running = this.#running.get(id);
      if (!running) continue;
      running.urgent = false;
      running.stop.abort();
      this.#running.delete(id); // so that it can be asked for again at once
    }
  }

  /**
   * The decoded file: its manifest entry with `image`, `buffer` or `blob`. Undefined while it is not here,
   * but after a change of the language the one shown before stays until the new one has come.
   */
  get(name) {
    const id = this.#named(name);
    const item = this.#kept.get(id);
    if (!item) {
      if (!this.#failed.has(id)) this.want([name]);
      return this.#kept.get(this.#shown.get(name))?.entry;
    }
    this.#shown.set(name, id);
    this.#kept.delete(id);
    this.#kept.set(id, item);
    return item.entry;
  }

  /** The address of a file, for a page element that loads it itself. */
  source(id) { return this.#manifest[this.#named(id)]?.src; }

  get failed() { return this.#failed.size > 0; }

  retry() { this.want([...this.#failed]); }

  #work() {
    while ((this.#urgent.length && this.#running.size < URGENT) || (this.#soon.length && this.#running.size < SOON)) {
      const urgent = this.#urgent.length > 0;
      this.#load((urgent ? this.#urgent : this.#soon).shift(), urgent);
    }
  }

  async #load(id, urgent) {
    const job = { urgent, stop: new AbortController() };
    this.#running.set(id, job);
    try {
      const file = await this.#fetch(id, job);
      if (file) this.#keep(id, file);
    } catch (error) {
      if (!job.stop.signal.aborted) console.error(error);
      if (job.urgent) {
        this.#failed.add(id);
        this.#onFail();
      }
    } finally {
      if (this.#running.get(id) === job) this.#running.delete(id);
      this.#work();
    }
  }

  async #fetch(id, job) {
    for (let attempt = 1; ; attempt++) {
      const entry = this.#manifest[id];
      if (!entry) return null;
      try {
        const response = await fetchOk(entry.src, { signal: job.stop.signal, priority: job.urgent ? 'auto' : 'low' });
        return await this.#decode(entry, response);
      } catch (error) {
        if (error.lost) await this.#replace(id, entry, error);
        else if (attempt >= TRIES || !job.urgent) throw error;
        else await pause(500 * 2 ** attempt);
      }
    }
  }

  /**
   * The server does not have this file. When the game was updated meanwhile, the new list has its new name.
   * Otherwise it is gone, and the game goes on without it.
   */
  async #replace(id, entry, error) {
    if (this.#manifest[id] === entry) {
      this.#renewing ??= this.#renew().finally(() => { this.#renewing = null; });
      const list = await this.#renewing;
      if (list[id]?.src !== entry.src) this.#manifest = list;
    }
    if (this.#manifest[id]?.src !== entry.src) return;
    console.error(error);
    const { [id]: gone, ...rest } = this.#manifest;
    this.#manifest = rest;
  }

  async #decode(entry, response) {
    const kind = KIND[entry.src.split('.').pop()];
    if (kind === 'sound') {
      const buffer = await this.#decodeSound(await response.arrayBuffer());
      return [{ ...entry, buffer }, buffer.length * buffer.numberOfChannels * 4];
    }
    const blob = await response.blob();
    // Movies play from memory: Cloudflare Pages cannot serve the partial files Safari asks for.
    if (kind === 'movie') return [{ ...entry, blob }, blob.size];
    const image = new Image();
    image.src = URL.createObjectURL(blob);
    try {
      await image.decode();
    } finally {
      URL.revokeObjectURL(image.src);
    }
    return [{ ...entry, image }, image.naturalWidth * image.naturalHeight * 4];
  }

  #keep(id, [entry, bytes]) {
    this.#kept.set(id, { entry, bytes });
    this.#bytes += bytes;
    if (this.#bytes <= MOST) return;
    const always = new Set(this.#always.map((name) => this.#named(name)));
    for (const [other, item] of this.#kept) {
      if (this.#bytes <= MOST || other === id) break;
      if (always.has(other)) continue;
      this.#kept.delete(other);
      this.#bytes -= item.bytes;
    }
  }
}
