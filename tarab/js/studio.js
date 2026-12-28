// Studio: nimmt gespielte Ereignisse (kein Audio) spurweise auf, spielt sie ab, speichert sie und rechnet daraus eine WAV-Datei.

import { peakOf } from './engine.js';
import { isName, keepData, within } from './storage.js';
import { isVoiceEvent } from './voice.js';

const STORAGE_KEY = 'tarab.song.v1';
const MAX_SECONDS = 180;
const LOOKAHEAD = 0.4; // Sekunden
const TICK = 80; // Millisekunden
const LEAD_IN = 0.12; // Sekunden Vorlauf vor dem ersten Ton
const TAIL = 2; // Nachhall am Ende der Datei
const EXPORT_RATE = 44100;
const SHORTEST = 0.15; // Sekunden: kürzere Reste eines Tons lohnen beim Springen nicht
const EXPORT_BATCH = 40; // so viele Töne auf einmal einplanen

const round = (n) => Math.round(n * 1e4) / 1e4;
const byTime = (a, b) => a.event.t - b.event.t;

export class Studio extends EventTarget {
  #engine;
  #beat;
  #tracks = [];
  #timer = null;
  #origin = 0; // Audio-Zeit von Songsekunde 0
  #queue = []; // beim Abspielen: alle Ereignisse nach Zeit sortiert
  #cursor = 0;
  #take = null; // laufende Aufnahme: { events, beatEvents, open }
  #saveTimer = null;
  #singing = new Map(); // Spur -> laufende Gesangsaufnahme, damit Regler auch mitten im Ton wirken

  constructor(engine, beat) {
    super();
    this.#engine = engine;
    this.#beat = beat;
    this.recording = false;
    this.playing = false;
    this.saved = true; // false, wenn der Browser das Speichern verweigert
    this.tracks = this.#load();
    beat.addEventListener('hit', ({ detail }) => {
      this.#take?.beatEvents?.push({ ...detail.event, t: detail.when - this.#origin, vel: round(detail.event.vel) });
    });
  }

  get tracks() {
    return this.#tracks;
  }

  // Jede Änderung an den Spuren ersetzt die Liste, deshalb wird die Songlänge nur hier berechnet
  set tracks(list) {
    this.#tracks = list;
    this.measure();
  }

  /** Songlänge neu bestimmen: Wie lange ein Klang dauert, steht erst fest, wenn er geladen ist. */
  measure() {
    this.length = this.#endOf(this.#tracks.flatMap((track) => track.events));
  }

