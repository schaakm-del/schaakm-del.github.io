// Melodie-Erkennung: sucht in einer Aufnahme die führende Stimme und macht Noten in Vierteltönen daraus.
// Weg: Ein kleines neuronales Netz (SwiftF0, ../netz/) hört je Zeitfenster, welche Tonhöhen klingen könnten. Wo es unsicher ist,
// hilft die Summe der Obertöne, und Lautes zählt mehr als Leises. Daraus wird der wahrscheinlichste Verlauf gewählt (Viterbi) und in
// Noten geteilt, wiederholte Töne werden am neuen Anschlag getrennt. Wenn niemand singt, sucht ein zweiter Durchgang in den Lücken, was
// dort sonst noch klingt, etwa ein Vorspiel. Am Ende kommt jede Note auf eine Taste der gefundenen Tonleiter. Dazu gehört, wie die
// Stimme um die Taste gleitet, wie laut sie ist und welches Instrument ihr ähnelt: Erst damit klingt die Melodie neben der Aufnahme schön.
// Im Browser rechnet das ein Worker, damit die Seite bedienbar bleibt.

import { MAQAMAT } from './theory.js';
import { glides, suited } from './timbre.js';

/**
 * Dateien des Netzes, vom Ordner der App aus. Geänderte brauchen einen neuen Namen, denn der Service Worker gibt nach einem
 * Update einmal noch die alte Datei heraus, und die passt nicht zum neuen Code.
 */
export const NET = ['netz/netz-2.wasm', 'netz/tonhoehe.bin'];

const RATE = 16000; // Hz, so erwartet es das Netz
const HOP = 256; // Proben zwischen zwei Fenstern, 16 ms
const FRAME = HOP / RATE;
const PIECE = 240; // Fenster je Rechenschritt, dazwischen kommt der Fortschritt

// Je Fenster kommen 95 Tonhöhen in gleichen Schritten, der Wert, ob überhaupt ein Ton klingt (beides als Logit), und die 24
// stärksten Teiltöne als Paare aus Lage und Stärke
const PITCHES = 95;
const VOICED = PITCHES;
const VALUES = PITCHES + 1 + 2 * 24;
const BIN = 7.8125; // Hz, Einheit der Lage
const LOWEST = 30.232645; // MIDI der ersten Tonhöhe
const STEP = 0.6997183; // Halbtöne

const LOW = 40; // tiefster gesuchter Ton (MIDI): tiefe Männerstimme; darunter spielt der Bass
const HIGH = 90;
const STATES = (HIGH - LOW) * 2 + 1; // Vierteltöne
const UNLIKELY = 0.001; // so wahrscheinlich ist jeder Ton mindestens
const FAINT = 0.001; // darunter zählt eine Tonhöhe des Netzes nicht
const BLUR = 0.45; // Halbtöne, um die eine Stimme um den Ton schwankt
const SWITCH = 7; // Kosten eines Tonwechsels: höher = ruhiger, niedriger = mehr Verzierungen
const STRETCH = 0.3; // dazu je Viertelton Abstand, denn Melodien gehen meist kleine Schritte, die Begleitung liegt weiter weg
const SLIDE = 2; // Kosten je Viertelton, um den eine Stimme von Fenster zu Fenster gleitet
const WITHIN = 2; // Vierteltöne, um die eine Note neben dem Weg der Stimme liegen darf
const EARLY = 1.5; // Fenster, um die das Netz einen neuen Ton zu spät meldet
const REST = -2.2; // Vorliebe für Pausen, hier eine Abneigung: lieber ein leiser Ton als eine Lücke
const LEAD = 0.4; // Vorteil je Oktave nach oben, denn die Melodie liegt meist über der Begleitung
const NEAR = 7; // Halbtöne um die mittlere Lage, in denen jeder Ton gleich viel zählt
const FAR = 4; // Abzug je Oktave darüber hinaus
const BLOCK = 62; // Fenster, rund 1 s: So oft wird die mittlere Lage neu bestimmt,
const AROUND = 5; // aus so vielen Abschnitten davor und danach

