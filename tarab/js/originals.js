// Originale zu den dazugeholten Songs: Damit man das Lied beim Üben wiedererkennt, läuft die Aufnahme mit den Noten mit.
// Sie liegt in IndexedDB auf diesem Gerät. Im Arbeitsspeicher ist immer nur der gerade geöffnete Song.
import { isOwnId, keepData } from './storage.js';
import { stretch, together } from './stretch.js';
import { measureTake } from './voice.js';
import { VoiceStore, toFloat, toInt16 } from './voice-store.js';

export class Originals {
  #ctx;
  #store;
  #open = {}; // { id, tracks, rate, level, buffers: Tempo -> AudioBuffer }

  constructor(ctx, store = new VoiceStore('lieder')) {
    this.#ctx = ctx;
    this.#store = store;
  }

  /** tracks = Tonspuren, die zusammen das Lied ergeben */
  #hold(id, tracks, rate) {
    this.#open = { id, tracks, rate, level: measureTake(together(tracks), rate)?.gain ?? 1, buffers: new Map() };
  }

  /** Faktor, mit dem die geöffnete Aufnahme so laut ist wie jede andere: manche Dateien sind viermal so laut wie andere. */
  get level() { return this.#open.level ?? 1; }

  /** Legt eine Aufnahme ab. Ergebnis: false, wenn sie nur bis zum nächsten geöffneten Song bleibt. */
  async add(id, samples, rate) {
    this.#hold(id, [samples], rate);
    try {
      await this.#store.put({ id, rate, pcm: toInt16(samples) });
      keepData();
      return true;
    } catch (error) {
      console.warn('Original nicht gespeichert:', error);
      return false;
    }
  }

  /** Legt eine MP3 ab, ohne sie zu entpacken. Ihre Kanäle sind Tonspuren, kein Stereo: die letzte ist die Stimme zum Mitspielen. */
  async addFile(id, mp3) {
    await this.#store.put({ id, mp3 });
    keepData();
  }

  /** Kennungen aller abgelegten Aufnahmen. */
  ids() { return this.#store.ids(); }

  /** Die Aufnahme im Tempo speed, spielfertig, je Tonspur ein Kanal. undefined, wenn sie fehlt oder nicht lesbar ist. */
  async get(id, speed, onProgress) {
    if (this.#open.id !== id) {
      try {
        const { pcm, rate, mp3 } = await this.#store.get(id);
        if (mp3) {
          const sound = await this.#ctx.decodeAudioData(mp3);
          this.#hold(id, Array.from({ length: sound.numberOfChannels }, (_, c) => sound.getChannelData(c)), sound.sampleRate);
          this.#open.buffers.set(1, sound);
        } else this.#hold(id, [toFloat(pcm)], rate);
      } catch (error) {
        console.warn('Original nicht lesbar:', error);
        return undefined;
      }
    }
    const { tracks, rate, buffers } = this.#open;
    if (!buffers.has(speed)) {
      const sound = speed === 1 ? tracks : await stretch(tracks, rate, speed, onProgress);
      const buffer = this.#ctx.createBuffer(sound.length, sound[0].length, rate);
      sound.forEach((track, c) => buffer.copyToChannel(track, c));
      buffers.set(speed, buffer);
    }
    return buffers.get(speed);
  }

  /** Die ganze Aufnahme in einer Tonspur: { samples, rate }. undefined, wenn sie fehlt oder nicht lesbar ist. */
  async whole(id) {
    if (!await this.get(id, 1)) return undefined;
    const { tracks, rate } = this.#open;
    return { samples: together(tracks), rate };
  }

  /** Löscht, was zu keinem Song mehr gehört. */
  async tidy(used) {
    try {
      for (const id of await this.#store.ids()) if (isOwnId(id) && !used.has(id)) await this.#store.delete(id);
    } catch (error) {
      console.warn('Originale nicht aufgeräumt:', error); // nächster Start räumt nach
    }
  }
}
