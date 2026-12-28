// Gehaltene Töne: Gleiten, Beugen und Trillern ergeben zusammen eine Tonhöhe. Triller und Trommelwirbel planen kurz im
// Voraus auf der Audio-Uhr, damit sie auch bei ruckelnder Oberfläche auf dem Raster des Beats sitzen.

const LOOKAHEAD = 0.06; // Sekunden
const TICK = 20; // Millisekunden
const SNAP = 0.007; // Sekunden: Der Triller springt fast, sonst klänge er verschmiert
const SETTLE = 0.02; // Sekunden, die ein Ton mindestens steht, bevor er trillert

/** Dauer eines Trillertons: 32tel, bei sehr langsamem oder schnellem Beat triolisch, damit es immer nach Triller klingt. */
export const trillStep = (bpm) => 60 / bpm / (bpm < 80 ? 12 : bpm > 144 ? 6 : 8);

/**
 * Ruft strike(when, odd) im schnellen Raster des Beats, jeweils kurz vor der Audio-Zeit when. Auf dem Schlag ist odd falsch,
 * danach wechselt es. Ergebnis: Funktion zum Anhalten; sie nennt den ersten Zeitpunkt, für den nichts mehr geplant ist.
 */
export function flutter(ctx, studio, strike) {
  const { when, bpm } = studio.grid();
  const step = trillStep(bpm);
  const ahead = Math.floor((when - ctx.currentTime - SETTLE) / step); // Anschläge bis zum nächsten Schlag
  let next = when - ahead * step;
  let odd = ahead % 2 !== 0;
  const schedule = () => {
    const now = ctx.currentTime;
    for (; next < now + LOOKAHEAD; next += step, odd = !odd) if (next >= now) strike(next, odd); // nach einem Ruckler nichts nachholen
  };
  const timer = setInterval(schedule, TICK);
  schedule();
  return () => { clearInterval(timer); return next; };
}

export class HeldNotes {
  #ctx;
  #studio;
  #above;
  #notes = new Set(); // { voice, midi, bend, planned }
  #trill = false;
  #halt = null; // hält den laufenden Triller an

  /** above(midi) liefert den Ton, mit dem getrillert wird. */
  constructor(ctx, studio, above) {
    this.#ctx = ctx;
    this.#studio = studio;
    this.#above = above;
  }

  press(inst, midi, vel) {
    // planned: bis dahin sind Wechsel schon eingeplant, spätere Änderungen gelten erst danach
    const note = { voice: this.#studio.capture.noteOn(inst, midi, vel), midi, bend: 0, planned: 0 };
    this.#notes.add(note);
    if (this.#trill && !this.#halt) this.#start();
    return {
      glide: (target) => { note.midi = target; note.bend = 0; this.#tune(note); },
      bend: (semitones) => { note.bend = semitones; this.#tune(note); },
      stop: () => {
        this.#notes.delete(note);
        if (!this.#notes.size) this.#end();
        note.voice.stop();
      },
    };
  }

  set trill(on) {
    this.#trill = on;
    if (on && this.#notes.size && !this.#halt) this.#start();
    if (on || !this.#halt) return;
    const planned = this.#end();
    for (const note of this.#notes) { // zurück auf die gespielte Taste
      note.planned = planned;
      this.#tune(note);
    }
  }

  #tune(note) {
    if (this.#halt) return; // der Triller nimmt die neue Tonhöhe beim nächsten Wechsel mit
    note.voice.glide(note.midi + note.bend, note.planned > this.#ctx.currentTime ? note.planned : undefined);
  }

  #start() {
    this.#halt = flutter(this.#ctx, this.#studio, (when, upper) => { // auf dem Schlag klingt die gespielte Taste
      for (const { voice, midi, bend } of this.#notes) voice.glide((upper ? this.#above(midi) : midi) + bend, when, SNAP);
    });
  }

  #end() {
    const planned = this.#halt?.();
    this.#halt = null;
    return planned;
  }
}
