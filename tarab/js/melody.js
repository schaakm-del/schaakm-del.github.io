// Melodie-Erkennung: sucht in einer Aufnahme die führende Stimme und macht Noten in Vierteltönen daraus.
// Weg: Ein kleines neuronales Netz (SwiftF0, ../netz/) hört je Zeitfenster, welche Tonhöhen klingen könnten. Daraus wird der
// wahrscheinlichste Verlauf gewählt (Viterbi), erst frei, dann mit Vorliebe für die gefundene Tonleiter. Wiederholte Töne
// werden am neuen Anschlag getrennt. Im Browser rechnet das ein Worker, damit die Seite bedienbar bleibt.

import { MAQAMAT } from './theory.js';

/** Dateien des Netzes, vom Ordner der App aus. */
export const NET = ['netz/netz.wasm', 'netz/tonhoehe.bin'];

const RATE = 16000; // Hz, so erwartet es das Netz
const HOP = 256; // Proben zwischen zwei Fenstern, 16 ms
const FRAME = HOP / RATE;
const PIECE = 240; // Fenster je Rechenschritt, dazwischen kommt der Fortschritt

// Ausgang des Netzes: 95 Tonhöhen in gleichen Schritten, dahinter der Wert, ob überhaupt ein Ton klingt (beides als Logit)
const PITCHES = 95;
const VALUES = PITCHES + 1;
const LOWEST = 30.232645; // MIDI der ersten Tonhöhe
const STEP = 0.6997183; // Halbtöne

const LOW = 40; // tiefster gesuchter Ton (MIDI): tiefe Männerstimme; darunter spielt der Bass
const HIGH = 90;
const STATES = (HIGH - LOW) * 2 + 1; // Vierteltöne
const UNLIKELY = -7; // so wenig zählt ein Ton mindestens (Logarithmus der Wahrscheinlichkeit)
const BLUR = 0.45; // Halbtöne, um die eine Stimme um den Ton schwankt
const SWITCH = 7; // Kosten eines Tonwechsels: höher = ruhiger, niedriger = mehr Verzierungen
const REST = -1.6; // Vorliebe für Pausen
const NEAR = 9; // Halbtöne um die mittlere Lage, in denen jeder Ton gleich viel zählt
const FAR = 3; // Abzug je Oktave darüber hinaus
const FOREIGN = 1.2; // Abzug für Töne neben der Tonleiter
const SHORTEST = 0.07; // Sekunden
const STROKE = 0.02; // Sekunden je Messpunkt bei der Suche nach Anschlägen
const OPENING = 0.13; // Sekunden am Tonanfang, in denen jeder Ton anschwillt
const GAP = 0.11; // Sekunden zwischen zwei Anschlägen derselben Taste
const STRIKE = 0.5; // so viel lauter (natürlicher Logarithmus) wird ein Ton beim Anschlag mindestens
const CLEAR = 1.5; // ab hier ist es immer ein Anschlag
const USUAL = 0.6; // dieser Anteil der Schwankungen gilt als üblich
const OUTLIER = 1.8; // ein Anschlag muss das Übliche um so viel übertreffen

const toHz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/**
 * Ergebnis: notes = [{ t, midi, dur }] in Sekunden, midi in Vierteltönen; leer, wenn nichts Melodisches zu hören ist.
 * tune = Halbtöne, um die die Aufnahme höher klingt als notiert.
 * onProgress meldet den Anteil (0..1); wirft es, bricht die Suche ab.
 */
export function findMelody(samples, rate, onProgress = () => {}) {
  if (typeof Worker === 'undefined') return search(samples, rate, onProgress);
  const worker = new Worker(new URL('./melody-worker.js', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      if (data.error) reject(new Error(data.error));
      else if (data.found) resolve(data.found);
      else try { onProgress(data.share); } catch (error) { reject(error); }
    };
    worker.onerror = (event) => reject(new Error(event.message || 'Die Notensuche ließ sich nicht starten.'));
    worker.postMessage({ samples, rate });
  }).finally(() => worker.terminate());
}

