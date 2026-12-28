// Verlangsamen in gleicher Tonhöhe (WSOLA): kurze Stücke der Aufnahme werden so überlappt, dass ihre Wellen aneinander passen.
const FRAME = 0.05; // Sekunden je Stück: kürzer klingt rau, länger verdoppelt Trommelschläge
const REACH = 0.012; // so weit darf ein Stück verschoben werden, bis die Wellen passen
const COARSE = 8; // Schrittweite der groben Suche in Proben
const BREATH = 400; // Stücke zwischen zwei Pausen für die Oberfläche

/** Alle Tonspuren zu einer gemischt */
export function together(tracks) {
  if (tracks.length === 1) return tracks[0];
  const sum = tracks[0].slice();
  for (const track of tracks.slice(1)) for (let i = 0; i < sum.length; i++) sum[i] += track[i];
  return sum;
}

/**
 * tracks = gleich lange Tonspuren einer Aufnahme; sie bleiben aufeinander. Ergebnis: dieselben Spuren in neuer Länge, speed 0,5 = halb
 * so schnell. onProgress meldet den Anteil und darf abbrechen, indem es wirft.
 */
export async function stretch(tracks, rate, speed, onProgress = () => {}) {
  const samples = together(tracks);
  const hop = Math.round((FRAME * rate) / 2);
  const size = 2 * hop;
  const reach = Math.round(REACH * rate);
  const fade = Float32Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * (i + 0.5)) / hop));
  const length = Math.floor(samples.length / speed);
  const outs = tracks.map(() => new Float32Array(length));
  const last = samples.length - size;

  // Wie gut passt das Stück ab a an die Stelle, an der das vorige Stück weitergegangen wäre?
  const match = (a, b, step) => {
    let sum = 0;
    let power = 1e-9;
    for (let i = 0; i < hop; i += step) {
      sum += samples[a + i] * samples[b + i];
      power += samples[a + i] ** 2;
    }
    return sum / Math.sqrt(power);
  };

  let previous = 0;
  for (let n = 0, at = 0; at < length; n++, at += hop) {
    if (n % BREATH === 0) {
      onProgress(at / length);
      await new Promise((resolve) => { setTimeout(resolve); });
    }
    const wanted = Math.round(at * speed);
    if (wanted > last) break;
    let from = wanted;
    const natural = previous + hop;
    if (n && natural <= last) {
      const low = Math.max(0, wanted - reach);
      const high = Math.min(last, wanted + reach);
      let best = -Infinity;
      const seek = (a, b, step) => {
        for (let i = a; i <= b; i += step) {
          const fit = match(i, natural, step);
          if (fit > best) { best = fit; from = i; }
        }
      };
      seek(low, high, COARSE);
      const rough = from;
      best = -Infinity;
      seek(Math.max(low, rough - COARSE), Math.min(high, rough + COARSE), 2);
    }
    const end = Math.min(size, length - at);
    tracks.forEach((track, c) => {
      for (let i = 0; i < end; i++) outs[c][at + i] += track[from + i] * (n || i >= hop ? fade[i] : 1); // das erste Stück beginnt ohne Einblendung
    });
    previous = from;
  }
  onProgress(1);
  return outs;
}
