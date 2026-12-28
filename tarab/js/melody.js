// Melodie-Erkennung: sucht in einer Aufnahme die führende Stimme und macht Noten in Vierteltönen daraus.
// Reine Rechnung ohne DOM und ohne Netz. Weg: Obertöne je Zeitfenster zusammenzählen, daraus den wahrscheinlichsten
// Verlauf wählen (Viterbi), wiederholte Töne am neuen Anschlag trennen, Ausreißer in die passende Tonleiter holen.

import { MAQAMAT } from './theory.js';

const RATE = 11025; // Hz; mehr braucht die Melodie nicht
const SIZE = 2048; // Punkte je Spektrum
const WINDOW = 1400; // Proben je Fenster, rund 0,13 s
const HOP = 160; // Proben zwischen zwei Fenstern, rund 15 ms
const FRAME = HOP / RATE;

const LOW = 48; // tiefster gesuchter Ton (MIDI), darunter spielt der Bass
const HIGH = 90;
const FINE = 10; // Raster der Tonstärken je Halbton
const BINS = (HIGH - LOW) * FINE + 1;
const STATES = (HIGH - LOW) * 2 + 1; // Vierteltöne
const HARMONICS = 8;
const FADE = 0.8; // so viel weniger zählt jeder weitere Oberton
const SPREAD = 3; // Rasterschritte, die ein Teilton nach beiden Seiten streut
const TOPS = 24; // stärkste Teiltöne je Fenster

const SWITCH = 2.6; // Kosten eines Tonwechsels: höher = ruhiger, niedriger = mehr Verzierungen
const REST = 0.3; // so stark muss ein Ton mindestens sein, sonst ist Pause
const LEAD = 0.12; // Vorteil je Oktave nach oben, denn die Melodie liegt meist über der Begleitung
const NEAR = 7; // Halbtöne um die mittlere Lage, in denen jeder Ton gleich viel zählt
const FAR = 0.8; // Abzug je Oktave darüber hinaus
const SHORTEST = 0.07; // Sekunden
const STROKE = 0.02; // Sekunden je Messpunkt bei der Suche nach Anschlägen
const GAP = 0.11; // Sekunden zwischen zwei Anschlägen derselben Taste
const STRIKE = 0.5; // so viel lauter (natürlicher Logarithmus) wird ein Ton beim Anschlag mindestens
const CLEAR = 1.5; // ab hier ist es immer ein Anschlag
const USUAL = 0.6; // dieser Anteil der Schwankungen gilt als üblich
const OUTLIER = 1.8; // ein Anschlag muss das Übliche um so viel übertreffen

const toMidi = (hz) => 69 + 12 * Math.log2(hz / 440);
const toHz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/**
 * Ergebnis: notes = [{ t, midi, dur }] in Sekunden, midi in Vierteltönen; leer, wenn nichts Melodisches zu hören ist.
 * tune = Halbtöne, um die die Aufnahme höher klingt als notiert.
 * onProgress meldet den Anteil (0..1); zwischendurch bekommt die Oberfläche Zeit zum Zeichnen.
 */
export async function findMelody(samples, rate, onProgress = () => {}) {
  await breathe();
  const sound = resample(samples, rate);
  const strength = await listen(sound, (share) => onProgress(share * 0.95));
  if (!strength) return NOTHING;
  const offset = tuning(strength);
  // Erst grob folgen, dann in der gefundenen Lage: Das hält einzelne Ausflüge in Obertöne und Begleitung fern
  const heard = follow(strength, offset).filter((state) => state >= 0).sort();
  if (!heard.length) return NOTHING;
  await breathe();
  const path = follow(strength, offset, heard[heard.length >> 1]);
  await breathe();
  const { notes, tune } = onPlainKeys(inScale(strokes(sound, segments(path), offset)), offset);
  onProgress(1);
  return { notes: notes.map(({ t, midi, dur }) => ({ t: round(t), midi, dur: round(dur) })), tune: round(tune) };
}

const NOTHING = { notes: [], tune: 0 };
const round = (n) => Math.round(n * 1000) / 1000;
const breathe = () => new Promise((resolve) => { setTimeout(resolve); });