/** Die eigentliche Suche; findMelody lässt sie im Worker laufen. */
export async function search(samples, rate, onProgress = () => {}) {
  const sound = resample(samples, rate);
  const evidence = await listen(sound, (share) => onProgress(share * 0.95));
  const offset = tuning(evidence);
  // Erst grob folgen, dann in der gefundenen Lage und Tonleiter: Das hält Ausflüge in Obertöne und Begleitung fern
  const heard = follow(evidence, offset).filter((state) => state >= 0);
  if (!heard.length) return NOTHING;
  const path = follow(evidence, offset, { center: heard.slice().sort()[heard.length >> 1], scale: scaleOf(heard) });
  const { notes, tune } = onPlainKeys(strokes(sound, segments(path), offset), offset);
  onProgress(1);
  return { notes: notes.map(({ t, midi, dur }) => ({ t: round(t), midi, dur: round(dur) })), tune: round(tune) };
}

const NOTHING = { notes: [], tune: 0 };
const round = (n) => Math.round(n * 1000) / 1000;

/** Tiefpass und Umrechnung auf RATE. */
function resample(samples, rate) {
  const step = rate / RATE;
  const width = Math.max(1, step);
  const half = Math.ceil(12 * width);
  const PHASES = 256; // so fein ist die Lage zwischen zwei Proben aufgelöst
  const filters = Array.from({ length: PHASES }, (_, p) => Float32Array.from({ length: 2 * half + 1 }, (_, i) => {
    const x = (i - half - p / PHASES) / width;
    const wave = x ? Math.sin(Math.PI * x * 0.94) / (Math.PI * x) : 0.94;
    return Math.abs(x) >= 12 ? 0 : wave * (0.5 + 0.5 * Math.cos((Math.PI * x) / 12)) / width;
  }));
  const out = new Float32Array(Math.floor(samples.length / step));
  for (let i = 0; i < out.length; i++) {
    const at = Math.floor(i * step);
    const filter = filters[Math.min(PHASES - 1, Math.round((i * step - at) * PHASES))];
    let sum = 0;
    for (let k = Math.max(0, half - at); k < filter.length && at + k - half < samples.length; k++) sum += samples[at + k - half] * filter[k];
    out[i] = sum;
  }
  return out;
}

