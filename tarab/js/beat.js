// Beat-Maschine: plant Schläge kurz im Voraus auf der Audio-Uhr, damit sie auch bei ruckelnder Oberfläche sitzen.

import { MAQAMAT, RHYTHMS, TRACKS, chord, levelAt, parseTrack, scaleNote } from './theory.js';

const LOOKAHEAD = 0.14; // Sekunden
const TICK = 25; // Millisekunden
const BACKING = 0.42; // Stärke der Streicher: füllen, ohne die Melodie zu verdecken
const NEXT_LEVEL = { 0: 1, 1: 0.5, 0.5: 0 };

const jitter = (range) => (Math.random() * 2 - 1) * range;

/** Die Anschläge eines Schritts: late = Verspätung in Schritten, vel = Stärke. Die Eins ist betont, ein Wirbel (Stufe 2) schlägt doppelt. */
export function strokes(level, step) {
  if (!level) return [];
  if (level === 2) return [{ late: 0, vel: 0.82 }, { late: 0.5, vel: 0.74 }];
  return [{ late: 0, vel: (level === 1 ? 0.88 : 0.5) + (step === 0 ? 0.06 : 0) }];
}

export class Beat extends EventTarget {
  #engine;
  #timer = null;
  #pending = new Set(); // Zeitgeber für 'step'
  #nextStep = 0; // laufende Nummer seit dem Start, für das Schlagraster
  #nextTime = 0;

  constructor(engine) {
    super();
    this.#engine = engine;
    this.playing = false;
    this.maqam = MAQAMAT[0]; // Tonleiter, die Bass und Begleitung mitspielen
    this.backing = false; // Begleitung: Streicher halten den Akkord der Tonleiter
    this.setRhythm(RHYTHMS[0].id);
  }

  get stepDuration() {
    return 60 / this.bpm / this.perBeat;
  }

  setRhythm(id) {
    const rhythm = RHYTHMS.find((r) => r.id === id);
    if (!rhythm) throw new Error(`Unbekannter Rhythmus: ${id}`);
    this.rhythmId = id;
    this.steps = rhythm.steps;
    this.perBeat = rhythm.perBeat;
    this.fills = rhythm.fills; // Übergänge; ein selbst geknüpfter Beat spielt nur, was zu sehen ist
    this.bpm = rhythm.bpm;
    this.tracks = Object.fromEntries(TRACKS.map((t) => [t, parseTrack(rhythm.tracks[t] ?? '.'.repeat(rhythm.steps))]));
    this.#nextStep = 0; // ein neuer Rhythmus beginnt immer auf der Eins
    this.#changed();
  }

  /** aus -> laut -> leise -> aus */
  toggle(track, step) {
    this.tracks[track][step] = NEXT_LEVEL[this.tracks[track][step]];
    this.rhythmId = this.fills = null; // ab jetzt ein eigener Beat
    this.#changed();
  }

  clear() {
    for (const track of TRACKS) this.tracks[track].fill(0);
    this.rhythmId = this.fills = null;
    this.#changed();
  }

  setBpm(n) {
    this.bpm = Math.min(200, Math.max(40, Math.round(n)));
    this.#changed();
  }

  start(when) {
    this.#halt();
    this.#nextStep = 0;
    this.#nextTime = Math.max(when ?? 0, this.#now + 0.06);
    this.playing = true;
    this.#timer = setInterval(() => this.#schedule(), TICK);
    this.#schedule();
    this.#changed();
  }

  stop() {
    if (!this.playing) return;
    this.#halt();
    this.playing = false;
    this.#changed();
  }

  /** Zeitpunkt des ersten Schlags ab after, sonst des nächsten; gestoppt: ohne Warten. */
  nextGrid(after) {
    if (!this.playing) return after ?? this.#now;
    const steps = this.#nextStep + ((after ?? this.#now + 0.005) - this.#nextTime) / this.stepDuration;
    const step = Math.max(0, Math.ceil(steps / this.perBeat)) * this.perBeat;
    return this.#nextTime + (step - this.#nextStep) * this.stepDuration;
  }

  get #now() {
    return this.#engine.ctx.currentTime;
  }

  #halt() {
    clearInterval(this.#timer);
    this.#pending.forEach(clearTimeout);
    this.#pending.clear();
  }

  #schedule() {
    // Nach einer Zwangspause (z. B. gesperrtes Handy) nicht alles Verpasste auf einmal nachholen
    if (this.#nextTime < this.#now - 0.2) this.#nextTime = this.#now + 0.06;
    while (this.#nextTime < this.#now + LOOKAHEAD) {
      this.#playStep(this.#nextStep % this.steps, Math.floor(this.#nextStep / this.steps), this.#nextTime);
      this.#nextStep += 1;
      this.#nextTime += this.stepDuration;
    }
  }

  #playStep(step, bar, gridTime) {
    for (const id of TRACKS) {
      const level = levelAt(this.tracks, this.fills, id, bar, step);
      for (const { late, vel } of strokes(level, step)) {
        const when = Math.max(this.#now, gridTime + late * this.stepDuration + jitter(0.0025));
        this.#hit(this.event(id, level, Math.min(1, vel + jitter(0.05)), id === 'bass' ? this.#bassLength(step) : undefined), when);
      }
    }
    // Alle zwei Schläge neu gestrichen: So bleibt der Puls spürbar, und eine neue Tonleiter kommt schnell an
    const span = 2 * this.perBeat;
    if (this.backing && step % span === 0) {
      const dur = Math.min(span, this.steps - step) * this.stepDuration;
      for (const midi of chord(this.maqam)) this.#hit({ type: 'note', inst: 'strings', midi, dur, vel: BACKING, glides: [] }, gridTime);
    }
    const { ctx } = this.#engine;
    const delay = gridTime + (ctx.outputLatency || ctx.baseLatency || 0) - this.#now;
    const timer = setTimeout(() => {
      this.#pending.delete(timer);
      this.dispatchEvent(new CustomEvent('step', { detail: { step, when: gridTime } }));
    }, Math.max(0, delay * 1000));
    this.#pending.add(timer);
  }

  #hit(event, when) {
    this.#engine.play(event, when);
    this.dispatchEvent(new CustomEvent('hit', { detail: { event, when } }));
  }

  /** Was ein Schlag der Spur id spielt. Der Bass nimmt laut den Grundton, leise die Quinte darunter; steps = Länge in Schritten. */
  event(id, level, vel, steps = 2) {
    if (id !== 'bass') return { type: 'hit', id, vel };
    const midi = scaleNote(this.maqam, level === 1 ? 0 : -3) - 24;
    return { type: 'note', inst: 'bass', midi, dur: this.stepDuration * (steps - 0.3), vel: Math.max(0.75, vel), glides: [] };
  }

  /** Der Bass klingt bis zu seinem nächsten Ton, höchstens ein Viertel lang. */
  #bassLength(step) {
    let steps = 1;
    while (steps < this.perBeat && !this.tracks.bass[(step + steps) % this.steps]) steps++;
    return steps;
  }

  #changed() {
    this.#engine.tempo = this.bpm;
    this.dispatchEvent(new Event('change'));
  }
}