/** Tiefpass und Umrechnung auf RATE; zwischen den Proben wird gerade verbunden. */
function resample(samples, rate) {
  const step = rate / RATE;
  const half = Math.ceil(4 * step);
  const filter = Float32Array.from({ length: 2 * half + 1 }, (_, i) => {
    const x = (i - half) / step;
    const wave = x ? Math.sin(Math.PI * x * 0.9) / (Math.PI * x) : 0.9;
    return wave * (0.5 + 0.5 * Math.cos((Math.PI * (i - half)) / (half + 1))) / step;
  });
  const out = new Float32Array(Math.floor(samples.length / step));
  for (let i = 0; i < out.length; i++) {
    const at = Math.round(i * step);
    let sum = 0;
    for (let k = Math.max(0, half - at); k < filter.length && at + k - half < samples.length; k++) sum += samples[at + k - half] * filter[k];
    out[i] = sum;
  }
  return out;
}

/** Schnelle Fourier-Transformation am Platz. */
function makeFft(size) {
  const cos = Float32Array.from({ length: size / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / size));
  const sin = Float32Array.from({ length: size / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / size));
  return (re, im) => {
    for (let i = 1, j = 0; i < size; i++) {
      let bit = size >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
    }
    for (let length = 2; length <= size; length *= 2) {
      const half = length / 2;
      const stride = size / length;
      for (let i = 0; i < size; i += length) {
        for (let k = 0; k < half; k++) {
          const a = i + k;
          const b = a + half;
          const wr = cos[k * stride];
          const wi = sin[k * stride];
          const xr = re[b] * wr - im[b] * wi;
          const xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr;
          im[b] = im[a] - xi;
          re[a] += xr;
          im[a] += xi;
        }
      }
    }
  };
}

/** Wie stark klingt je Zeitfenster jeder Ton samt seinen Obertönen? undefined bei Stille. */
async function listen(sound, onProgress) {
  const frames = Math.max(0, Math.floor((sound.length - WINDOW) / HOP) + 1);
  const strength = Array.from({ length: frames }, () => new Float32Array(BINS));
  const fft = makeFft(SIZE);
  const hann = Float32Array.from({ length: WINDOW }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / WINDOW));
  const re = new Float32Array(SIZE);
  const im = new Float32Array(SIZE);
  const power = new Float32Array(SIZE / 2);
  const first = Math.floor((toHz(LOW) * SIZE) / RATE);
  let loudest = 0;

  for (let f = 0; f < frames; f++) {
    if (f % 100 === 0) { onProgress(f / frames); await breathe(); }
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < WINDOW; i++) re[i] = sound[f * HOP + i] * hann[i];
    fft(re, im);
    for (let i = 0; i < power.length; i++) power[i] = Math.hypot(re[i], im[i]);

    const peaks = [];
    for (let i = Math.max(2, first); i < power.length - 1; i++) {
      if (power[i] <= power[i - 1] || power[i] < power[i + 1] || power[i] < 1e-3) continue;
      const [a, b, c] = [power[i - 1], power[i], power[i + 1]].map((v) => Math.log(v + 1e-9));
      const shift = (0.5 * (a - c)) / (a - 2 * b + c || 1);
      peaks.push({ midi: toMidi(((i + shift) * RATE) / SIZE), level: Math.sqrt(power[i]) });
    }
    peaks.sort((x, y) => y.level - x.level);

    const row = strength[f];
    for (const { midi, level } of peaks.slice(0, TOPS)) {
      for (let h = 1, weight = 1; h <= HARMONICS; h++, weight *= FADE) {
        const center = (midi - 12 * Math.log2(h) - LOW) * FINE;
        if (center < 0) break;
        for (let bin = Math.max(0, Math.ceil(center - SPREAD)); bin <= Math.min(BINS - 1, center + SPREAD); bin++) {
          row[bin] += level * weight * Math.cos(((bin - center) / SPREAD) * (Math.PI / 2)) ** 2;
        }
      }
    }
    for (const v of row) if (v > loudest) loudest = v;
  }
  if (!loudest) return undefined;

  // Bezug ist die Lautstärke der meisten Fenster, nicht der lauteste Schlag
  const tops = strength.map((row) => row.reduce((max, v) => Math.max(max, v), 0)).sort((a, b) => a - b);
  const reference = tops[Math.floor(tops.length * 0.8)] || loudest;
  for (const row of strength) for (let i = 0; i < BINS; i++) row[i] /= reference;
  return strength;
}

