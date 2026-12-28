// Ablage eigener Aufnahmen: IndexedDB auf diesem Gerät, 16 Bit mono. Nichts davon verlässt das Handy.
import { isOwnId } from './storage.js';

const DB = 'tarab';
const STORES = ['stimmen', 'klaenge', 'lieder']; // Gesang im Song, eigene Klänge fürs Soundboard, Originale zum Üben
const EDITION = 2; // erhöhen, wenn STORES wächst
const OPEN_TIMEOUT = 5000; // manche iPhone-Versionen lassen das Öffnen hängen

// Schleifen statt TypedArray.from mit Funktion: bei drei Minuten Gesang am Handy Zehntelsekunden statt Sekunden Stillstand
export function toInt16(samples) {
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < pcm.length; i++) pcm[i] = Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767);
  return pcm;
}

export function toFloat(pcm) {
  const samples = new Float32Array(pcm.length);
  for (let i = 0; i < samples.length; i++) samples[i] = pcm[i] / 32767;
  return samples;
}

const asPromise = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

/** Einträge: { id, rate, pcm } und was der Aufrufer sonst noch braucht. */
export class VoiceStore {
  #opening = null;
  #store;

  constructor(store = 'stimmen') {
    this.#store = store;
  }

  put(entry) {
    return this.#run('readwrite', (store) => store.put(entry, entry.id));
  }

  get(id) {
    return this.#run('readonly', (store) => store.get(id));
  }

  delete(id) {
    return this.#run('readwrite', (store) => store.delete(id));
  }

  ids() {
    return this.#run('readonly', (store) => store.getAllKeys());
  }

  async #run(mode, action) {
    let transaction;
    try {
      transaction = (await this.#open()).transaction(this.#store, mode);
    } catch (error) {
      if (error.name !== 'InvalidStateError') throw error;
      this.#opening = null; // Safari hat die Verbindung im Hintergrund gekappt
      transaction = (await this.#open()).transaction(this.#store, mode);
    }
    const finished = new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onabort = transaction.onerror = () => reject(transaction.error);
    });
    const [result] = await Promise.all([asPromise(action(transaction.objectStore(this.#store))), finished]);
    return result;
  }

  #open() {
    this.#opening ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(DB, EDITION);
      setTimeout(() => reject(new Error('Speicher antwortet nicht')), OPEN_TIMEOUT);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const name of STORES) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onclose = db.onversionchange = () => { db.close(); this.#opening = null; };
        resolve(db);
      };
    });
    this.#opening.catch(() => { this.#opening = null; });
    return this.#opening;
  }
}

/** Macht einen abgelegten Ton unter id spielbar. Ergebnis: false, wenn der Eintrag fehlt oder beschädigt ist. */
export function provide({ ctx, sounds }, id, entry) {
  try {
    const samples = toFloat(entry.pcm);
    const buffer = ctx.createBuffer(1, samples.length, entry.rate);
    buffer.copyToChannel(samples, 0);
    sounds.set(id, { buffer, onset: 0 });
    return true;
  } catch (error) {
    console.warn('Eigener Ton nicht lesbar:', error);
    return false;
  }
}

/** Verbindet Ablage, Klang-Engine und Studio: lädt Stimmen beim Start und löscht, was in keinem Song mehr vorkommt. */
export class VoiceLibrary {
  #engine;
  #studio;
  #store;
  #known = new Set(); // Kennungen, die auf dem Gerät liegen

  constructor(engine, studio, store = new VoiceStore()) {
    this.#engine = engine;
    this.#studio = studio;
    this.#store = store;
    studio.addEventListener('change', () => this.#tidy());
  }

  /** Lädt die Stimmen des gespeicherten Songs. lost = Spuren ohne lesbare Tondaten (entfernt), locked = Speicher nicht lesbar. */
  async restore() {
    const tracks = this.#studio.tracks.filter((t) => t.events[0].type === 'voice');
    let lost = 0;
    try {
      const ids = (await this.#store.ids()).filter(isOwnId);
      for (const id of ids) this.#known.add(id);
      for (const track of tracks) {
        const { id } = track.events[0];
        if (ids.includes(id) && provide(this.#engine, id, await this.#store.get(id))) continue;
        if (this.#studio.tracks.includes(track)) {
          this.#studio.remove(track.id);
          lost++;
        }
      }
      this.#tidy();
      return { lost, locked: false };
    } catch (error) {
      console.warn('Gespeicherte Stimmen nicht lesbar:', error);
      return { lost, locked: tracks.length > 0 }; // Spuren behalten: vielleicht klappt es beim nächsten Öffnen
    }
  }

  /** Macht eine neue Aufnahme spielbar und legt sie ab. Ergebnis: false, wenn der Browser das Speichern verweigert. */
  async add(id, samples, rate) {
    const entry = { id, rate, pcm: toInt16(samples) };
    provide(this.#engine, id, entry);
    this.#known.add(id);
    try {
      await this.#store.put(entry);
      return true;
    } catch (error) {
      console.warn('Stimme nicht gespeichert:', error); // bleibt bis zum Schließen der App spielbar
      return false;
    }
  }

  #tidy() {
    const used = new Set(this.#studio.tracks.flatMap((t) => (t.events[0].type === 'voice' ? t.events[0].id : [])));
    for (const id of this.#known) {
      if (used.has(id)) continue;
      this.#known.delete(id);
      this.#engine.sounds.delete(id);
      this.#store.delete(id).catch((error) => console.warn('Stimme nicht gelöscht:', error)); // nächster Start räumt nach
    }
  }
}
