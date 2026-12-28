// Klang-Engine: spielt die Aufnahmen aus samples.js. Läuft unverändert live (AudioContext)
// und beim Exportieren (OfflineAudioContext), damit die Datei genauso klingt wie die App.

import { INSTRUMENTS, HITS, CLIPS } from './samples.js';
import { PHRASES, scaleNote } from './theory.js';
import { VoiceChannel, playVoice, voiceTail } from './voice.js';

const MAX_VOICES = 40;
const OWN_LEVEL = 1;
const NOTE_LEVEL = 1.6; // Melodie trägt über den Trommeln
const SOFT = 0.65; // leiser gespielte Schläge nehmen die leisen Aufnahmen, wo es welche gibt
const ECHO = { beats: 0.75, across: 0.5 }; // punktierte Achtel, die übliche Echozeit am Bühnen-Keyboard
const PAN = { riqJingle: 0.28, riqTek: 0.22, riqDum: 0.15, sagatOpen: -0.32, sagatClosed: -0.3, clap: 0.18, ka: -0.08, tek: 0.06 };
const CHOKES = { sagatClosed: 'sagatOpen' }; // geschlossene Zimbel dämpft die offene
// Für Klänge ohne eigenes Vibrato: Ney, Cello und Klarinette sind gerade gespielt, die Keyboards gerechnet. Es beginnt nach
// from und ist bei full Sekunden voll da; beim Keyboard früh, weil Haltetöne in der Dabke kaum länger als eine halbe Sekunde sind.
const VIBRATO = {
  ney: { cents: 7, hz: 5.1, from: 0.3, full: 0.9 },
  cello: { cents: 8, hz: 5.3, from: 0.3, full: 0.9 },
  clarinet: { cents: 4, hz: 4.9, from: 0.3, full: 0.9 },
  org: { cents: 19, hz: 5.8, from: 0.16, full: 0.4 },
  orgMijwiz: { cents: 14, hz: 6.3, from: 0.16, full: 0.42 },
  orgZamr: { cents: 20, hz: 6, from: 0.16, full: 0.42 },
  orgStreicher: { cents: 13, hz: 5.6, from: 0.2, full: 0.5 },
  orgSynth: { cents: 17, hz: 5.8, from: 0.18, full: 0.45 },
};
export const SILENT_NOTE = { glide() {}, stop() {}, cut() {} };

const jitter = (range) => (Math.random() * 2 - 1) * range;
const ratio = (semitones) => 2 ** (semitones / 12);

/** Alle Dateien, die ein Instrument, Schlag oder Clip braucht. */
const filesOf = (def) => def.zones?.map((z) => z.file) ?? (def.files ? [...def.files, ...def.soft ?? []] : [def.file]);

/**
 * Lädt die Klänge zum Losspielen (Trommeln, Bass, erstes Keyboard) und meldet deren echten Anteil (0..1). Der Rest kommt im
 * Hintergrund nach: `complete` am Ergebnis wartet auf alle, `need(files)` zieht einzelne vor und wartet nur auf sie.
 */
export async function loadSounds(ctx, onProgress = () => {}) {
  const [first] = Object.values(INSTRUMENTS);
  const core = new Set([first, INSTRUMENTS.bass, ...Object.values(HITS)].flatMap(filesOf)); // der Bass gehört zum Beat
  const rest = [...Object.values(INSTRUMENTS), ...Object.values(CLIPS)].flatMap(filesOf).filter((file) => !core.has(file));
  const sounds = new Map();
  await loadAll(ctx, core, sounds, 5, () => onProgress(sounds.size / core.size)).complete;
  return Object.assign(sounds, loadAll(ctx, rest, sounds, 60));
}

