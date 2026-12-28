// Lernmodus: macht aus Liedern spielbare Noten und führt durch eine Übung. Reine Logik ohne Audio und ohne DOM.
// Zeiten in Schlägen, Schlag 0 ist die erste Eins; ein Auftakt liegt davor.

import { INSTRUMENTS } from './samples.js';
import { isName, within } from './storage.js';
import { isBlack, keyOf } from './theory.js';
import { guessMelody } from './midi.js';

export const WINDOW = 0.2; // Sekunden, die ein Ton im Takt daneben liegen darf
const EARLY = 0.4; // Sekunden, die man einer wartenden Note zuvorkommen darf, ohne dass die Übung dorthin springt
const MIN_WHITES = 8; // mindestens eine Oktave zeigen
const LAST = 100000; // Schläge: weit hinter dem Ende des längsten Songs; das Zeichnen zählt sie einzeln ab
const CHORD = 0.06; // Schläge: was dichter zusammen liegt, gilt als gleichzeitig
const TIED = 0.02; // Schläge zwischen zwei Tönen, die ineinander übergehen

const OCTAVES = [-36, -24, -12, 0, 12, 24, 36];
const WIDE = 7; // Halbtöne: Weiter springt eine Melodie selten
const AROUND = 9; // Halbtöne: weiter soll sie sich nicht von ihrer Mitte entfernen
const LEAP = 4; // Kosten je Oktave, die ein Sprung zu weit ist
const MOVE = 0.3; // Kosten dafür, die Oktave zu wechseln
const STRAY = 2; // Kosten je Sekunde und Oktave zu weit weg von der Mitte
const MOVED = 1; // Kosten je Sekunde in einer anderen Oktave: kurze Verwechslungen rücken zurecht, echte Sprünge bleiben
const APART = 1; // Sekunden: Nach so langer Pause stört kein Sprung mehr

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

/**
 * Legt eine gefundene Melodie in eine gemeinsame Lage. Sänger und Vorspiel liegen oft Oktaven auseinander, und manchmal verwechselt
 * die Suche einen Ton mit seinem Oberton: Ein einzelnes Instrument spränge hin und her. Gesucht sind die Oktaven mit den
 * wenigsten weiten Sprüngen nahe der Mitte. notes mit Zeiten in Schlägen, rate = Schläge je Sekunde.
 */
export function settle(notes, rate) {
  if (!notes.length) return notes;
  const sorted = [...notes].sort((a, b) => a.midi - b.midi);
  let left = notes.reduce((sum, { beats }) => sum + beats, 0) / 2;
  const { midi: middle } = sorted.find(({ beats }) => (left -= beats) <= 0) ?? sorted.at(-1);
  const beyond = (distance, free) => Math.max(0, Math.abs(distance) - free) / 12;
  let costs = OCTAVES.map(() => 0);
  const from = notes.map((note, i) => {
    const last = notes[i - 1];
    const close = last ? Math.max(0, 1 - (note.beat - last.beat - last.beats) / rate / APART) : 0;
    const ways = OCTAVES.map((octave, o) => OCTAVES.map((before, b) => costs[b] + (o === b ? 0 : MOVE * close)
      + (last ? LEAP * close * beyond(note.midi + octave - last.midi - before, WIDE) : 0)));
    const best = ways.map((way) => way.indexOf(Math.min(...way)));
    costs = ways.map((way, o) => way[best[o]]
      + note.beats / rate * (STRAY * beyond(note.midi + OCTAVES[o] - middle, AROUND) + (OCTAVES[o] ? MOVED : 0)));
    return best;
  });
  let o = costs.indexOf(Math.min(...costs));
  const settled = [];
  for (let i = notes.length - 1; i >= 0; i--) {
    settled[i] = { ...notes[i], midi: notes[i].midi + OCTAVES[o] };
    o = from[i][o];
  }
  return settled;
}

/**
 * Wie das Instrument inst die Noten spielt: [{ beat, midi, beats, vel, glides }], glides = [[Schläge ab Beginn, Tonhöhe], …].
 * Noten aus einer Aufnahme folgen ihrem Tonverlauf (bend). Was dort verbunden ist, gleitet ohne neuen Anschlag ineinander,
 * außer auf gezupften Saiten. Auch auf wenigen sichtbaren Tasten klingt die Melodie in ihrer wahren Lage (pitch).
 */