/** Um wie viele Halbtöne (−0,25 bis 0,25) die Aufnahme neben dem Viertelton-Raster liegt. */
function tuning(strength) {
  let x = 0;
  let y = 0;
  for (const row of strength) {
    let best = 0;
    for (let i = 1; i < BINS; i++) if (row[i] > row[best]) best = i;
    const angle = (2 * Math.PI * best) / (FINE / 2);
    x += row[best] * Math.cos(angle);
    y += row[best] * Math.sin(angle);
  }
  return Math.atan2(y, x) / (4 * Math.PI);
}

/** Wahrscheinlichster Verlauf: je Fenster ein Viertelton (0..STATES-1) oder -1 für Pause. center = mittlere Lage der Melodie. */
function follow(strength, offset, center) {
  const REST_STATE = STATES;
  const favour = Float32Array.from({ length: STATES }, (_, s) => {
    const away = center === undefined ? 0 : Math.max(0, Math.abs(s - center) / 2 - NEAR) / 12;
    return (1 + (LEAD * s) / 24) * Math.max(0, 1 - FAR * away);
  });
  const from = strength.map(() => new Int16Array(STATES + 1));
  let score = new Float32Array(STATES + 1).fill(-SWITCH, 0, REST_STATE); // vor dem ersten Ton ist Pause
  let next = new Float32Array(STATES + 1);
  strength.forEach((row, f) => {
    let best = 0;
    for (let s = 1; s <= STATES; s++) if (score[s] > score[best]) best = s;
    for (let s = 0; s <= STATES; s++) {
      const jump = score[best] - SWITCH;
      from[f][s] = score[s] >= jump ? s : best;
      const gain = s === REST_STATE ? REST : row[Math.min(BINS - 1, Math.max(0, Math.round((s / 2 + offset) * FINE)))] * favour[s];
      next[s] = Math.max(score[s], jump) + gain;
    }
    [score, next] = [next, score];
  });
  const path = new Int16Array(strength.length);
  let state = score.indexOf(Math.max(...score));
  for (let f = path.length - 1; f >= 0; f--) {
    path[f] = state === REST_STATE ? -1 : state;
    state = from[f][state];
  }
  return path;
}

/** Zusammenhängende gleiche Töne. Zeiten zählen ab der Mitte des Fensters. */
function segments(path) {
  const found = [];
  const time = (f) => f * FRAME + WINDOW / 2 / RATE;
  for (let f = 0, start = 0; f <= path.length; f++) {
    if (f < path.length && path[f] === path[start]) continue;
    if (path[start] >= 0) found.push({ t: time(start), end: time(f), midi: LOW + path[start] / 2 });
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
  const opening = WINDOW / RATE / STROKE; // Messpunkte am Tonanfang: Dort schwillt jeder Ton an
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
      const first = start === t && at - t < WINDOW / RATE;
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

/** Sucht die Tonleiter, in die die meisten Töne passen, und holt Nachbarn im Viertelton-Abstand hinein. */
function inScale(notes) {
  const weight = new Float32Array(24);
  for (const { midi, dur } of notes) weight[(midi * 2) % 24] += dur;
  let best = -1;
  let scale;
  for (const { steps } of MAQAMAT) {
    for (let tonic = 0; tonic < 24; tonic++) {
      const tones = steps.map((s) => (tonic + s) % 24);
      const sum = tones.reduce((total, tone) => total + weight[tone], 0);
      if (sum > best) { best = sum; scale = new Set(tones); }
    }
  }
  const fits = (quarters) => scale.has(((quarters % 24) + 24) % 24);
  return notes.map((note) => {
    const quarters = note.midi * 2;
    if (fits(quarters)) return note;
    const near = [quarters - 1, quarters + 1].filter(fits).sort((a, b) => weight[b % 24] - weight[a % 24])[0];
    return near === undefined ? note : { ...note, midi: near / 2 };
  });
}

/** Liegt fast alles auf Vierteltönen, ist die Aufnahme anders gestimmt: Dann rücken die Noten auf die normalen Tasten. */
function onPlainKeys(notes, offset) {
  const quarter = notes.reduce((sum, { midi, dur }) => sum + (midi % 1 ? dur : -dur), 0);
  if (quarter <= 0) return { notes, tune: offset };
  const step = offset > 0 ? 0.5 : -0.5;
  return { notes: notes.map((note) => ({ ...note, midi: note.midi + step })), tune: offset - step };
}