function loadAll(ctx, files, sounds, attempts, onLoaded = () => {}) {
  const queue = [...files];
  const waiting = new Set(); // Prüfungen aus need(), nach jedem fertigen Klang gefragt
  let failed = false;
  const worker = async () => {
    while (queue.length && !failed) {
      const file = queue.shift();
      const buffer = await ctx.decodeAudioData(await fetchSound(file, attempts));
      sounds.set(file, { buffer, onset: findOnset(buffer) });
      waiting.forEach((check) => check());
      if (!failed) onLoaded(); // nach einem Fehler würde der Fortschritt die Fehlermeldung überschreiben
    }
  };
  const complete = Promise.all(Array.from({ length: 6 }, () => worker().catch((error) => { failed = true; throw error; })));
  const need = (wanted) => {
    queue.sort((a, b) => wanted.includes(b) - wanted.includes(a));
    let check;
    const there = new Promise((resolve) => {
      check = () => { if (wanted.every((file) => sounds.has(file))) resolve(); };
      waiting.add(check);
      check();
    });
    return Promise.race([there, complete]).finally(() => waiting.delete(check));
  };
  return { complete, need };
}

/** Kurze Funklöcher überbrücken: Die Pausen zwischen den Versuchen wachsen bis auf fünf Sekunden. */
async function fetchSound(file, attempts) {
  const url = new URL(`../klang/${encodeURIComponent(file)}`, import.meta.url);
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.arrayBuffer();
    } catch (cause) {
      if (attempt === attempts) throw new Error(`Klang „${file}“ konnte nicht geladen werden.`, { cause });
      await new Promise((resolve) => setTimeout(resolve, Math.min(5000, 400 * 2 ** (attempt - 1))));
    }
  }
}

/** Lautester Ausschlag. Mit Zähler statt for…of: bei Millionen Proben mehrfach schneller, und der Hauptfaden steht so lange still. */
export function peakOf(channels) {
  let peak = 0;
  for (const data of channels) for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  return peak;
}

/** MP3 bekommt je nach Browser unterschiedlich viel Stille vorangestellt; hier beginnt der Klang wirklich. */
function findOnset(buffer) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  const peak = peakOf(channels);
  const limit = Math.min(buffer.length, Math.round(buffer.sampleRate * 0.15));
  for (let i = 0; i < limit; i++) {
    if (channels.some((data) => Math.abs(data[i]) > peak * 0.01)) return i / buffer.sampleRate;
  }
  return 0;
}

/** Warmer Raum: einzelne frühe Reflexionen, danach dichter Nachhall, der nach hinten dumpfer wird. */
function createRoom(ctx, seconds = 1.7) {
  const rate = ctx.sampleRate;
  const length = Math.round(seconds * rate);
  const impulse = ctx.createBuffer(2, length, rate);
  let seed = 20260704; // fester Zufall: Export und App haben denselben Raum
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 31 - 1;
  };
  for (let c = 0; c < 2; c++) {
    const data = impulse.getChannelData(c);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      const cutoff = 900 + 6500 * Math.exp(-t * 3.2);
      low += (1 - Math.exp((-2 * Math.PI * cutoff) / rate)) * (random() - low);
      const build = Math.min(1, Math.max(0, (t - 0.012) / 0.03));
      data[i] = low * build * Math.exp(-t * 3.6) * Math.min(1, (seconds - t) / 0.1);
    }
    for (const [ms, level] of [[9, 0.5], [14, -0.42], [21, 0.36], [29, 0.3], [38, -0.25], [51, 0.2], [66, 0.15]]) {
      const at = Math.round((ms * (c ? 1.13 : 1) * rate) / 1000);
      for (let k = 0; k < 24; k++) data[at + k] += level * 0.5 * Math.sin((Math.PI * (k + 1)) / 25) ** 2; // weich statt als harter Klick
    }
  }
  return impulse;
}

/** Letzte Sicherung hinter dem Limiter: bis 0,8 unverändert, darüber sanft gegen 0,97. */
function createCeiling(ctx) {
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 2048 - 1) * 2;
    const a = Math.abs(x);
    curve[i] = a <= 0.8 ? x : Math.sign(x) * (0.8 + 0.17 * Math.tanh((a - 0.8) / 0.17));
  }
  const shaper = ctx.createWaveShaper();
  shaper.curve = curve;
  return shaper;
}