const HARMONICS = 8;
const FADE = 0.8; // so viel weniger zählt jeder weitere Oberton
const SPREAD = 0.3; // Halbtöne, die ein Teilton nach beiden Seiten streut
const SECOND = 0.2; // Gewicht der Oberton-Summe neben dem Netz
const SHARP = 5; // so deutlich setzt sich darin der stärkste Ton ab
const VOLUME = 0.8; // Gewicht der Lautstärke: Die führende Stimme ist lauter als die Begleitung
const HUSHED = 0.05; // Anteil am Üblichen: leiser macht keinen Unterschied mehr
const NEARBY = 6; // aus so vielen Abschnitten davor und danach ergibt sich, was in einer Lücke üblich ist,
const FAINTEST = 0.25; // aber nie weniger als dieser Anteil dessen, was im ganzen Lied üblich ist
const CROWD = 2.5; // mehr gleich starke Töne schwächen einander
const QUIET = 0.2; // leiser als dieser Anteil des Üblichen zählt sie nicht,
const FULL = 0.7; // ab diesem ganz

const REACH = 1; // Halbtöne, um die eine Stimme von ihrer Taste weggleitet
const NARROW = 0.4; // Halbtöne, um die ein Oberton danebenliegen darf
const SEEN = 0.02; // darunter ist keine Tonhöhe zu erkennen
const OVERTONES = [1, 2, 3, 4, 5, 6].map((h) => 12 * Math.log2(h)); // Halbtöne über dem Grundton
const FIRM = 5; // so viel mehr als das Netz zählt die Lautstärke dafür, ob ein Ton sicher ist
const DOUBT = -3; // darunter ist er zu unsicher und fällt weg
const HOLE = 5; // Fenster: kürzere Lücken überbrückt der Ton davor
const WIDE = 62; // Fenster, rund 1 s: So lange Lücken sind Vorspiel und Zwischenspiel,
const PRESENT = 0.35; // dort genügt es, wenn ein Ton im Vergleich zum Üblichen so laut klingt,
const CLEARLY = 0.6; // zwischen zwei Tönen der Stimme muss er deutlicher sein
const TONAL = 0.2; // und so deutlich muss das Netz ihn hören, sonst ist es eine Trommel
const SILENT = 0.15; // leiser als dieser Anteil des Üblichen ist es still
const BESIDE = 5; // Sekunden neben einer Lücke, deren Noten zeigen, in welcher Lage sie zu füllen ist
const BRIDGE = 0.13; // Sekunden, die ein Ton länger klingt, wenn sonst eine kleine Lücke bliebe
const STEADY = 0.35; // Halbtöne: was weniger schwankt, ist ein gerader Ton
const BEND = 0.12; // Halbtöne zwischen zwei Punkten eines Tonverlaufs
const ACCENT = 0.4; // so stark folgt die Lautstärke der Aufnahme

const PLAIN = 0.02; // Abzug je Viertelton einer Tonleiter: gewöhnliche Leitern zuerst
const HOME = 0.1; // Halbtöne, um die Töne der Tonleiter näher gelten
const SHORTEST = 0.07; // Sekunden
const STROKE = 0.02; // Sekunden je Messpunkt bei der Suche nach Anschlägen
const OPENING = 0.13; // Sekunden am Tonanfang, in denen jeder Ton anschwillt
const GAP = 0.11; // Sekunden zwischen zwei Anschlägen derselben Taste
const STRIKE = 0.5; // so viel lauter (natürlicher Logarithmus) wird ein Ton beim Anschlag mindestens
const CLEAR = 1.5; // ab hier ist es immer ein Anschlag
const USUAL = 0.6; // dieser Anteil der Schwankungen gilt als üblich
const OUTLIER = 1.8; // ein Anschlag muss das Übliche um so viel übertreffen

