// Eigene Soundboards: selbst aufgenommene oder vom Handy geladene Klänge. Namen liegen in localStorage, Töne in IndexedDB;
// nichts davon verlässt das Gerät.
import { keepData, loadJson, saveJson } from './storage.js';
import { VoiceStore, toFloat, toInt16 } from './voice-store.js';
import { measureTake } from './voice.js';

const KEY = 'tarab.boards.v1'; // [{ id, name, clips: [{ id, name }] }]
const PEAK = 0.95;
const FADE = 0.008; // Sekunden, damit ein Schnitt mitten im Ton nicht knackt

const named = (x) => x && typeof x.id === 'string' && typeof x.name === 'string';
const isBoard = (b) => named(b) && Array.isArray(b.clips) && b.clips.every(named);

/** Mischt eine Tondatei auf eine Spur. */
export function toMono(buffer) {
  const mono = new Float32Array(buffer.length);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += data[i] / buffer.numberOfChannels;
  }
  return mono;
}

/** Schneidet from..to (Sekunden) heraus, gleicht die Lautstärke an und blendet die Ränder. null = dort ist nichts zu hören. */
export function cutClip(samples, rate, from, to) {
  const clip = samples.slice(Math.round(from * rate), Math.round(to * rate));
  const measured = measureTake(clip, rate);
  if (!measured) return null;
  const peak = clip.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  const gain = Math.min(measured.gain, PEAK / peak);
  const fade = Math.min(Math.round(FADE * rate), clip.length >> 1);
  for (let i = 0; i < clip.length; i++) clip[i] *= gain * Math.min(1, i / fade, (clip.length - 1 - i) / fade);
  return clip;
}

export class OwnBoards {
  #engine;
  #store;

  constructor(engine, store = new VoiceStore('klaenge')) {
    this.#engine = engine;
    this.#store = store;
    this.list = loadJson(KEY, [], Array.isArray).filter(isBoard);
  }

  /** Lädt die Töne aller Boards und löscht, was in keinem mehr vorkommt. Ergebnis: false, wenn der Speicher nicht lesbar ist. */
  async restore() {
    try {
      const used = new Set(this.list.flatMap((b) => b.clips.map((c) => c.id)));
      for (const id of await this.#store.ids()) {
        if (!used.has(id)) await this.#store.delete(id);
        else this.#provide(await this.#store.get(id));
      }
      return true;
    } catch (error) {
      console.warn('Eigene Klänge nicht lesbar:', error);
      return false;
    }
  }

  find(id) {
    return this.list.find((b) => b.id === id);
  }

  add(name) {
    const board = { id: newId(), name, clips: [] };
    this.list.push(board);
    saveJson(KEY, this.list);
    return board;
  }

  rename(board, name) {
    board.name = name;
    saveJson(KEY, this.list);
  }

  remove(board) {
    this.list = this.list.filter((b) => b !== board);
    saveJson(KEY, this.list);
    for (const clip of board.clips) this.#forget(clip.id);
  }

  /** Ergebnis: false, wenn der Klang nur bis zum Schließen der App bleibt. */
  async addClip(board, name, samples, rate) {
    const entry = { id: newId(), rate, pcm: toInt16(samples) };
    this.#provide(entry);
    board.clips.push({ id: entry.id, name });
    try {
      await this.#store.put(entry);
      keepData();
      return saveJson(KEY, this.list);
    } catch (error) {
      console.warn('Klang nicht gespeichert:', error);
      return false;
    }
  }

  removeClip(board, id) {
    board.clips = board.clips.filter((c) => c.id !== id);
    saveJson(KEY, this.list);
    this.#forget(id);
  }

  #provide({ id, rate, pcm }) {
    const buffer = this.#engine.ctx.createBuffer(1, pcm.length, rate);
    buffer.copyToChannel(toFloat(pcm), 0);
    this.#engine.sounds.set(id, { buffer, onset: 0 });
  }

  #forget(id) {
    this.#engine.sounds.delete(id);
    this.#store.delete(id).catch((error) => console.warn('Klang nicht gelöscht:', error)); // der nächste Start räumt nach
  }
}

const newId = () => `eigen-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
