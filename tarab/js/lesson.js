// Lernmodus: macht aus Liedern spielbare Noten und führt durch eine Übung. Reine Logik ohne Audio und ohne DOM.
// Zeiten in Schlägen, Schlag 0 ist die erste Eins; ein Auftakt liegt davor.

import { INSTRUMENTS } from './samples.js';
import { isName, within } from './storage.js';
import { isBlack, keyOf } from './theory.js';
import { guessMelody } from './midi.js';

export const WINDOW = 0.2; // Sekunden, die ein Ton im Takt daneben liegen darf
const MIN_WHITES = 8; // mindestens eine Oktave zeigen
const LAST = 100000; // Schläge: weit hinter dem Ende des längsten Songs; das Zeichnen zählt sie einzeln ab
const CHORD = 0.06; // Schläge: was dichter zusammen liegt, gilt als gleichzeitig

/** [[Tonhöhe oder null, Länge], …] -> [{ beat, midi, beats }] */
export function fromSequence(sequence, upbeat = 0) {
  let beat = -upbeat;
  const notes = [];
  for (const [midi, beats] of sequence) {
    if (midi !== null) notes.push({ beat, midi, beats });
    beat += beats;
  }
  return notes;
}

/** Oberstimme aus mehrstimmigem Spiel: je Anschlag der höchste Ton, Begleitung unter liegenden Tönen entfällt. */
export function melody(notes) {
  const line = [];
  for (const note of [...notes].sort((a, b) => a.beat - b.beat)) {
    const last = line.at(-1);
    if (last && note.beat - last.beat < CHORD) {
      if (note.midi > last.midi) line[line.length - 1] = { ...note };
      continue;
    }
    if (last && note.midi < last.midi && note.beat + note.beats <= last.beat + last.beats + 0.01) continue;
    line.push({ ...note });
  }
  line.forEach((note, i) => { if (line[i + 1]) note.beats = Math.min(note.beats, line[i + 1].beat - note.beat); });
  return line;
}

const enough = (notes) => notes.length >= 4;

/** Eine Studio-Spur als Übungsstück; undefined, wenn sie keine Melodie enthält. */
export function pieceFromTrack({ id, name, inst, events, grid }) {
  const rate = (grid?.bpm ?? 100) / 60;
  const played = events.filter((e) => e.type === 'note');
  const notes = melody(played.map((e) => ({ beat: (e.t - (grid?.start ?? 0)) * rate, midi: e.midi, beats: e.dur * rate })));
  if (!enough(notes)) return undefined;
  const heard = played[0].inst ?? inst;
  return { id: `spur-${id}`, name, inst: INSTRUMENTS[heard] ? heard : 'org', bpm: rate * 60, rhythm: null, parts: [{ name, notes }], part: 0 };
}

/** Eine gelesene MIDI-Datei als Übungsstück, beginnend mit dem Takt der ersten Note. */
export function pieceFromMidi({ bpm, quarters, tracks }, name) {
  const lines = tracks.map((t) => ({ name: t.name, notes: melody(t.notes.filter((n) => n.beat + n.beats < LAST)) })).filter((t) => enough(t.notes));
  if (!lines.length) throw new Error('In der Datei ist keine Melodie zum Üben.');
  const parts = lines.map((line, i) => {
    const skip = Math.floor(line.notes[0].beat / quarters) * quarters;
    const round = (n) => Math.round(n * 1000) / 1000;
    return { name: line.name || `Spur ${i + 1}`, notes: line.notes.map((n) => ({ beat: round(n.beat - skip), midi: n.midi, beats: round(n.beats) })) };
  });
  // Unter gerade Takte passt der Dabke-Rhythmus, unter andere keiner
  return { name, inst: 'org', bpm, rhythm: quarters % 2 ? null : 'dabke', parts, part: guessMelody(parts) };
}

/* Gespeicherte Lieder und Ergebnisse prüfen */
const isNote = (n) => Boolean(n) && within(n.beat, -LAST, LAST) && within(n.beats, 0, LAST) && n.beats > 0 && within(n.midi, 0, 127);
const isPart = (part) => typeof part?.name === 'string' && Array.isArray(part.notes) && part.notes.length > 0 && part.notes.every(isNote);
export const isPiece = (p) => Boolean(p) && typeof p.id === 'string' && typeof p.name === 'string' && isName(p.inst) && Boolean(INSTRUMENTS[p.inst])
  && within(p.bpm, 1, 999) && Array.isArray(p.parts) && p.parts.every(isPart) && Number.isInteger(p.part) && Boolean(p.parts[p.part])
  && (p.original === undefined || p.original === true) && (p.tune === undefined || within(p.tune, -1, 1));
export const isResult = (r) => within(r?.stars, 0, 3) && within(r?.share, 0, 1);

/** Fügt nach der Note index eine gleich hohe ein: in die Lücke dahinter, sonst teilen sich beide ihre Länge. */
export function insertAfter(notes, index) {
  const note = notes[index];
  const end = note.beat + note.beats;
  const gap = (notes[index + 1]?.beat ?? end + note.beats) - end;
  const added = gap < CHORD * 2
    ? [{ ...note, beats: note.beats / 2 }, { ...note, beat: note.beat + note.beats / 2, beats: note.beats / 2 }]
    : [note, { ...note, beat: end, beats: Math.min(gap, note.beats) }];
  return [...notes.slice(0, index), ...added, ...notes.slice(index + 1)];
}