const toMidi = (hz) => 69 + 12 * Math.log2(hz / 440);
const toHz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/**
 * Ergebnis: notes = [{ t, midi, dur, vel, bend }] in Sekunden, midi in Vierteltönen; leer, wenn nichts Melodisches zu hören ist.
 * bend = Tonverlauf [[Sekunden ab Beginn der Note, Halbtöne neben ihrer Taste], …]. tune = Halbtöne, um die die Aufnahme höher
 * klingt als notiert. inst = Instrument, das zur führenden Stimme passt.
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
  const frames = await listen(sound, (share) => onProgress(share * 0.95));
  const offset = tuning(frames);
  const evidence = weigh(frames, offset);
  // Erst grob folgen, dann in der gefundenen Lage: Das hält Ausflüge in Obertöne und Begleitung fern
  const way = follow(evidence, ranges(follow(evidence)));
  // Der Weg darf gleiten. Noten macht daraus ein letzter Durchgang neben ihm, in dem auch kleine Schritte kosten
  const path = follow(evidence.map((row, f) => beside(row, way[f])), [], Infinity);
  const lead = measure(strokes(sound, segments(path), offset), frames, offset, everywhere(frames.map(strongest))).filter(({ sure }) => sure > DOUBT);
  onProgress(1);
  if (!lead.length) return NOTHING; // nur Geräusch: Auch in den Lücken ist dann keine Melodie
  // Zwischen gesungenen Zeilen klingt nur die Begleitung: Sie mitzuspielen oder Töne bis dorthin zu halten klänge schief
  const sung = glides(lead.map(({ dur, line, midi }) => ({ dur, bend: bends(line, midi) })));
  const heard = sung ? lead : connect([...lead, ...between(lead, sound, frames, evidence, offset)]);
  const { notes, tune } = onKeys(heard, offset);
  const middle = notes.map(({ loud }) => loud).sort((a, b) => a - b)[notes.length >> 1];
  const found = notes.map(({ t, midi, dur, line, loud }) => ({
    t: round(t), midi, dur: round(dur), vel: round(Math.min(1, Math.max(0.5, 0.8 * (loud / middle) ** ACCENT))), bend: bends(line, midi + tune - offset),
  }));
  return { notes: found, tune: round(tune), inst: suited(notes.map((note, i) => ({ ...note, bend: found[i].bend })), FRAME) };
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

/** Lädt das Netz und lässt es alle Zeitfenster hören. */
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

/**
 * Aus den Werten je Fenster: voiced = wie sicher ein Ton klingt (0..1), tones = mögliche Töne { midi, share } nach dem Netz,
 * partials = lauteste Teiltöne { midi, level }, level = Wurzel der Amplitude.
 */
function candidates(values) {
  return Array.from({ length: values.length / VALUES }, (_, f) => {
    const row = values.subarray(f * VALUES, (f + 1) * VALUES);
    const pitches = row.subarray(0, PITCHES);
    const top = pitches.reduce((max, v) => Math.max(max, v), -Infinity);
    const all = pitches.reduce((sum, v) => sum + Math.exp(v - top), 0);
    const tones = [];
    for (let i = 1; i < PITCHES - 1; i++) {
      if (pitches[i] < pitches[i - 1] || pitches[i] <= pitches[i + 1]) continue;
      const [a, b, c] = [pitches[i - 1], pitches[i], pitches[i + 1]].map((v) => Math.exp(v - top) / all);
      if (b > FAINT) tones.push({ midi: LOWEST + (i + (c - a) / (a + b + c)) * STEP, share: a + b + c });
    }
    const partials = [];
    for (let i = VOICED + 1; i < VALUES && row[i + 1] > 0; i += 2) partials.push({ midi: toMidi(row[i] * BIN), level: row[i + 1] });
    return { voiced: 1 / (1 + Math.exp(-row[VOICED])), tones, partials };
  });
}

/** Um wie viele Halbtöne (−0,25 bis 0,25) die Aufnahme neben dem Viertelton-Raster liegt. */
function tuning(frames) {
  let x = 0;
  let y = 0;
  for (const { voiced, tones } of frames) {
    for (const { midi, share } of tones) {
      x += voiced * share * Math.cos(4 * Math.PI * midi);
      y += voiced * share * Math.sin(4 * Math.PI * midi);
    }
  }
  return Math.atan2(y, x) / (4 * Math.PI);
}