  position() {
    return this.playing || this.recording ? Math.max(0, this.#now - this.#origin) : 0;
  }

  // ---------- Live-Spiel ----------

  capture = {
    noteOn: (inst, midi, vel = 0.8) => {
      const note = this.#engine.noteOn(inst, midi, this.#now, vel);
      const take = this.#take;
      if (!take) return note;
      const event = { t: this.#playedAt(), type: 'note', inst, midi: round(midi), dur: null, vel: round(vel), glides: [] };
      take.events.push(event);
      return {
        /** at = vorausgeplante Audio-Zeit, ease = Übergang, siehe Engine */
        glide: (target, at, ease) => {
          note.glide(target, at, ease);
          if (event.dur !== null) return;
          const time = at === undefined ? this.#playedAt() : at - this.#origin;
          // nie vor dem letzten Wechsel, sonst behielte beim Abspielen der falsche das letzte Wort
          const dt = Math.max(event.glides.at(-1)?.[0] ?? 0, round(time - event.t));
          event.glides.push(ease ? [dt, round(target), ease] : [dt, round(target)]);
        },
        stop: () => {
          note.stop();
          this.#close(event);
        },
      };
    },
    /** when = vorausgeplante Audio-Zeit, sonst sofort */
    hit: (id, vel = 0.9, when) => {
      this.#engine.hit(id, when ?? this.#now, vel);
      this.#take?.events.push({ t: this.#songTime(when), type: 'hit', id, vel: round(vel) });
    },
    clip: (id, when) => {
      const clip = this.#engine.clip(id, when ?? this.#now);
      const event = { t: this.#songTime(when), type: 'clip', id, dur: null };
      this.#take?.events.push(event);
      return {
        stop: () => {
          clip.stop();
          this.#close(event);
        },
      };
    },
    /** Läufe setzen auf dem nächsten Schlag ein, wenn ein Beat läuft; after = frühestens dann. */
    phrase: (id, maqam, after) => {
      const { when, bpm } = this.grid(after);
      const phrase = this.#engine.phrase(id, maqam, when, bpm);
      const take = this.#take;
      const events = take ? phrase.events.map((e) => ({ ...e, t: Math.max(0, when - this.#origin + e.t) })) : []; // auch wer im Vorlauf tippt, beginnt bei null
      take?.events.push(...events);
      return {
        end: when + phrase.duration,
        stop: () => {
          phrase.stop();
          if (take !== this.#take || !take) return;
          const now = this.#now - this.#origin;
          take.events = take.events.filter((e) => !events.includes(e) || e.t < now);
          for (const e of events) e.dur = Math.min(e.dur, Math.max(0.05, now - e.t));
        },
      };
    },
  };

  // ---------- Aufnahme und Wiedergabe ----------

  /** Audio-Zeit von Songsekunde 0 */
  get origin() {
    return this.#origin;
  }

  /** withVoice: nebenher läuft eine Gesangsaufnahme, die am Songanfang ausgerichtet bleibt. */
  record({ withVoice = false } = {}) {
    this.stop();
    const hasBeatTrack = this.tracks.some((t) => t.inst === 'beat');
    const beatRunning = this.#beat.playing;
    this.#take = { events: [], beatEvents: hasBeatTrack ? null : [], withVoice };
    this.recording = true;
    this.#run();
    if (beatRunning) {
      // Song und Beat beginnen gemeinsam auf der Eins; ein schon aufgenommener Beat läuft als Spur mit
      if (hasBeatTrack) this.#beat.stop();
      else this.#beat.start(this.#origin);
    }
    this.#changed();
  }

  /** Spielt ab Songsekunde from. */
  play(from = 0) {
    this.stop();
    if (!this.tracks.length) return;
    this.measure();
    this.#beat.stop();
    this.playing = true;
    this.#run(from);
    this.#changed();
  }

  stop() {
    if (!this.playing && !this.recording) return;
    clearInterval(this.#timer);
    if (this.recording) this.#finishTake();
    this.#engine.stopAll();
    this.playing = false;
    this.recording = false;
    this.#queue = [];
    this.#singing.clear();
    this.#changed();
  }

  // ---------- Spuren ----------

  remove(id) {
    this.#track(id).muted = true; // eine laufende Wiedergabe überspringt den Rest der Spur
    this.#singing.get(id)?.stop();
    this.#singing.delete(id);
    this.tracks = this.tracks.filter((t) => t.id !== id);
    if (!this.tracks.length && this.playing) this.stop();
    this.#save();
    this.#changed();
  }

  toggleMute(id) {
    const track = this.#track(id);
    track.muted = !track.muted;
    this.#singing.get(id)?.setLevel(track.muted ? 0 : track.volume);
    this.#save();
    this.#changed();
  }

  setVolume(id, volume) {
    const track = this.#track(id);
    track.volume = Math.min(1.5, Math.max(0, volume));
    if (!track.muted) this.#singing.get(id)?.setLevel(track.volume);
    clearTimeout(this.#saveTimer); // beim Schieben nicht bei jedem Pixel speichern
    this.#saveTimer = setTimeout(() => this.#save(), 300);
  }

  /** Neue Spur aus fertigen Ereignissen, etwa einer Gesangsaufnahme. */
  add(name, events) {
    const track = this.#addTrack(name, mainSound(events), events);
    this.#save();
    this.#changed();
    return track;
  }

  /** Effekt, Echo oder Lage einer Gesangsspur ändern; die Aufnahme selbst bleibt unberührt. */
  changeVoice(id, changes) {
    const event = this.#track(id)?.events[0];
    if (!event) return;
    Object.assign(event, changes);
    this.tracks = [...this.tracks]; // Songlänge neu berechnen
    this.#singing.get(id)?.change(event);
    this.#save();
    this.#changed();
  }

  /** Ersetzt den ganzen Song, etwa durch eine Vorlage. list: Spuren mit { name, events } und wahlweise grid, muted, volume. */
  open(list) {
    this.stop();
    this.tracks = list.map((track, i) => ({ muted: false, volume: 1, ...track, id: i + 1, inst: track.grid ? 'beat' : mainSound(track.events) }));
    this.#save();
    this.#changed();
  }

  clear() {
    this.open([]);
  }

  /**
   * Rechnet den Song mit derselben Klang-Engine in eine WAV-Datei (44,1 kHz, Stereo, 16 Bit).
   * onProgress meldet den gerechneten Anteil (0..1), signal bricht ab.
   */
  async exportWav(onProgress = () => {}, signal) {
    const entries = this.#entries().filter(({ track }) => !track.muted);
    if (!entries.length) throw new Error('Es gibt noch nichts zum Speichern. Nimm zuerst etwas auf.');
    await this.#engine.prefer(entries.map(({ event }) => event)); // auf langsamem Netz fehlen kurz nach dem Start noch Klänge
    const seconds = this.#endOf(entries.map(({ event }) => event)) + TAIL;
    const lead = Math.round(LEAD_IN * EXPORT_RATE); // Vorlauf: Kompressoren schwingen erst ein, sonst wäre der erste Schlag zu leise
    const ctx = new OfflineAudioContext(2, Math.ceil(lead + seconds * EXPORT_RATE), EXPORT_RATE);
    const engine = new this.#engine.constructor(ctx, this.#engine.sounds);
    engine.tempo = this.#bpm;
    // Häppchenweise einplanen, denn auch wartende Töne kosten Rechenzeit: Dichte Songs brauchen kurze Häppchen, dünne lange
    let next = 0;
    const plan = (from) => {
      const full = entries[next + EXPORT_BATCH]?.event.t ?? Infinity;
      const until = ctx.suspend ? Math.min(from + 1, Math.max(from + 0.1, full)) : Infinity; // Firefox kann das Rechnen nicht anhalten
      for (; next < entries.length && entries[next].event.t < until; next++) {
        const { track, event } = entries[next];
        engine.play(event, LEAD_IN + event.t, track.volume);
      }
      if (until >= seconds) return;
      ctx.suspend(until).then(() => {
        // Das Rechnen selbst lässt sich nicht abbrechen; ohne Töne ist der Rest aber schnell durch und der Speicher wieder frei
        if (signal?.aborted) engine.stopAll();
        else {
          onProgress((until / seconds) * 0.95);
          plan(until);
        }
        ctx.resume();
      });
    };
    plan(0);
    const buffer = await ctx.startRendering();
    signal?.throwIfAborted();
    const channels = [0, 1].map((c) => buffer.getChannelData(c).subarray(lead));
    const peak = peakOf(channels);
    const gain = peak ? Math.min(2, 0.86 / peak) : 1; // auf gut hörbare Lautstärke bringen; der Rest ist Luft für Spitzen zwischen den Proben
    const wav = encodeWav(channels, EXPORT_RATE, gain);
    onProgress(1);
    return new Blob([wav], { type: 'audio/wav' });
  }

  // ---------- intern ----------

  get #now() {
    return this.#engine.ctx.currentTime;
  }

  /** Tempo des Songs, sonst des Beats. */
  get #bpm() {
    return this.#tracks.find((track) => track.grid)?.grid.bpm ?? this.#beat.bpm;
  }

  /** Songzeit eines Tastendrucks. Wer zu Gehörtem spielt, hört es um die Ausgabeverzögerung später; das wird abgezogen. */
  #playedAt() {
    const { outputLatency, baseLatency } = this.#engine.ctx;
    return round(Math.max(0, this.#now - this.#origin - (outputLatency || baseLatency || 0)));
  }

  #songTime(when) {
    return when === undefined ? this.#playedAt() : round(Math.max(0, when - this.#origin));
  }

  #track(id) {
    return this.tracks.find((t) => t.id === id);
  }

  /** Hält fest, wie lange ein losgelassener Klang gedauert hat. */
  #close(event) {
    event.dur ??= round(Math.max(0.05, this.#playedAt() - event.t));
  }

  /** Wann das letzte Ereignis ausgeklungen ist. */
  #endOf(events) {
    return events.reduce((end, e) => Math.max(end, e.t + this.#engine.describe(e).seconds), 0);
  }

  #entries() {
    return this.tracks.flatMap((track) => track.events.map((event) => ({ track, event }))).sort(byTime);
  }

  /** Erster Schlag des hörbaren Beats ab after, live oder als Spur, sonst der nächste; ohne Beat: ohne Warten. */
  grid(after) {
    if (this.#beat.playing) return { when: this.#beat.nextGrid(after), bpm: this.#beat.bpm };
    const grid = (this.playing || this.recording) && this.tracks.find((t) => t.grid)?.grid;
    if (!grid) return { when: after ?? this.#now, bpm: this.#beat.bpm };
    const beat = 60 / grid.bpm;
    const start = this.#origin + grid.start;
    return { when: start + Math.max(0, Math.ceil(((after ?? this.#now + 0.005) - start) / beat)) * beat, bpm: grid.bpm };
  }

  #run(from = 0) {
    this.#origin = this.#now + LEAD_IN - from;
    this.#engine.tempo = this.#bpm;
    this.#queue = this.#entries().flatMap(({ track, event }) => restOf(event, from).map((rest) => ({ track, event: rest })));
    this.#cursor = 0;
    this.#timer = setInterval(() => this.#tick(), TICK);
    this.#tick();
  }

  #tick() {
    const position = this.#now - this.#origin;
    while (this.#cursor < this.#queue.length && this.#queue[this.#cursor].event.t < position + LOOKAHEAD) {
      const { track, event } = this.#queue[this.#cursor++];
      if (event.t <= position - 0.1) continue; // Verpasstes (z. B. nach gesperrtem Handy) überspringen statt gestaut abzuspielen
      if (event.type === 'voice') this.#singing.set(track.id, this.#engine.play(event, this.#origin + event.t, track.muted ? 0 : track.volume));
      else if (!track.muted) this.#engine.play(event, this.#origin + event.t, track.volume);
    }
    if (this.recording && position >= MAX_SECONDS) {
      this.stop();
      this.dispatchEvent(new Event('limit'));
    } else if (!this.recording && position > this.length + 0.3) this.stop();
  }

  #finishTake() {
    const { events, beatEvents, withVoice } = this.#take;
    const end = this.#playedAt();
    this.#take = null;
    const played = events.filter((e) => e.t <= end).sort((a, b) => a.t - b.t); // noch nicht erklungene Teile eines Laufs entfallen
    for (const e of played) if (e.type === 'note') e.dur = round(Math.min(e.dur ?? Infinity, Math.max(0.05, end - e.t)));

    const heardBeat = (beatEvents ?? []).filter((e) => e.t <= end).map((e) => ({ ...e, t: round(Math.max(0, e.t)) }));
    if (heardBeat.length) {
      const { bpm, playing } = this.#beat;
      const onBeat = playing ? this.#beat.nextGrid() - this.#origin : heardBeat[0].t;
      this.#addTrack('Beat', 'beat', heardBeat).grid = { start: round(onBeat % (60 / bpm)), bpm };
    }
    this.#beat.stop();
    if (played.length) {
      const silence = this.tracks.length || withVoice ? 0 : played[0].t; // allein gespielt: die Pause vor dem ersten Ton entfällt
      const main = mainSound(played);
      const { name } = this.#engine.describe(played.find((e) => (e.inst ?? e.type) === main));
      this.#addTrack(name ?? 'Spur', main, played.map((e) => ({ ...e, t: round(e.t - silence) })));
    }
    this.#save();
  }

  #addTrack(name, inst, events) {
    const same = this.tracks.filter((t) => t.inst === inst).length;
    const id = this.tracks.reduce((max, t) => Math.max(max, t.id), 0) + 1;
    const track = { id, name: same ? `${name} ${same + 1}` : name, inst, events, muted: false, volume: 1 };
    this.tracks = [...this.tracks, track];
    return track;
  }

  #save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.tracks));
      this.saved = true;
      if (this.tracks.length) keepData();
    } catch {
      this.saved = false; // Speicher voll oder privater Modus: Die Oberfläche weist darauf hin
    }
  }

  #load() {
    try {
      const tracks = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return Array.isArray(tracks) ? tracks.filter(isTrack) : [];
    } catch {
      return []; // kein Zugriff oder beschädigte Daten: mit leerem Song beginnen
    }
  }

  #changed() {
    this.dispatchEvent(new Event('change'));
  }
}

/* Gespeichertes prüfen: Andere Seiten derselben Adresse können den Speicher auch beschreiben */
const isNumber = Number.isFinite;
const MAX_TIME = MAX_SECONDS + 60; // etwas Luft über der Aufnahmegrenze, falls das Handy beim Stoppen hängt
const isGlide = (g) => Array.isArray(g) && within(g[0], -1, MAX_TIME) && within(g[1], 0, 127) && (g[2] === undefined || within(g[2], 0, 1));

function isEvent(e) {
  if (!e || !within(e.t, 0, MAX_TIME)) return false;
  if (e.type === 'note') return isName(e.inst) && within(e.midi, 0, 127) && within(e.dur, 0, MAX_TIME) && within(e.vel, 0, 2) && Array.isArray(e.glides) && e.glides.every(isGlide);
  if (e.type === 'hit') return isName(e.id) && within(e.vel, 0, 2);
  if (e.type === 'voice') return isVoiceEvent(e, MAX_TIME);
  return e.type === 'clip' && isName(e.id) && (e.dur == null || within(e.dur, 0, MAX_TIME));
}

export function isTrack(t) {
  return Boolean(t) && isNumber(t.id) && typeof t.name === 'string' && typeof t.muted === 'boolean' && within(t.volume, 0, 1.5)
    && (t.grid === undefined || (within(t.grid?.start, -1, MAX_TIME) && within(t.grid.bpm, 20, 400)))
    && Array.isArray(t.events) && t.events.length > 0 && t.events.every(isEvent);
}

/** Was ab Songsekunde from noch erklingt, als Liste mit höchstens einem Ereignis. Schläge und Rufe setzen nicht mittendrin ein. */
function restOf(event, from) {
  const gone = from - event.t;
  if (gone <= 0) return [event];
  if (event.dur - gone < SHORTEST) return [];
  const rest = { ...event, t: from, dur: event.dur - gone };
  if (event.type === 'voice') return [{ ...rest, skip: event.skip + gone }];
  if (event.type !== 'note') return [];
  const reached = event.glides.filter(([dt]) => dt <= gone).at(-1);
  const glides = event.glides.filter(([dt]) => dt > gone).map(([dt, ...target]) => [dt - gone, ...target]);
  return [{ ...rest, midi: reached?.[1] ?? event.midi, glides }];
}

/** Instrument oder Art, die in einer Spur am häufigsten vorkommt. */
function mainSound(events) {
  const counts = new Map();
  for (const { inst, type } of events) counts.set(inst ?? type, (counts.get(inst ?? type) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
}

/** 16-Bit-PCM mit Standardkopf (RIFF/WAVE). */
export function encodeWav(channels, sampleRate, gain = 1) {
  const frames = channels[0].length;
  const blockAlign = channels.length * 2;
  const view = new DataView(new ArrayBuffer(44 + frames * blockAlign));
  const text = (at, value) => Array.from(value, (c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, view.byteLength - 8, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, frames * blockAlign, true);
  let at = 44;
  for (let i = 0; i < frames; i++) {
    for (const data of channels) {
      view.setInt16(at, Math.round(Math.max(-1, Math.min(1, data[i] * gain)) * 32767), true);
      at += 2;
    }
  }
  return view.buffer;
}