/** Tasten zu den Noten; was außerhalb von from bis to liegt, rückt um Oktaven herein. */
export const placeIn = (notes, from, to) => notes.map((note) => {
  let { midi } = note;
  while (keyOf(midi) < from) midi += 12;
  while (keyOf(midi) > to) midi -= 12;
  return { ...note, midi, key: keyOf(midi) };
});

/** Tastenbereich für ein Lied mit den Noten darin. minWhites = so viele weiße Tasten sind mindestens zu sehen. */
export function fit(notes, maxWhites, minWhites = MIN_WHITES) {
  const keys = notes.map((n) => keyOf(n.midi));
  const white = (key, step) => (isBlack(key) ? key + step : key);
  const next = (key, step) => white(key + step, step);
  const count = (a, b) => { let n = 0; for (let k = a; k <= b; k++) if (!isBlack(k)) n++; return n; };
  let from = white(Math.min(...keys), -1);
  let to = white(Math.max(...keys), 1);

  if (count(from, to) > maxWhites) {
    let best = -1;
    let range;
    for (let low = from; count(low, to) >= maxWhites; low = next(low, 1)) {
      let high = low;
      for (let i = 1; i < maxWhites; i++) high = next(high, 1);
      const inside = keys.filter((k) => k >= low && k <= high).length;
      if (inside > best) { best = inside; range = [low, high]; }
    }
    [from, to] = range;
  }
  for (let up = true; count(from, to) < Math.min(minWhites, maxWhites); up = !up) {
    if (up) to = next(to, 1); else from = next(from, -1);
  }
  return { notes: placeIn(notes, from, to), from, to };
}

/**
 * Eine laufende Übung.
 * wait: die Noten warten auf die richtige Taste, tempo: alles läuft im Takt, listen: die App spielt vor.
 */
export class Lesson {
  #origin = 0; // Audio-Zeit, zu der es bei start losgeht
  #last = 0;
  #handed = 0; // so viele Noten hat upcoming() schon herausgegeben

  constructor(notes, { mode, bpm, start }) {
    this.notes = notes.map((n) => ({ ...n, state: 'open' }));
    this.mode = mode;
    this.rate = bpm / 60; // Schläge pro Sekunde
    this.start = start;
    this.position = start;
    this.wrong = 0;
    this.streak = 0; // richtige Töne in Folge
    this.longest = 0;
    this.end = Math.max(...notes.map((n) => n.beat + n.beats));
  }

  begin(when) {
    this.#origin = when;
    this.#last = when;
  }

  /** Nächste noch nicht gespielte Note. */
  get next() {
    return this.notes.find((n) => n.state === 'open');
  }

  get done() {
    return this.mode === 'wait' ? !this.next && this.position >= this.end : this.position > this.end + 0.5;
  }

  /** Rückt auf die gehörte Zeit now vor. */
  advance(now) {
    if (this.mode === 'wait') {
      const moved = this.position + Math.max(0, now - this.#last) * this.rate;
      this.position = Math.min(moved, this.next?.beat ?? Infinity);
      this.#last = Math.max(now, this.#last);
      return;
    }
    this.position = this.start + (now - this.#origin) * this.rate;
    if (this.mode !== 'tempo') return;
    for (const note of this.notes) {
      if (note.beat + WINDOW * this.rate >= this.position) break;
      if (note.state !== 'open') continue;
      note.state = 'missed';
      this.streak = 0;
    }
  }

  /** Tastendruck: liefert die getroffene Note oder undefined. */
  press(key) {
    if (this.mode === 'listen') return undefined;
    let note;
    if (this.mode === 'wait') {
      note = this.next;
      if (note?.key !== key) note = undefined;
    } else {
      const distance = (n) => Math.abs(n.beat - this.position);
      note = this.notes
        .filter((n) => n.state === 'open' && n.key === key && distance(n) <= WINDOW * this.rate)
        .sort((a, b) => distance(a) - distance(b))[0];
    }
    if (!note) {
      if (this.next) this.wrong += 1;
      this.streak = 0;
      return undefined;
    }
    note.state = 'hit';
    this.longest = Math.max(this.longest, ++this.streak);
    if (this.mode === 'wait') this.position = Math.max(this.position, note.beat); // wer schneller ist, muss nicht warten
    return note;
  }

  /** Vorspielen: Noten, die bis zur Audio-Zeit until beginnen, je einmal. */
  upcoming(until) {
    const due = [];
    for (; this.#handed < this.notes.length; this.#handed++) {
      const note = this.notes[this.#handed];
      const when = this.#origin + (note.beat - this.start) / this.rate;
      if (when > until) break;
      due.push({ note, when });
    }
    return due;
  }

  result() {
    const hits = this.notes.filter((n) => n.state === 'hit').length;
    const share = hits / (this.notes.length + this.wrong);
    return { share, stars: share >= 0.95 ? 3 : share >= 0.8 ? 2 : share >= 0.5 ? 1 : 0 };
  }
}