/** Je Fenster, wie wahrscheinlich jeder Viertelton und (als letzter Wert) die Pause ist, als Logarithmus. */
function weigh(frames, offset) {
  const sums = frames.map(({ partials }) => addOvertones(partials, offset));
  const tops = sums.map((row) => row.reduce((max, v) => Math.max(max, v), 0));
  const loud = typical(tops);
  const level = typical(frames.map(strongest));
  return frames.map(({ voiced, tones, partials }, f) => {
    const row = new Float32Array(STATES + 1);
    const loudest = volumes(partials, offset);
    for (const { midi, share } of tones) {
      const at = (midi - offset - LOW) * 2;
      for (let s = Math.max(0, Math.ceil(at - 4)); s <= Math.min(STATES - 1, at + 4); s++) {
        row[s] = Math.max(row[s], voiced * share * Math.exp(-(((s - at) / 2 / BLUR) ** 2) / 2));
      }
    }
    if (tops[f] > QUIET * loud) {
      const likely = sums[f].map((v) => Math.exp(((v - tops[f]) / loud) * SHARP));
      const rivals = likely.reduce((sum, v) => sum + v, 0);
      const weight = SECOND * Math.min(1, tops[f] / loud / FULL) * Math.min(1, CROWD / rivals);
      for (let s = 0; s < STATES; s++) row[s] += weight * likely[s];
    }
    for (let s = 0; s < STATES; s++) {
      row[s] = Math.log(row[s] + UNLIKELY) + (LEAD * (s / 2 + LOW - 60)) / 12 + VOLUME * Math.log(Math.min(1, loudest[s] / level) + HUSHED);
    }
    row[STATES] = Math.log(1 - voiced + 1e-6) + REST;
    return row;
  });
}

/** Was in einer Reihe von Lautstärken üblich ist: nicht der lauteste Schlag, aber auch nicht die Pausen. */
const typical = (levels) => levels.slice().sort((a, b) => a - b)[Math.floor(levels.length * 0.8)] || 1;
function everywhere(levels) {
  const usual = typical(levels);
  return levels.map(() => usual);
}
/** Dasselbe für jedes Fenster aus seiner Umgebung: Ein leises Vorspiel wird an sich selbst gemessen und nicht am Refrain. */
function nearby(levels) {
  const least = typical(levels) * FAINTEST;
  const blocks = Array.from({ length: Math.ceil(levels.length / BLOCK) }, (_, i) => (
    Math.max(least, typical(levels.slice(Math.max(0, i - NEARBY) * BLOCK, (i + NEARBY + 1) * BLOCK)))));
  return levels.map((_, f) => blocks[Math.floor(f / BLOCK)]);
}
const strongest = ({ partials }) => partials.reduce((max, { level }) => Math.max(max, level), 0);

/** Je Viertelton die Stärke seines lautesten Teiltons. */
function volumes(partials, offset) {
  const row = new Float32Array(STATES);
  for (const { midi, level } of partials) {
    for (const above of OVERTONES) {
      const at = (midi - above - offset - LOW) * 2;
      for (let s = Math.max(0, Math.ceil(at - 2 * NARROW)); s <= Math.min(STATES - 1, at + 2 * NARROW); s++) row[s] = Math.max(row[s], level);
    }
  }
  return row;
}

/** Oberton-Summe: Jeder Teilton spricht für alle Töne, deren Oberton er sein könnte. Ergebnis je Viertelton. */
function addOvertones(partials, offset) {
  const row = new Float32Array(STATES);
  for (const { midi, level } of partials) {
    for (let h = 1, weight = level; h <= HARMONICS; h++, weight *= FADE) {
      const at = (midi - 12 * Math.log2(h) - offset - LOW) * 2;
      const s = Math.round(at);
      if (s < 0) break;
      const away = Math.abs(s - at) / 2 / SPREAD;
      if (s < STATES && away < 1) row[s] += weight * Math.cos((away * Math.PI) / 2) ** 2;
    }
  }
  return row;
}