export function phrases(notes, inst) {
  const legato = INSTRUMENTS[inst].kind !== 'pluck';
  const found = [];
  let last;
  for (const note of notes) {
    const { beat, midi, pitch = midi, beats, vel = 0.8, bend = [[0, 0]] } = note;
    const line = bend.filter(([at], i) => !i || at < beats).map(([at, off]) => [beat + at, pitch + off]);
    const phrase = found.at(-1);
    if (legato && note.bend && last?.bend && pitch !== (last.pitch ?? last.midi) && beat - last.beat - last.beats < TIED) {
      phrase.glides.push(...line.map(([at, height]) => [at - phrase.beat, height]));
      phrase.beats = beat + beats - phrase.beat;
    } else {
      found.push({ beat, midi: line[0][1], beats, vel, glides: line.slice(1).map(([at, height]) => [at - beat, height]) });
    }
    last = note;
  }
  return found;
}

/** Sekunden, die ein Instrument nach seinem Einsatz braucht, bis man es auf seiner Höhe hört. Neben einer Aufnahme setzt es so viel früher ein. */
export const LEAD = 0.03;

/** Ereignis für den Klangerzeuger aus einem Stück von phrases. shift = Halbtöne höher, rate = Schläge je Sekunde. */
export const played = ({ midi, beats, vel, glides }, inst, shift, rate) => ({
  type: 'note', inst, midi: midi + shift, dur: beats / rate, vel, glides: glides.map(([at, height]) => [at / rate, height + shift]),
});

/**
 * Noten, die man auf dem Handy noch spielen kann: Zwischen zwei Anschlägen liegen mindestens apart Schläge. Es bleiben die mit der
 * größten gemeinsamen Länge. Was wegfällt, war meist nur ein Splitter der Erkennung oder eine Verzierung; so lange klingt die Note davor.
 */
export function playable(notes, apart) {
  const best = [{ worth: 0 }]; // best[i] = beste Auswahl aus den ersten i Noten
  let free = 0; // so viele Noten liegen weit genug vor der betrachteten
  notes.forEach((note, i) => {
    while (free < i && note.beat - notes[free].beat >= apart - 1e-6) free++;
    const worth = best[free].worth + Math.min(note.beats, apart) + note.beats / 100;
    best.push(worth >= best[i].worth ? { worth, index: i, before: best[free] } : best[i]);
  });
  const kept = [];
  for (let choice = best.at(-1), next = notes.length; choice.before; choice = choice.before) {
    const end = Math.max(...notes.slice(choice.index, next).map(({ beat, beats }) => beat + beats));
    const note = notes[choice.index];
    kept.unshift({ ...note, beats: Math.min(end, notes[next]?.beat ?? end) - note.beat });
    next = choice.index;
  }
  return kept;
}

/** Die Note ohne das, was an der Aufnahme gemessen ist: neu gesetzt oder verschoben gilt es nicht mehr. */
export const struck = ({ beat, midi, beats }) => ({ beat, midi, beats });

const enough = (notes) => notes.length >= 4;

/** Eine Studio-Spur als Übungsstück; undefined, wenn sie keine Melodie enthält. */
export function pieceFromTrack({ id, name, inst, events, grid }) {
  const rate = (grid?.bpm ?? 100) / 60;
  const heard = events.filter((e) => e.type === 'note');
  const line = melody(heard.map((e) => ({
    beat: (e.t - (grid?.start ?? 0)) * rate, midi: e.midi, beats: e.dur * rate,
    ...(e.bend && { vel: e.vel, bend: e.bend.map(([at, off]) => [Math.round(at * rate * 1e3) / 1e3, off]) }), // nur aus Aufnahmen
  })));
  if (!enough(line)) return undefined;
  const notes = heard[0].bend ? settle(line, rate) : line;
  const player = heard[0].inst ?? inst;
  return { id: `spur-${id}`, name, inst: INSTRUMENTS[player] ? player : 'org', bpm: rate * 60, rhythm: null, parts: [{ name, notes }], part: 0 };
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
  return { name, inst: 'org', bpm, rhythm: null, parts, part: guessMelody(parts) };
}