function node(ctx, type, params, target) {
  const created = ctx[`create${type}`]();
  for (const [key, value] of Object.entries(params)) {
    if (created[key] instanceof AudioParam) created[key].value = value;
    else created[key] = value;
  }
  if (target) created.connect(target);
  return created;
}

const RELEASE_SHAPE = Float32Array.from({ length: 64 }, (_, i) => Math.exp((-i / 63) * 4.5) * (1 - i / 63));

/** Ereignisse: „missing“ (Klang lädt noch, detail = Name), „silence“ (alles wurde angehalten). */
export class Engine extends EventTarget {
  #bus;
  #tape; // Eingang für fertige Musik
  #send;
  #echo;
  #delays;
  #voices = new Set();
  #turn = new Map(); // Reihum-Zähler je Klang
  #takes = new Set(); // laufende Gesangsaufnahmen; zählen nicht zur Höchstzahl der Stimmen
  #spaces = new Map(); // Nachhall für den Gesang

  constructor(ctx, sounds) {
    super();
    this.ctx = ctx;
    this.sounds = sounds;
    // Signalweg rückwärts aufgebaut: Bus -> EQ -> Kompressor -> Limiter -> Decke -> Ausgang
    this.analyser = node(ctx, 'Analyser', { fftSize: 1024 }, ctx.destination);
    const ceiling = createCeiling(ctx);
    ceiling.connect(this.analyser);
    const half = node(ctx, 'Gain', { gain: 0.5 }, ceiling); // Kennlinie deckt -2..2 ab
    const limiter = node(ctx, 'DynamicsCompressor', { threshold: -2, knee: 2, ratio: 20, attack: 0.002, release: 0.12 }, half);
    const trim = node(ctx, 'Gain', { gain: 0.7 }, limiter); // gleicht die automatische Anhebung der Kompressoren aus
    this.#tape = trim; // fertige Musik ist schon abgemischt und braucht nur den Schutz vor Übersteuern
    const glue = node(ctx, 'DynamicsCompressor', { threshold: -12, knee: 12, ratio: 1.5, attack: 0.03, release: 0.18 }, trim);
    const air = node(ctx, 'BiquadFilter', { type: 'highshelf', frequency: 7500, gain: 1.2 }, glue);
    const warmth = node(ctx, 'BiquadFilter', { type: 'lowshelf', frequency: 170, gain: 1.5 }, air);
    this.#bus = node(ctx, 'BiquadFilter', { type: 'highpass', frequency: 32, Q: 0.7 }, warmth);

    const room = node(ctx, 'Convolver', { buffer: createRoom(ctx) }, this.#bus);
    this.#send = node(ctx, 'BiquadFilter', { type: 'highpass', frequency: 190, Q: 0.5 }, room); // Bässe bleiben trocken und klar

    // Echo der Keyboards: springt von links nach rechts, jede Wiederholung leiser und dumpfer
    const [left, right] = [-0.7, 0.7].map((pan) => {
      const delay = ctx.createDelay(1.5);
      delay.connect(ctx.createStereoPanner ? node(ctx, 'StereoPanner', { pan }, this.#bus) : this.#bus);
      return delay;
    });
    this.#delays = [left, right];
    this.#echo = node(ctx, 'BiquadFilter', { type: 'highpass', frequency: 420, Q: 0.5 }, left);
    left.connect(node(ctx, 'Gain', { gain: ECHO.across }, right));
    right.connect(node(ctx, 'BiquadFilter', { type: 'lowpass', frequency: 3200, Q: 0.4 }, node(ctx, 'Gain', { gain: ECHO.across }, left)));
    this.tempo = 100;
  }

  /** Schläge pro Minute; danach richtet sich das Echo. */
  set tempo(bpm) {
    const seconds = Math.min(1.5, (60 / bpm) * ECHO.beats);
    for (const { delayTime } of this.#delays) delayTime.setValueAtTime(seconds, this.ctx.currentTime);
  }

  noteOn(inst, midi, when = this.ctx.currentTime, vel = 0.8, level = 1) {
    const def = INSTRUMENTS[inst];
    if (!def || !this.#loaded(def)) return SILENT_NOTE;
    const pluck = def.kind === 'pluck';
    when = Math.max(when, this.ctx.currentTime);
    if (pluck) {
      // dieselbe Saite neu angeschlagen: der alte Ton wird gedämpft statt sich aufzuschaukeln
      for (const v of this.#voices) if (v.inst === inst && Math.abs(v.midi - midi) < 0.3 && v.start < when) v.fade(when, 0.05);
    }
    let voice = this.#note(def, inst, midi, when, vel, level);
    const parts = [voice]; // bei weiten Glissandi mehrere Aufnahmen nacheinander
    const start = when;
    let stopped = false;
    return {
      /** ease = eigene Zeitkonstante für schnelle Wechsel (Triller), die nicht dauernd zwischen Aufnahmen springen sollen */
      glide: (target, at = this.ctx.currentTime, ease) => {
        if (stopped) return;
        at = Math.max(at, this.ctx.currentTime, start);
        const next = this.#zone(def, inst, target);
        const far = Math.abs(target - voice.zone.midi);
        if (!pluck && far > (ease ? 7 : 4) && far - Math.abs(target - next.midi) > 2) {
          // weite Wege: unhörbar in die passendere Aufnahme überblenden
          const from = voice;
          voice = this.#note(def, inst, target, at, vel, level, from.midi);
          from.fade(at, 0.28);
          parts.push(voice);
        } else {
          voice.bend(target, at, ease);
        }
      },
      stop: (at = this.ctx.currentTime) => {
        if (stopped) return;
        stopped = true;
        // sehr kurzes Antippen soll trotzdem klingen
        voice.release(Math.max(at, start + (pluck ? 0.16 : 0.09)), pluck ? Math.max(def.release, 0.45) : Math.max(def.release, 0.08));
      },
      /** bricht sofort ab, auch wenn der Ton erst noch kommt */
      cut: () => {
        stopped = true;
        parts.forEach((part) => part.fade(this.ctx.currentTime, 0.06));
      },
    };
  }

  hit(id, when = this.ctx.currentTime, vel = 0.9, level = 1) {
    const def = HITS[id];
    if (!def) return;
    when = Math.max(when, this.ctx.currentTime);
    if (CHOKES[id]) for (const v of this.#voices) if (v.inst === CHOKES[id] && v.start < when) v.fade(when, 0.04);
    const soft = def.soft && vel < SOFT;
    this.#voice({
      inst: id, file: soft ? this.#roundRobin(`${id}:leise`, def.soft) : this.#roundRobin(id, def.files), when,
      vel: (soft ? vel + 1 - SOFT : vel) * (1 + jitter(0.05)), pan: PAN[id],
      gain: def.gain * level, reverb: def.reverb, rate: ratio(jitter(0.03)),
    });
  }

  clip(id, when = this.ctx.currentTime, level = 1) {
    const def = this.#clipDef(id);
    if (!def || !this.#loaded(def)) return { stop() {} };
    when = Math.max(when, this.ctx.currentTime);
    const voice = this.#voice({ inst: id, file: def.file, when, vel: 1, gain: def.gain * level, reverb: def.reverb, rate: 1 });
    return { stop: (at = this.ctx.currentTime) => voice.release(Math.max(at, when + 0.02), 0.18) };
  }

  /**
   * Spielt eine fertige Aufnahme ab der Stelle from (Sekunden), alle Kanäle in der Mitte. Wer mitspielt, gibt ihr mit sing(false) und
   * sing(true) das Wort: solo = nur der letzte Kanal schweigt dann, sonst klingt die ganze Aufnahme dumpf wie aus dem Nebenraum.
   */
  tape(buffer, { from = 0, when = this.ctx.currentTime, level = 1, solo = false, sings = true }) {
    const { ctx } = this;
    const late = Math.max(0, ctx.currentTime - when); // schon verpasste Zeit wird übersprungen, damit die Stelle stimmt
    const gain = node(ctx, 'Gain', { gain: 0 }, this.#tape);
    const [clear, away] = [{ gain: 1, frequency: 20000 }, solo ? { gain: 0, frequency: 20000 } : { gain: 0.4, frequency: 500 }];
    const at = sings ? clear : away;
    const tone = node(ctx, 'BiquadFilter', { type: 'lowpass', frequency: at.frequency }, gain);
    const gate = node(ctx, 'Gain', { gain: at.gain }, tone);
    const source = node(ctx, 'BufferSource', { buffer });
    const tracks = node(ctx, 'ChannelSplitter', {});
    source.connect(tracks);
    const last = buffer.numberOfChannels - 1;
    for (let c = 0; c <= last; c++) tracks.connect(solo && c < last ? gain : gate, c);
    const start = when + late;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + 0.015);
    source.start(start, from + late);
    source.onended = () => gain.disconnect();
    return {
      /** Stelle der Aufnahme zur Audio-Zeit at */
      at: (at) => from + at - when,
      sing(on) {
        if (on === sings) return;
        sings = on;
        const to = on ? clear : away;
        gate.gain.setTargetAtTime(to.gain, ctx.currentTime, on ? 0.008 : 0.05);
        tone.frequency.setTargetAtTime(to.frequency, ctx.currentTime, on ? 0.008 : 0.05);
      },
      stop(fade = 0.05) {
        const now = Math.max(ctx.currentTime, start);
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0, now, fade / 4);
        source.stop(now + fade);
      },
    };
  }

  /** Klänge aus eigenen Boards liegen unter ihrer Kennung bei den geladenen Tönen. */
  #clipDef(id) {
    return CLIPS[id] ?? (this.sounds.has(id) ? { file: id, gain: OWN_LEVEL, reverb: 0.1 } : undefined);
  }

  phrase(phraseId, maqam, when = this.ctx.currentTime, bpm = 100) {
    const { inst, notes, octave = 0 } = PHRASES.find((p) => p.id === phraseId);
    const beat = 60 / bpm;
    when = Math.max(when, this.ctx.currentTime);
    const pitch = (degree) => scaleNote(maqam, degree) + octave * 12;
    const events = notes.map(([at, degree, length, vel, from = degree]) => ({
      t: at * beat, type: 'note', inst, midi: pitch(from), dur: length * beat, vel, glides: from === degree ? [] : [[0.04, pitch(degree)]],
    }));
    const handles = events.map((event) => this.play(event, when + event.t));
    return {
      events,
      duration: Math.max(...events.map((e) => e.t + e.dur)),
      stop: () => handles.forEach((h) => h.cut()),
    };
  }

  /** Spielt ein aufgezeichnetes Ereignis; level = Lautstärke der Spur. */
  play(event, when = this.ctx.currentTime, level = 1) {
    if (event.type === 'hit') return this.hit(event.id, when, event.vel, level);
    if (event.type === 'voice') return this.#sing(event, when, level);
    if (event.type === 'clip') {
      const clip = this.clip(event.id, when, level);
      if (event.dur != null) clip.stop(when + event.dur);
      return clip;
    }
    const note = this.noteOn(event.inst, event.midi, when, event.vel, level);
    for (const [dt, midi, ease] of event.glides ?? []) note.glide(midi, when + dt, ease);
    note.stop(when + event.dur);
    return note;
  }

  /** Zieht das Laden der Klänge vor, die diesen Ereignissen noch fehlen, und wartet auf sie. Fehlt nichts: null. */
  prefer(events) {
    const defs = events.map((e) => ({ note: INSTRUMENTS[e.inst], hit: HITS[e.id], clip: this.#clipDef(e.id) })[e.type]).filter(Boolean);
    const files = [...new Set(defs.flatMap(filesOf))].filter((file) => !this.sounds.has(file));
    return files.length ? this.sounds.need(files) : null;
  }

  /** Name und ungefähre Klangdauer eines Ereignisses, für Spurnamen und Songlänge. */
  describe(event) {
    if (event.type === 'note') return { name: INSTRUMENTS[event.inst]?.name, seconds: event.dur ?? 0 };
    if (event.type === 'hit') return { name: 'Trommeln', seconds: 0.4 };
    if (event.type === 'voice') return { name: 'Stimme', seconds: event.dur + voiceTail(event) };
    const sound = this.sounds.get(this.#clipDef(event.id)?.file);
    return { name: 'Klänge', seconds: event.dur ?? (sound ? sound.buffer.duration - sound.onset : 0) };
  }

  stopAll() {
    for (const voice of this.#voices) voice.fade(this.ctx.currentTime, 0.05);
    for (const take of this.#takes) take.stop();
    this.dispatchEvent(new Event('silence'));
  }

  /** Kanalzug für Gesang, für Aufnahmen und zum Mithören. */
  voiceChannel(settings, level = 1) {
    return new VoiceChannel(this.ctx, this.#bus, this.#spaces, settings, level);
  }

  #sing(event, when, level) {
    const sound = this.sounds.get(event.id);
    if (!sound) return null; // Aufnahme (noch) nicht geladen
    const take = playVoice(this.ctx, this.voiceChannel(event, level), sound.buffer, event, when, () => this.#takes.delete(take));
    this.#takes.add(take);
    return take;
  }

  #loaded(def) {
    if (filesOf(def).every((file) => this.sounds.has(file))) return true;
    this.sounds.need(filesOf(def)).catch(() => { /* gemeldet beim Laden */ });
    this.dispatchEvent(new CustomEvent('missing', { detail: def.name }));
    return false;
  }

  #roundRobin(key, list) {
    const turn = this.#turn.get(key) ?? 0;
    this.#turn.set(key, turn + 1);
    return list[turn % list.length];
  }

  /** Aufnahme mit der nächstliegenden Tonhöhe; gleich nahe Aufnahmen wechseln sich ab. */
  #zone(def, inst, midi) {
    const best = Math.min(...def.zones.map((z) => Math.abs(z.midi - midi)));
    const near = def.zones.filter((z) => Math.abs(z.midi - midi) < best + 0.2);
    return near.length === 1 ? near[0] : this.#roundRobin(`${inst}:${near[0].file}`, near);
  }

  #note(def, inst, midi, when, vel, level, legatoFrom) {
    const zone = this.#zone(def, inst, midi);
    const detune = jitter(0.025);
    const legato = legatoFrom !== undefined;
    const voice = this.#voice({
      inst, file: zone.file, loop: zone.loop, when, vel: vel * (1 + jitter(0.04)), gain: def.gain * level * NOTE_LEVEL, reverb: def.reverb, echo: def.echo,
      rate: ratio((legato ? legatoFrom : midi) - zone.midi + detune),
      attack: legato ? 0.07 : def.kind === 'pluck' ? 0.0015 : 0.012,
      skip: legato && zone.loop ? zone.loop[0] : zone.from ?? 0, // legato: ohne neues Anblas- oder Bogengeräusch
      vibrato: VIBRATO[inst],
    });
    voice.midi = legato ? legatoFrom : midi;
    voice.zone = zone;
    voice.bend = (target, at, ease = 0.022) => {
      voice.midi = target;
      // kurze, gleichmäßige Rampe: hörbares Gleiten ohne Stufen
      voice.source.playbackRate.setTargetAtTime(ratio(target - zone.midi + detune), at, ease);
    };
    if (legato) voice.bend(midi, when);
    return voice;
  }

  #voice({ inst, file, loop, when, vel, gain, reverb, echo, rate, pan = 0, attack = 0.0015, skip = 0, vibrato }) {
    const { ctx } = this;
    const { buffer, onset } = this.sounds.get(file);
    this.#makeRoom(when);

    const release = ctx.createGain();
    let out = release;
    if (pan && ctx.createStereoPanner) {
      out = node(ctx, 'StereoPanner', { pan });
      release.connect(out);
    }
    out.connect(this.#bus);
    const sends = [node(ctx, 'Gain', { gain: reverb }, this.#send), ...(echo ? [node(ctx, 'Gain', { gain: echo }, this.#echo)] : [])];
    for (const send of sends) out.connect(send);

    const env = node(ctx, 'Gain', { gain: 0 }, release);
    const level = gain * Math.max(0, vel) ** 1.5;
    env.gain.setValueAtTime(0, when);
    env.gain.linearRampToValueAtTime(level, when + attack);

    // leise gespielt heißt auch weicher im Klang
    const cutoff = Math.min(ctx.sampleRate * 0.45, 1600 * 2 ** (Math.min(1, vel) * 3.8));
    const tone = node(ctx, 'BiquadFilter', { type: 'lowpass', frequency: cutoff, Q: 0.4 }, env);

    const source = node(ctx, 'BufferSource', { buffer }, tone);
    source.playbackRate.setValueAtTime(rate, when);
    if (loop) {
      source.loop = true;
      source.loopStart = loop[0] + onset;
      source.loopEnd = loop[1] + onset;
    }
    let lfo;
    if (vibrato && source.detune) {
      const depth = node(ctx, 'Gain', { gain: 0 }, source.detune);
      depth.gain.setValueAtTime(0, when + vibrato.from);
      depth.gain.linearRampToValueAtTime(vibrato.cents, when + vibrato.full);
      lfo = node(ctx, 'Oscillator', { frequency: vibrato.hz * (1 + jitter(0.06)) }, depth);
      lfo.start(when);
    }
    source.start(when, Math.max(0, onset - 0.0015) + skip);

    const end = (at) => {
      voice.end = Math.min(voice.end, at);
      source.stop(voice.end);
      lfo?.stop(voice.end);
    };
    const voice = {
      inst, source, start: when, end: loop ? Infinity : when + (buffer.duration - onset) / rate, releasedAt: Infinity, fading: false,
      /** normales Ausklingen */
      release: (at, seconds) => {
        if (voice.fading || voice.releasedAt < Infinity || at >= voice.end) return;
        voice.releasedAt = at;
        release.gain.setValueCurveAtTime(RELEASE_SHAPE, at, seconds);
        end(at + seconds);
      },
      /** schnelles Wegnehmen; auch während des Ausklingens und vor dem Beginn erlaubt */
      fade: (at, seconds) => {
        if (at >= voice.end) return;
        voice.fading = true;
        if (at <= when) {
          env.gain.cancelScheduledValues(0); // noch nicht erklungen: bleibt stumm
          end(when);
          return;
        }
        const from = Math.max(at, when + attack); // erst nach dem Anschlag, sonst springt der Pegel
        env.gain.setTargetAtTime(0, from, seconds / 7);
        end(from + seconds);
      },
    };
    source.onended = () => {
      this.#voices.delete(voice);
      [source, tone, env, release, out, ...sends].forEach((n) => n.disconnect());
    };
    this.#voices.add(voice);
    return voice;
  }

  /** Begrenzt gleichzeitige Stimmen: losgelassene Töne zuerst, dann der älteste Schlag, gehaltene Töne zuletzt. */
  #makeRoom(when) {
    const active = [...this.#voices].filter((v) => v.start <= when && v.end > when && !v.fading);
    if (active.length < MAX_VOICES) return;
    const worth = (v) => (v.releasedAt <= when ? 0 : v.inst in HITS ? 1 : 2);
    active.sort((a, b) => worth(a) - worth(b) || a.start - b.start);
    active[0].fade(when, 0.04);
  }
}
