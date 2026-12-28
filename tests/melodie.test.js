// Start im Projektordner: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { findMelody } from '../tarab/js/melody.js';

globalThis.fetch = async (url) => new Response(await readFile(url)); // Node lädt keine Dateien über fetch

const RATE = 22050;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Spielt Noten mit Obertönen; drums mischt Rauschschläge und einen Bass darunter. */
function render(notes, seconds, { drums = false, detune = 0 } = {}) {
  const out = new Float32Array(Math.round(seconds * RATE));
  for (const { t, midi, dur } of notes) {
    const start = Math.round(t * RATE);
    const length = Math.round(dur * RATE);
    for (let i = 0; i < length; i++) {
      const s = i / RATE;
      const shape = Math.min(1, s / 0.01, (dur - s) / 0.02) * Math.exp(-s * 1.5);
      for (let h = 1; h <= 6; h++) out[start + i] += 0.2 * shape * 0.7 ** h * Math.sin(2 * Math.PI * hz(midi + detune) * h * s);
    }
  }
  if (!drums) return out;
  let seed = 1;
  const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  for (let i = 0; i < out.length; i++) {
    const s = i / RATE;
    out[i] += 0.12 * noise() * Math.exp(-(s % 0.25) * 40) + 0.12 * Math.sin(2 * Math.PI * hz(38) * s);
  }
  return out;
}

// eigene Tonfolge in Bayati, E halb-tief; ein Ton wird wiederholt
const TUNE = [62, 63.5, 65, 67, 67, 65, 63.5, 62].map((midi, i) => ({ t: 0.2 + i * 0.35, midi, dur: 0.33 }));

for (const [name, options] of [['allein', {}], ['mit Trommeln und Bass', { drums: true }], ['auf verstimmter Aufnahme', { detune: 0.2 }], ['fast einen Viertelton zu tief', { detune: -0.45 }]]) {
  test(`findMelody: erkennt Vierteltöne und Anschläge ${name}`, async () => {
    const shares = [];
    const { notes: found, tune } = await findMelody(render(TUNE, 3.4, options), RATE, (share) => shares.push(share));
    assert.deepEqual(found.map((n) => n.midi), TUNE.map((n) => n.midi));
    found.forEach((n, i) => assert.ok(Math.abs(n.t - TUNE[i].t) < 0.09, `Note ${i} bei ${n.t}`));
    assert.ok(Math.abs(tune - (options.detune ?? 0)) < 0.05, `Stimmung ${tune}`);
    assert.equal(shares.at(-1), 1);
  });
}

test('findMelody: Stille und zu kurze Aufnahmen ergeben nichts', async () => {
  assert.deepEqual(await findMelody(new Float32Array(RATE), RATE), { notes: [], tune: 0 });
  assert.deepEqual(await findMelody(new Float32Array(100), RATE), { notes: [], tune: 0 });
  assert.deepEqual(await findMelody(new Float32Array(0), RATE), { notes: [], tune: 0 });
});

test('findMelody: folgt der Melodie, wenn auf eine tiefe Stimme eine Geige antwortet', async () => {
  const [low, high] = [[50, 52, 53, 52], [76, 78, 79, 78]].map((four) => Array.from({ length: 40 }, (_, i) => four[i % 4]));
  const { notes } = await findMelody(render([...low, ...high].map((midi, i) => ({ t: 0.2 + i * 0.35, midi, dur: 0.33 })), 28.5), RATE);
  assert.equal(notes.length, 80);
  assert.deepEqual(notes.slice(0, 38).map((n) => n.midi), low.slice(0, 38)); // direkt am Wechsel darf ein Ton danebenliegen
  assert.deepEqual(notes.slice(-38).map((n) => n.midi), high.slice(-38));
});

test('findMelody: Rauschen und bloße Trommelschläge ergeben nichts', async () => {
  let seed = 7;
  const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  const steady = Float32Array.from({ length: 6 * RATE }, () => 0.3 * noise());
  const beats = Float32Array.from({ length: 6 * RATE }, (_, i) => 0.5 * noise() * Math.exp(-((i / RATE) % 0.25) * 40));
  for (const sound of [steady, beats]) assert.deepEqual(await findMelody(sound, RATE), { notes: [], tune: 0 });
});