/* Gespeicherte Lieder und Ergebnisse prüfen */
const isBend = (bend) => Array.isArray(bend) && bend.length > 0 && bend[0]?.[0] === 0 && bend.every((point) => within(point?.[0], 0, LAST) && within(point[1], -12, 12));
const isNote = (n) => Boolean(n) && within(n.beat, -LAST, LAST) && within(n.beats, 0, LAST) && n.beats > 0 && within(n.midi, 0, 127)
  && (n.vel === undefined || within(n.vel, 0, 1)) && (n.bend === undefined || isBend(n.bend));
const isPart = (part) => typeof part?.name === 'string' && Array.isArray(part.notes) && part.notes.length > 0 && part.notes.every(isNote);
export const isPiece = (p) => Boolean(p) && typeof p.id === 'string' && typeof p.name === 'string' && isName(p.inst) && Boolean(INSTRUMENTS[p.inst])
  && within(p.bpm, 1, 999) && Array.isArray(p.parts) && p.parts.every(isPart) && Number.isInteger(p.part) && Boolean(p.parts[p.part])
  && (p.original === undefined || p.original === true) && (p.search === undefined || within(p.search, 0, 99)) && (p.tune === undefined || within(p.tune, -1, 1));
export const isResult = (r) => within(r?.stars, 0, 3) && within(r?.share, 0, 1);

/** Fügt nach der Note index eine gleich hohe ein: in die Lücke dahinter, sonst teilen sich beide ihre Länge. */
export function insertAfter(notes, index) {
  const note = notes[index];
  const end = note.beat + note.beats;
  const gap = (notes[index + 1]?.beat ?? end + note.beats) - end;
  const added = gap < CHORD * 2
    ? [{ ...note, beats: note.beats / 2 }, { ...struck(note), beat: note.beat + note.beats / 2, beats: note.beats / 2 }]
    : [note, { ...struck(note), beat: end, beats: Math.min(gap, note.beats) }];
  return [...notes.slice(0, index), ...added, ...notes.slice(index + 1)];
}

/** Tasten zu den Noten; was außerhalb von from bis to liegt, rückt um Oktaven herein. pitch = Tonhöhe ohne dieses Rücken. */
export const placeIn = (notes, from, to) => notes.map((note) => {
  let { midi } = note;
  while (keyOf(midi) < from) midi += 12;
  while (keyOf(midi) > to) midi -= 12;
  return { ...note, midi, key: keyOf(midi), pitch: note.midi };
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
  #phrases; // zum Vorspielen
  #handed = 0; // so viele davon hat upcoming() schon herausgegeben

  /** inst spielt beim Zuhören. */
  constructor(notes, { mode, bpm, start, inst = 'org' }) {
    this.notes = notes.map((n) => ({ ...n, state: 'open' }));
    this.#phrases = phrases(notes, inst);
    this.mode = mode;
    this.rate = bpm / 60; // Schläge pro Sekunde
    this.start = start;
    this.position = start;
    this.wrong = 0;
    this.streak = 0; // richtige Töne in Folge
    this.sings = true; // Klingt die Stimme zum Mitspielen? Nach einem Fehler schweigt sie bis zum nächsten Treffer.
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
      this.sings = false;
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
      if (this.next) {
        this.wrong += 1;
        this.sings = false;
      }
      this.streak = 0;
      return undefined;
    }
    note.state = 'hit';
    this.sings = true;
    this.longest = Math.max(this.longest, ++this.streak);
    if (this.mode === 'wait' && note.beat - this.position > EARLY * this.rate) this.position = note.beat; // wer schneller ist, muss nicht warten
    return note;
  }

  /** Vorspielen: was bis zur Audio-Zeit until beginnt, je einmal, mit seinem Beginn when; siehe phrases. */
  upcoming(until) {
    const due = [];
    for (; this.#handed < this.#phrases.length; this.#handed++) {
      const phrase = this.#phrases[this.#handed];
      const when = this.#origin + (phrase.beat - this.start) / this.rate;
      if (when > until) break;
      due.push({ ...phrase, when });
    }
    return due;
  }

  result() {
    const hits = this.notes.filter((n) => n.state === 'hit').length;
    const share = hits / (this.notes.length + this.wrong);
    return { share, stars: share >= 0.95 ? 3 : share >= 0.8 ? 2 : share >= 0.5 ? 1 : 0 };
  }
}
