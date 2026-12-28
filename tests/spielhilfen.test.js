// Triller, Tonbeugen und Begleitung. Start im Projektordner: node --test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { MAQAMAT, chord, nextTone, scaleNote } from '../tarab/js/theory.js';
import { Beat } from '../tarab/js/beat.js';
import { Studio } from '../tarab/js/studio.js';
import { HeldNotes, flutter, trillStep } from '../tarab/js/held.js';
import { bendOf } from '../tarab/js/ui/keys.js';

const maqam = (id) => MAQAMAT.find((m) => m.id === id);
const near = (a, b, text) => assert.ok(Math.abs(a - b) < 1e-3, `${text ?? ''} ${a} statt ${b}`);

let engine, beat, studio, held, glides;
beforeEach(() => {
  glides = [];
  engine = {
    ctx: { currentTime: 10 },
    noteOn: () => ({ glide: (midi, at = engine.ctx.currentTime, ease) => glides.push({ midi, at, ease }), stop() {} }),
    play() {}, hit() {}, stopAll() {},
    describe: (e) => ({ name: e.inst, seconds: e.dur ?? 0.4 }),
  };
  globalThis.localStorage = { getItem: () => null, setItem(_, value) { this.stored = value; } };
  beat = new Beat(engine);
  studio = new Studio(engine, beat);
  held = new HeldNotes(engine.ctx, studio, (midi) => nextTone(beat.maqam, midi));
});

function advance(t, seconds) {
  for (let ms = 0; ms < seconds * 1000; ms += 10) {
    engine.ctx.currentTime += 0.01;
    t.mock.timers.tick(10);
  }
}
const setup = (t) => t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });

test('nextTone: nächste Stufe jeder Leiter, auch von fremden Tasten aus', () => {
  for (const m of MAQAMAT) for (let degree = -7; degree < 14; degree++) assert.equal(nextTone(m, scaleNote(m, degree)), scaleNote(m, degree + 1), m.id);
  assert.equal(nextTone(maqam('hijaz'), 64), 66); // E gehört nicht zu Hijaz auf D
});

test('chord: Töne der Leiter ohne Vierteltonreibung', () => {
  for (const m of MAQAMAT) {
    const tones = chord(m);
    assert.ok(tones.includes(m.tonic), m.id);
    for (const midi of tones) {
      assert.ok(m.steps.includes((((midi - m.tonic) * 2) % 24 + 24) % 24), `${m.id}: ${midi}`);
      assert.ok(Number.isInteger(midi - m.tonic), `${m.id}: ${midi}`);
    }
  }
  assert.deepEqual(chord(maqam('hijaz')), [57, 62, 66]); // D-Dur
  assert.deepEqual(chord(maqam('rast')), [55, 60, 67]); // E halb-tief fehlt
});

test('bendOf: ruhiger Finger beugt nicht, ein langer Zug höchstens einen Ganzton', () => {
  assert.ok(bendOf(10) === 0 && bendOf(-12) === 0);
  assert.equal(bendOf(44), 1);
  assert.equal(bendOf(-44), -1);
  assert.equal(bendOf(500), 2);
});

test('trillStep: bei jedem Tempo schnell, aber noch einzelne Töne', () => {
  for (let bpm = 60; bpm <= 200; bpm++) assert.ok(trillStep(bpm) > 0.049 && trillStep(bpm) < 0.095, `${bpm}: ${trillStep(bpm)}`);
});

test('Triller: wechselt mit dem nächsten Leiterton im Raster, auf dem Schlag klingt die Taste', (t) => {
  setup(t);
  beat.maqam = maqam('hijaz');
  beat.start();
  advance(t, 0.4);
  held.trill = true;
  held.press('org', 63, 0.8);
  advance(t, 1);
  const step = trillStep(beat.bpm);
  const grid = beat.nextGrid();
  assert.ok(glides.length > 12);
  for (const { midi, at, ease } of glides) {
    const count = (grid - at) / step;
    near(count, Math.round(count), 'Raster');
    assert.equal(midi, Math.round(count) % 2 ? 66 : 63);
    assert.ok(ease > 0);
  }
});

test('Wirbel: Schläge im Raster des Beats, der betonte auf dem Schlag, nach dem Anhalten Ruhe', (t) => {
  setup(t);
  beat.start();
  advance(t, 0.4);
  const strikes = [];
  const stop = flutter(engine.ctx, studio, (when, odd) => strikes.push({ when, odd }));
  advance(t, 1);
  const step = trillStep(beat.bpm);
  const grid = beat.nextGrid();
  assert.ok(strikes.length > 12);
  for (const { when, odd } of strikes) {
    const count = (grid - when) / step;
    near(count, Math.round(count), 'Raster');
    assert.equal(odd, Math.round(count) % 2 !== 0);
  }
  const planned = stop();
  near(planned - strikes.at(-1).when, step);
  const count = strikes.length;
  advance(t, 0.5);
  assert.equal(strikes.length, count);
});

