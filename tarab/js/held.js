// Gehaltene Töne: Gleiten, Beugen und Trillern ergeben zusammen eine Tonhöhe. Der Triller plant seine Wechsel kurz im
// Voraus auf der Audio-Uhr, damit er auch bei ruckelnder Oberfläche auf dem Raster des Beats sitzt.

const LOOKAHEAD = 0.06; // Sekunden
const TICK = 20; // Millisekunden
const SNAP = 0.007; // Sekunden: Der Triller springt fast, sonst klänge er verschmiert
const SETTLE = 0.02; // Sekunden, die ein Ton mindestens steht, bevor er trillert

/** Dauer eines Trillertons: 32tel, bei sehr langsamem oder schnellem Beat triolisch, damit es immer nach Triller klingt. */
export const trillStep = (bpm) => 60 / bpm / (bpm < 80 ? 12 : bpm > 144 ? 6 : 8);

export class HeldNotes {
  #ctx;
  #studio;
  #above;
  #notes = new Set(); // { voice, midi, bend, planned }
  #trill = false;
  #timer = null;
  #step = 0;
  #next = 0; // Audio-Zeit des nächsten Wechsels
  #upper = false; // er führt zum oberen Ton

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
    if (this.#trill && !this.#timer) this.#start();
    return {
      glide: (target) => { note.midi = target; note.bend = 0; this.#tune(note); },
      bend: (semitones) => { note.bend = semitones; this.#tune(note); },
      stop: () => {
        this.#notes.delete(note);
        if (!this.#notes.size) this.#halt();
        note.voice.stop();
      },
    };
  }

  set trill(on) {
    this.#trill = on;
    if (on && this.#notes.size && !this.#timer) this.#start();
    if (on || !this.#timer) return;
    this.#halt();
    for (const note of this.#notes) { // zurück auf die gespielte Taste
      note.planned = this.#next;
      this.#tune(note);
    }
  }

  #tune(note) {
    if (this.#timer) return; // der Triller nimmt die neue Tonhöhe beim nächsten Wechsel mit
    note.voice.glide(note.midi + note.bend, note.planned > this.#ctx.currentTime ? note.planned : undefined);
  }

  #start() {
    const { when, bpm } = this.#studio.grid();
    this.#step = trillStep(bpm);
    const ahead = Math.floor((when - this.#ctx.currentTime - SETTLE) / this.#step); // Wechsel bis zum nächsten Schlag
    this.#next = when - ahead * this.#step;
    this.#upper = ahead % 2 !== 0; // auf dem Schlag klingt die gespielte Taste
    this.#timer = setInterval(() => this.#schedule(), TICK);
    this.#schedule();
  }

  #halt() {
    clearInterval(this.#timer);
    this.#timer = null;
  }

  #schedule() {
    const now = this.#ctx.currentTime;
    for (; this.#next < now + LOOKAHEAD; this.#next += this.#step, this.#upper = !this.#upper) {
      if (this.#next < now) continue; // nach einem Ruckler nichts nachholen
      for (const { voice, midi, bend } of this.#notes) voice.glide((this.#upper ? this.#above(midi) : midi) + bend, this.#next, SNAP);
    }
  }
}