/** Mittlere Lage des Verlaufs je Abschnitt von BLOCK Fenstern. Sie geht mit, wenn Stimmen und Instrumente sich abwechseln. */
function ranges(path) {
  return Array.from({ length: Math.ceil(path.length / BLOCK) }, (_, i) => {
    const heard = path.slice(Math.max(0, i - AROUND) * BLOCK, (i + AROUND + 1) * BLOCK).filter((state) => state >= 0).sort();
    return heard[heard.length >> 1];
  });
}

/** Belege eines Fensters, beschränkt auf Töne neben state; bei -1 bleibt nur die Pause. */
function beside(row, state) {
  return row.map((value, s) => ((state < 0 ? s === STATES : s < STATES && Math.abs(s - state) <= WITHIN) ? value : NEVER));
}
const NEVER = -1000;

/**
 * Wahrscheinlichster Verlauf: je Fenster ein Viertelton (0..STATES-1) oder -1 für Pause. centers = mittlere Lage je Abschnitt,
 * slide = Kosten je Viertelton beim Gleiten; weiter als bis zu den Kosten eines Tonwechsels gleitet nichts.
 */
function follow(evidence, centers = [], slide = SLIDE) {
  const from = evidence.map(() => new Uint8Array(STATES + 1));
  let score = new Float32Array(STATES + 1).fill(-SWITCH, 0, STATES); // vor dem ersten Ton ist Pause
  let next = new Float32Array(STATES + 1);
  const near = new Uint8Array(STATES); // günstigster Ton, von dem man zu jedem springt,
  const jump = new Float32Array(STATES); // und sein Wert ohne die festen Kosten
  evidence.forEach((row, f) => {
    const center = centers[Math.floor(f / BLOCK)];
    let best = 0;
    for (let s = 1; s < STATES; s++) if (score[s] > score[best]) best = s;
    for (let s = 0; s < STATES; s++) {
      const higher = s > 0 && jump[s - 1] - STRETCH > score[s];
      jump[s] = higher ? jump[s - 1] - STRETCH : score[s];
      near[s] = higher ? near[s - 1] : s;
    }
    for (let s = STATES - 2; s >= 0; s--) {
      if (jump[s + 1] - STRETCH <= jump[s]) continue;
      jump[s] = jump[s + 1] - STRETCH;
      near[s] = near[s + 1];
    }
    const silent = score[STATES];
    for (let s = 0; s < STATES; s++) {
      let [value, at] = [score[s], s];
      const take = (v, t) => { if (v > value) [value, at] = [v, t]; };
      for (let d = 1; d * slide < SWITCH; d++) {
        if (s >= d) take(score[s - d] - d * slide, s - d);
        if (s + d < STATES) take(score[s + d] - d * slide, s + d);
      }
      take(jump[s] - SWITCH, near[s]);
      take(silent - SWITCH, STATES);
      from[f][s] = at;
      const away = center === undefined ? 0 : Math.max(0, Math.abs(s - center) / 2 - NEAR);
      next[s] = value + row[s] - (FAR * away) / 12;
    }
    from[f][STATES] = silent >= score[best] - SWITCH ? STATES : best;
    next[STATES] = Math.max(silent, score[best] - SWITCH) + row[STATES];
    [score, next] = [next, score];
  });
  const path = new Int16Array(evidence.length);
  let state = score.indexOf(score.reduce((max, v) => Math.max(max, v), -Infinity));
  for (let f = path.length - 1; f >= 0; f--) {
    path[f] = state === STATES ? -1 : state;
    state = from[f][state];
  }
  return path;
}

/** Lücken zwischen den Noten als [[erstes Fenster, Fenster danach], …], ohne die kurzen Atempausen. */
function holes(notes, frames) {
  const found = [];
  let end = 0;
  for (const { t, dur } of [...notes, { t: frames * FRAME, dur: 0 }]) {
    const start = Math.round(t / FRAME);
    if (start - end >= HOLE) found.push([end, start]);
    end = Math.round((t + dur) / FRAME);
  }
  return found;
}