/** Lädt das Netz und lässt es alle Zeitfenster hören: je Fenster 96 Werte. */
async function listen(sound, onProgress) {
  const frames = Math.ceil(sound.length / HOP);
  const out = new Float32Array(frames * VALUES);
  const load = async (file) => {
    const response = await fetch(new URL(`../${file}`, import.meta.url));
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${file}`);
    return response.arrayBuffer();
  };
  const [code, weights] = await Promise.all(NET.map(load));
  const { instance: { exports: net } } = await WebAssembly.instantiate(code, { mathe: Math });
  const place = (data, address) => new Float32Array(net.memory.buffer, address, data.length).set(data);
  place(new Float32Array(weights), net.prepare(weights.byteLength / 4, PIECE + 16));
  const input = net.reserve(sound.length * 4);
  place(sound, input);
  const output = net.reserve(PIECE * VALUES * 4);
  for (let f = 0; f < frames; f += PIECE) {
    onProgress(f / frames);
    const count = Math.min(PIECE, frames - f);
    net.pitches(input, sound.length, f, count, output);
    out.set(new Float32Array(net.memory.buffer, output, count * VALUES), f * VALUES);
  }
  return candidates(out);
}

/** Aus den Werten des Netzes je Fenster: voiced und silent (Logarithmus der Wahrscheinlichkeit) und mögliche Töne { midi, level }. */
function candidates(values) {
  return Array.from({ length: values.length / VALUES }, (_, f) => {
    const row = values.subarray(f * VALUES, (f + 1) * VALUES);
    const pitches = row.subarray(0, PITCHES);
    const top = pitches.reduce((max, v) => Math.max(max, v), -Infinity);
    const all = top + Math.log(pitches.reduce((sum, v) => sum + Math.exp(v - top), 0));
    const tones = [];
    for (let i = 1; i < PITCHES - 1; i++) {
      if (pitches[i] < pitches[i - 1] || pitches[i] <= pitches[i + 1] || pitches[i] - all < UNLIKELY) continue;
      const [a, c] = [Math.exp(pitches[i - 1] - pitches[i]), Math.exp(pitches[i + 1] - pitches[i])];
      tones.push({ midi: LOWEST + (i + (c - a) / (1 + a + c)) * STEP, level: pitches[i] + Math.log(1 + a + c) - all });
    }
    return { voiced: -Math.log1p(Math.exp(-row[PITCHES])), silent: -Math.log1p(Math.exp(row[PITCHES])), tones };
  });
}

/** Um wie viele Halbtöne (−0,25 bis 0,25) die Aufnahme neben dem Viertelton-Raster liegt. */
function tuning(evidence) {
  let x = 0;
  let y = 0;
  for (const { voiced, tones } of evidence) {
    for (const { midi, level } of tones) {
      const weight = Math.exp(voiced + level);
      x += weight * Math.cos(4 * Math.PI * midi);
      y += weight * Math.sin(4 * Math.PI * midi);
    }
  }
  return Math.atan2(y, x) / (4 * Math.PI);
}

/** Wahrscheinlichster Verlauf: je Fenster ein Viertelton (0..STATES-1) oder -1 für Pause. center = mittlere Lage der Melodie. */
function follow(evidence, offset, { center, scale } = {}) {
  const REST_STATE = STATES;
  const favour = Float32Array.from({ length: STATES }, (_, s) => {
    const away = center === undefined ? 0 : Math.max(0, Math.abs(s - center) / 2 - NEAR) / 12;
    return -FAR * away - (scale && !scale.has((s + 2 * LOW) % 24) ? FOREIGN : 0);
  });
  const from = evidence.map(() => new Int16Array(STATES + 1));
  const gain = new Float32Array(STATES + 1);
  let score = new Float32Array(STATES + 1).fill(-SWITCH, 0, REST_STATE); // vor dem ersten Ton ist Pause
  let next = new Float32Array(STATES + 1);
  evidence.forEach(({ voiced, silent, tones }, f) => {
    gain.fill(UNLIKELY);
    for (const { midi, level } of tones) {
      const at = (midi - offset - LOW) * 2;
      for (let s = Math.max(0, Math.ceil(at - 4)); s <= Math.min(STATES - 1, at + 4); s++) {
        gain[s] = Math.max(gain[s], level - (((s - at) / 2 / BLUR) ** 2) / 2);
      }
    }
    for (let s = 0; s < STATES; s++) gain[s] += voiced + favour[s];
    gain[REST_STATE] = silent + REST;
    let best = 0;
    for (let s = 1; s <= STATES; s++) if (score[s] > score[best]) best = s;
    const jump = score[best] - SWITCH;
    for (let s = 0; s <= STATES; s++) {
      from[f][s] = score[s] >= jump ? s : best;
      next[s] = Math.max(score[s], jump) + gain[s];
    }
    [score, next] = [next, score];
  });
  const path = new Int16Array(evidence.length);
  let state = score.indexOf(Math.max(...score));
  for (let f = path.length - 1; f >= 0; f--) {
    path[f] = state === REST_STATE ? -1 : state;
    state = from[f][state];
  }
  return path;
}

/** Zusammenhängende gleiche Töne. */
function segments(path) {
  const found = [];
  for (let f = 0, start = 0; f <= path.length; f++) {
    if (f < path.length && path[f] === path[start]) continue;
    if (path[start] >= 0) found.push({ t: Math.max(0, start - 0.5) * FRAME, end: (f - 0.5) * FRAME, midi: LOW + path[start] / 2 });
    start = f;
  }
  return found;
}

/** Teilt liegende Töne dort, wo dieselbe Taste neu angeschlagen wird. Vibrato schwankt überall gleich und zählt nicht. */
function strokes(sound, tones, offset) {
  const step = Math.round(STROKE * RATE);
  const meters = new Map(); // je Tonhöhe einmal angelegt
  const rises = tones.map(({ t, end, midi }) => {
    if (!meters.has(midi)) meters.set(midi, levelMeter(sound, toHz(midi + offset)));
    const points = Math.floor(((end - t) * RATE) / step);
    const level = Array.from({ length: points }, (_, i) => meters.get(midi)(Math.round(t * RATE) + i * step));
    return level.map((v, i) => (i < 3 || i > points - 3 ? 0 : Math.max(v, level[i + 1]) - Math.min(level[i - 1], level[i - 2])));
  });
  const opening = OPENING / STROKE; // Messpunkte am Tonanfang: Dort schwillt jeder Ton an
  const hills = rises.flatMap((rise) => rise.filter((v, i) => i > opening && v > 0 && v >= rise[i - 1] && v > rise[i + 1])).sort((a, b) => a - b);
  const usual = hills[Math.floor(hills.length * USUAL)] ?? 0;
  const needed = Math.min(CLEAR, Math.max(STRIKE, usual * OUTLIER));

  const notes = [];
  tones.forEach(({ t, end, midi }, n) => {
    let start = t;
    rises[n].forEach((rise, i) => {
      const at = t + (i - 0.5) * STROKE;
      if (rise < needed || rise < rises[n][i + 1] || end - at < SHORTEST) return;
      // Das Suchfenster sieht einen Ton schon vor seinem Anschlag: Ein Anschlag gleich am Anfang ist der wirkliche Beginn
      const first = start === t && at - t < OPENING;
      if (!first && at - start < GAP) return;
      if (!first) notes.push({ t: start, midi, dur: at - start });
      start = at;
    });
    if (end - start >= SHORTEST) notes.push({ t: start, midi, dur: end - start });
  });
  return notes;
}

/** Messfunktion: Lautstärke (natürlicher Logarithmus) der ersten Teiltöne von hz in einem kurzen Fenster um eine Probe. */
function levelMeter(sound, hz) {
  const half = Math.round(0.022 * RATE);
  const waves = [];
  for (let h = 1; h <= 4 && hz * h < RATE * 0.42; h++) {
    const turn = (2 * Math.PI * hz * h) / RATE;
    for (const wave of [Math.cos, Math.sin]) {
      waves.push(Float32Array.from({ length: 2 * half + 1 }, (_, i) => (0.5 + 0.5 * Math.cos((Math.PI * (i - half)) / half)) * wave(turn * (i - half))));
    }
  }
  return (at) => {
    const from = Math.max(0, half - at);
    const to = Math.min(2 * half + 1, sound.length + half - at);
    const match = (wave) => {
      let sum = 0;
      for (let i = from; i < to; i++) sum += sound[at + i - half] * wave[i];
      return sum;
    };
    let sum = 0;
    for (let i = 0; i < waves.length; i += 2) sum += Math.log(Math.hypot(match(waves[i]), match(waves[i + 1])) + 1e-3);
    return sum / (waves.length / 2);
  };
}

/** Die Tonleiter (Vierteltöne 0..23 ab C), in die der Verlauf am besten passt. */
function scaleOf(heard) {
  const weight = new Float32Array(24);
  for (const state of heard) weight[(state + 2 * LOW) % 24] += 1;
  let best = -1;
  let scale;
  for (const { steps } of MAQAMAT) {
    for (let tonic = 0; tonic < 24; tonic++) {
      const tones = steps.map((s) => (tonic + s) % 24);
      const sum = tones.reduce((total, tone) => total + weight[tone], 0);
      if (sum > best) { best = sum; scale = new Set(tones); }
    }
  }
  return scale;
}

/** Liegt fast alles auf Vierteltönen, ist die Aufnahme anders gestimmt: Dann rücken die Noten auf die normalen Tasten. */
function onPlainKeys(notes, offset) {
  const quarter = notes.reduce((sum, { midi, dur }) => sum + (midi % 1 ? dur : -dur), 0);
  if (quarter <= 0) return { notes, tune: offset };
  const step = offset > 0 ? 0.5 : -0.5;
  return { notes: notes.map((note) => ({ ...note, midi: note.midi + step })), tune: offset - step };
}