test('grid(after): erster Schlag ab einem Zeitpunkt, auch genau darauf; ohne Beat der Zeitpunkt selbst', (t) => {
  setup(t);
  near(studio.grid(12.3).when, 12.3);
  beat.start();
  advance(t, 0.3);
  const next = beat.nextGrid();
  const span = 60 / beat.bpm;
  near(studio.grid(next + 3 * span - 0.02).when, next + 3 * span);
  near(studio.grid(next + 3 * span + 0.02).when, next + 4 * span);
});

test('Aufnahme: vorausgeplante Schläge stehen auf ihrer Zeit', (t) => {
  setup(t);
  studio.add('Stimme', [{ type: 'hit', id: 'dum', t: 0, vel: 1 }]);
  studio.record();
  advance(t, 0.5);
  const when = engine.ctx.currentTime + 0.05;
  studio.capture.hit('tek', 0.85, when);
  advance(t, 0.5);
  const { origin } = studio;
  studio.stop();
  near(studio.tracks[1].events[0].t, when - origin);
});

test('Triller: endet auf der Taste, und Gleiten kurz danach behält das letzte Wort', (t) => {
  setup(t);
  held.trill = true;
  const note = held.press('org', 62, 0.8);
  advance(t, 0.3);
  held.trill = false;
  assert.equal(glides.at(-1).midi, 62);
  note.glide(65);
  note.bend(1);
  assert.equal(glides.at(-1).midi, 66);
  assert.ok(glides.every(({ at }, i) => i === 0 || at >= glides[i - 1].at));
  const count = glides.length;
  advance(t, 0.5);
  assert.equal(glides.length, count);
});

test('Triller: nach dem Loslassen läuft nichts weiter, der nächste Ton beginnt von vorn', (t) => {
  setup(t);
  held.trill = true;
  const [a, b] = [held.press('org', 62, 0.8), held.press('org', 65, 0.8)];
  advance(t, 0.2);
  a.stop();
  advance(t, 0.2);
  b.stop();
  const count = glides.length;
  advance(t, 0.5);
  assert.equal(glides.length, count);
  const pressed = engine.ctx.currentTime;
  held.press('org', 62, 0.8);
  advance(t, 0.1);
  near(glides[count].at, pressed + trillStep(beat.bpm), 'erster Wechsel');
});

test('Aufnahme: Triller und Beugen stehen zeitlich geordnet im Ereignis und werden wieder geladen', (t) => {
  setup(t);
  engine.ctx.outputLatency = 0.2; // Bluetooth: Gespieltes wird vorgezogen, Eingeplantes nicht
  studio.record();
  advance(t, 0.5);
  held.trill = true;
  const note = held.press('org', 62, 0.8);
  advance(t, 0.5);
  held.trill = false;
  advance(t, 0.15);
  note.bend(0.5);
  advance(t, 0.2);
  note.stop();
  studio.stop();
  const [event] = studio.tracks[0].events;
  assert.equal(event.glides.at(-1)[1], 62.5);
  assert.ok(event.glides.length > 6 && event.glides.every(([dt], i, all) => i === 0 || dt >= all[i - 1][0]));

  const { stored } = localStorage;
  const reload = (text) => { localStorage.getItem = () => text; return new Studio(engine, beat).tracks; };
  assert.deepEqual(reload(stored), studio.tracks);
  assert.deepEqual(reload(stored.replaceAll('0.007', '-1')), []);
});

test('Begleitung: hält alle zwei Schläge den Akkord der Leiter und kommt mit in die Beat-Spur', (t) => {
  setup(t);
  beat.setRhythm('samai'); // fünf Viertel: der letzte Akkord ist kürzer
  beat.backing = true;
  beat.start();
  studio.record();
  advance(t, 60 / beat.bpm * 5.5);
  studio.stop();
  const strings = studio.tracks[0].events.filter((e) => e.inst === 'strings');
  assert.deepEqual(strings.slice(0, 3).map((e) => e.midi), chord(beat.maqam));
  const starts = [...new Set(strings.map((e) => e.t))];
  [0, 2, 4, 5].forEach((at, i) => near(starts[i], at * 60 / beat.bpm, 'Einsatz'));
  near(strings[6].dur, 60 / beat.bpm, 'letzter Akkord');
});