/**
 * Sucht noch einmal, nur in den Lücken: Dort gibt es keine Pause, solange etwas klingt. So bekommen auch Vorspiel und Begleitung
 * zwischen den Zeilen ihre Töne. Ergebnis wie bei follow, außerhalb der Lücken -1.
 */
function fill(gaps, notes, frames, evidence, level) {
  const path = new Int16Array(frames.length).fill(-1);
  for (const [from, to] of gaps) {
    const rows = evidence.slice(from, to).map((row, i) => {
      const quiet = strongest(frames[from + i]) < SILENT * level[from + i];
      return row.map((value, s) => (s < STATES ? value : quiet ? 0 : NEVER));
    });
    const near = notes.filter(({ t, dur }) => t < to * FRAME + BESIDE && t + dur > from * FRAME - BESIDE).map(({ midi }) => (midi - LOW) * 2);
    path.set(follow(rows, near.length ? rows.map(() => middleOf(near)) : []), from);
  }
  return path;
}

/** Noten für die Lücken zwischen den Noten in lead, gemessen an dem, was dort üblich ist. */
function between(lead, sound, frames, evidence, offset) {
  const gaps = holes(lead, frames.length);
  const wide = ({ t, dur }) => gaps.some(([from, to]) => to - from >= WIDE && t + dur / 2 > from * FRAME && t + dur / 2 < to * FRAME);
  const level = nearby(frames.map(strongest));
  return measure(strokes(sound, segments(fill(gaps, lead, frames, evidence, level)), offset), frames, offset, level)
    .filter((note) => note.clear > TONAL && note.loud > (wide(note) ? PRESENT : CLEARLY));
}

/** Ordnet Noten nach der Zeit und lässt jede bis zur nächsten klingen, wo nur ein Augenblick fehlt: Sonst klingt es abgehackt. */
function connect(notes) {
  const line = notes.sort((a, b) => a.t - b.t);
  return line.map((note, i) => {
    const wait = i + 1 < line.length ? line[i + 1].t - note.t - note.dur : Infinity;
    return wait > 0 && wait < BRIDGE ? { ...note, dur: note.dur + wait } : note;
  });
}

/** Zusammenhängende gleiche Töne. */
function segments(path) {
  const found = [];
  for (let f = 0, start = 0; f <= path.length; f++) {
    if (f < path.length && path[f] === path[start]) continue;
    const last = path[f] >= 0 ? f - EARLY : f - 0.5; // vor einer Pause kommt kein neuer Ton, der früher begänne
    if (path[start] >= 0) found.push({ t: Math.max(0, start - EARLY) * FRAME, end: last * FRAME, midi: LOW + path[start] / 2 });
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
      if (at - start < (start === t ? OPENING : GAP)) return;
      notes.push({ t: start, midi, dur: at - start });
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

/**
 * Misst je Note, was in der Aufnahme wirklich klingt: midi = mittlere Tonhöhe, nicht mehr auf Vierteltöne gerundet,
 * line = Tonhöhe je Fenster (NaN, wo keine zu erkennen ist), loud = Lautstärke ihres stärksten Teiltons, gemessen am Üblichen,
 * sure = wie sicher das ein Ton der Melodie ist und nicht ein Rest der Begleitung, colour = Stärke jedes Obertons,
 * levels = Lautstärke je Fenster.
 */
function measure(notes, frames, offset, level) {
  return notes.map(({ t, midi, dur }) => {
    const from = Math.round(t / FRAME);
    const span = frames.slice(from, Math.max(from + 1, Math.round((t + dur) / FRAME)));
    let sum = 0; // Abweichung von midi,
    let clear = 0; // gewichtet damit, wie deutlich das Netz den Ton hört
    let loud = 0;
    const colour = OVERTONES.map(() => 0);
    const levels = [];
    const line = span.map(({ voiced, tones, partials }, i) => {
      let share = 0;
      let away = 0;
      for (const tone of tones) {
        const off = tone.midi - offset - midi;
        if (Math.abs(off) > REACH) continue;
        share += tone.share;
        away += tone.share * off;
      }
      clear += voiced * share;
      sum += voiced * away;
      const parts = OVERTONES.map((at) => partials.reduce((max, partial) => (Math.abs(partial.midi - offset - midi - at) < NARROW ? Math.max(max, partial.level) : max), 0) / level[from + i]);
      parts.forEach((part, h) => { colour[h] += part; });
      levels.push(parts.reduce((total, part) => total + part, 0));
      loud += Math.max(...parts);
      return share > SEEN ? midi + away / share : NaN;
    });
    const sure = Math.log(clear / span.length + 0.01) + FIRM * Math.log(loud / span.length + 0.01);
    return { t, dur, midi: clear > 0.3 ? midi + sum / clear : midi, line, clear: clear / span.length, loud: loud / span.length, sure, colour, levels };
  });
}

/**
 * Tonverlauf einer Note als [[Sekunden ab ihrem Beginn, Halbtöne neben der Taste key], …]. Eine Stimme gleitet von Ton zu Ton;
 * auf starren Tasten gespielt reibt sich die Melodie mit ihr.
 */
function bends(line, key) {
  const known = line.filter((midi) => !Number.isNaN(midi));
  if (!known.length) return [[0, 0]];
  let last = known[0];
  const whole = line.map((midi) => (last = Number.isNaN(midi) ? last : midi));
  const smooth = whole.map((_, i) => middleOf(whole.slice(Math.max(0, i - 2), i + 3)));
  const sorted = smooth.slice().sort((a, b) => a - b);
  const tenth = Math.floor(sorted.length / 10);
  if (sorted[sorted.length - 1 - tenth] - sorted[tenth] < STEADY) return [[0, hundredths(middleOf(known) - key)]];
  const points = [];
  smooth.forEach((midi, i) => {
    const [at, off] = points[points.length - 1] ?? [-Infinity, Infinity];
    // ein Fenster früher, denn der Klang braucht einen Augenblick bis zur neuen Höhe
    if (Math.abs(midi - key - off) > BEND && i * FRAME - at > FRAME * 1.5) points.push([round(Math.max(0, i - 1) * FRAME), hundredths(midi - key)]);
  });
  return points;
}
const middleOf = (values) => values.slice().sort((a, b) => a - b)[values.length >> 1];
const hundredths = (n) => Math.round(n * 100) / 100;

/**
 * Sucht die Tonleiter, in die alles am besten passt, auch um einen Viertelton verschoben, denn viele Aufnahmen sind anders
 * gestimmt. Danach liegt jede Note auf einer normalen Taste oder auf einem Viertelton dieser Tonleiter.
 */
function onKeys(notes, offset) {
  let best = { sum: -1 };
  for (const shift of [0, offset > 0 ? 0.5 : -0.5]) {
    const weight = new Float32Array(24); // Vierteltöne ab C
    for (const { midi, dur } of notes) {
      const at = (midi + shift) * 2;
      const below = Math.floor(at);
      weight[below % 24] += dur * (1 - (at - below));
      weight[(below + 1) % 24] += dur * (at - below);
    }
    for (const { steps } of MAQAMAT) {
      for (let tonic = 0; tonic < 24; tonic++) {
        const scale = steps.map((s) => (tonic + s) % 24);
        const quarters = scale.filter((s) => s % 2).length;
        const sum = scale.reduce((total, s) => total + weight[s], 0) * (1 - PLAIN * quarters);
        if (sum > best.sum) best = { sum, shift, scale: new Set(scale) };
      }
    }
  }
  const { shift, scale } = best;
  const keyed = notes.map((note) => {
    const at = note.midi + shift;
    const around = [-1, 0, 1, 2].map((i) => (Math.floor(at * 2) + i) / 2).filter((midi) => midi % 1 === 0 || scale.has((midi * 2) % 24));
    const cost = (midi) => Math.abs(midi - at) - (scale.has((midi * 2) % 24) ? HOME : 0);
    return { ...note, midi: around.reduce((a, b) => (cost(b) < cost(a) ? b : a)) };
  });
  return { notes: keyed, tune: offset - shift };
}
