// Start im Projektordner: node --test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { MAQAMAT, PHRASES, RHYTHMS, TRACKS, parseTrack, pianoNote, scaleNote } from '../tarab/js/theory.js';
import { Beat } from '../tarab/js/beat.js';
import { Studio, encodeWav } from '../tarab/js/studio.js';
import { loadSounds } from '../tarab/js/engine.js';
import { CLIPS, INSTRUMENTS } from '../tarab/js/samples.js';

const maqam = (id) => MAQAMAT.find((m) => m.id === id);
const rhythm = (id) => RHYTHMS.find((r) => r.id === id);

class FakeEngine {
  ctx = { currentTime: 10 };
  calls = [];
  noteOn(inst, midi, when, vel) {
    this.calls.push(['noteOn', inst, midi, when, vel]);
    return { glide() {}, stop() {} };
  }
  hit(id, when, vel) { this.calls.push(['hit', id, when, vel]); }
  clip(id) { this.calls.push(['clip', id]); return { stop() {} }; }
  phrase(id, _maqam, when) {
    this.calls.push(['phrase', id, when]);
    const events = [0, 0.5, 1].map((t) => ({ t, type: 'note', inst: 'oud', midi: 50, dur: 0.4, vel: 0.8, glides: [] }));
    return { events, duration: 1.4, stop() {} };
  }
  play(event, when, level) { this.calls.push(['play', event, when, level]); }
  describe(e) { return { name: e.inst === 'oud' ? 'Oud' : 'Trommeln', seconds: e.dur ?? 0.4 }; }
  stopAll() { this.calls.push(['stopAll']); }
}

function fakeStorage(initial) {
  const data = new Map(initial ? [['tarab.song.v1', initial]] : []);
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
}

let engine, beat, studio;
const setup = (stored) => {
  globalThis.localStorage = fakeStorage(stored);
  engine = new FakeEngine();
  beat = new Beat(engine);
  studio = new Studio(engine, beat);
};
beforeEach((t) => {
  t.mock?.timers?.reset();
  setup();
});

test('Maqamat: sieben aufsteigende Stufen innerhalb einer Oktave', () => {
  assert.equal(MAQAMAT.length, 10);
  for (const m of MAQAMAT) {
    assert.equal(m.steps.length, 7, m.id);
    assert.equal(m.steps[0], 0, m.id);
    assert.ok(m.steps.every((s, i) => i === 0 || (s > m.steps[i - 1] && s < 24)), m.id);
  }
});

test('scaleNote: Vierteltöne, Oktaven und negative Stufen', () => {
  assert.equal(scaleNote(maqam('rast'), 2), 63.5); // E halb-tief
  assert.equal(scaleNote(maqam('rast'), 7), 72);
  assert.equal(scaleNote(maqam('rast'), -1), 58.5); // B halb-tief darunter
  assert.equal(scaleNote(maqam('huzam'), 0), 63.5);
});

test('pianoNote: Halbtief-Töne liegen auf E und H, jede Leiter belegt genau sieben Tasten', () => {
  assert.deepEqual(pianoNote(maqam('rast'), 64), { midi: 63.5, inScale: true, quarter: true });
  assert.deepEqual(pianoNote(maqam('rast'), 71), { midi: 70.5, inScale: true, quarter: true });
  assert.deepEqual(pianoNote(maqam('rast'), 61), { midi: 61, inScale: false, quarter: false });
  for (const m of MAQAMAT) {
    const keys = Array.from({ length: 12 }, (_, i) => pianoNote(m, 60 + i)).filter((k) => k.inScale);
    assert.equal(keys.length, 7, m.id);
  }
});

test('Rhythmen: Länge passt, nur bekannte Spuren, Grundgerüst stimmt', () => {
  assert.equal(RHYTHMS.length, 9);
  for (const r of RHYTHMS) {
    for (const [track, pattern] of Object.entries(r.tracks)) {
      assert.ok(TRACKS.includes(track), `${r.id}: ${track}`);
      assert.match(pattern, new RegExp(`^[xo.]{${r.steps}}$`), `${r.id}: ${track}`);
    }
  }
  const skeleton = (id) => {
    const { dum, tek } = rhythm(id).tracks;
    return Array.from(dum, (d, i) => (d === 'x' ? 'D' : tek[i] === 'x' ? 'T' : '-')).join('');
  };
  assert.equal(skeleton('maqsum'), 'D-T---T-D---T---');
  assert.equal(skeleton('baladi'), 'D-D---T-D---T---');
  assert.equal(skeleton('saidi'), 'D-T---D-D---T---');
  assert.equal(skeleton('malfuf'), 'D--T--T-D--T--T-');
  assert.equal(skeleton('ayyub'), 'D---D-T-D---D-T-');
  assert.equal(skeleton('masmudi'), 'D-D---T-D---T-T-');
  assert.equal(skeleton('wahda'), 'D-----T-----T---');
  assert.equal(skeleton('samai'), 'D--T-DDT--');
  assert.deepEqual(parseTrack('x.o'), [1, 0, 0.5]);
});

test('Läufe: gültige Werte, kein Ton vor dem Start', () => {
  for (const p of PHRASES) {
    for (const [at, degree, length, vel] of p.notes) {
      assert.ok(at >= 0 && length > 0 && vel > 0 && vel <= 1 && Number.isInteger(degree), p.id);
    }
  }
});

test('Beat: Stufen durchschalten, leeren, Tempo begrenzen', () => {
  const levels = Array.from({ length: 3 }, () => {
    beat.toggle('clap', 3);
    return beat.tracks.clap[3];
  });
  assert.deepEqual(levels, [1, 0.5, 0]);
  beat.setBpm(999);
  assert.equal(beat.bpm, 200);
  beat.clear();
  assert.ok(Object.values(beat.tracks).flat().every((v) => v === 0));
  assert.throws(() => beat.setRhythm('gibtsnicht'));
});

test('Beat: Muster einer Sitzung verändert die Vorlage nicht', () => {
  beat.toggle('dum', 0);
  beat.setRhythm('maqsum');
  assert.equal(beat.tracks.dum[0], 1);
});

test('Beat: plant voraus, bleibt im Takt und holt nach einer Pause nichts nach', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  beat.setBpm(120); // Schritt = 0,125 s
  beat.start();
  const advance = (seconds) => {
    for (let ms = 0; ms < seconds * 1000; ms += 25) {
      engine.ctx.currentTime += 0.025;
      t.mock.timers.tick(25);
    }
  };
  advance(4);
  const dums = engine.calls.filter(([type, id]) => type === 'hit' && id === 'dum').map((c) => c[2]);
  assert.ok(dums.length >= 4);
  dums.slice(1).forEach((time, i) => assert.ok(Math.abs(time - dums[i] - 1) < 0.006, `Abstand ${time - dums[i]}`));
  const grid = beat.nextGrid();
  assert.ok(grid >= engine.ctx.currentTime && grid - engine.ctx.currentTime <= 0.5);
  assert.ok(Math.abs(((grid - 10.06) / 0.5) % 1) < 1e-6 || Math.abs((((grid - 10.06) / 0.5) % 1) - 1) < 1e-6);

  const before = engine.calls.length;
  engine.ctx.currentTime += 60; // Handy war gesperrt
  t.mock.timers.tick(25);
  assert.ok(engine.calls.length - before < 15);
  beat.stop();
  assert.equal(beat.nextGrid(), engine.ctx.currentTime);
});

function recordNotes(t, { withBeat = false } = {}) {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  if (withBeat) beat.start();
  studio.record();
  engine.ctx.currentTime += 1.12;
  t.mock.timers.tick(100);
  const note = studio.capture.noteOn('oud', 50, 0.7);
  engine.ctx.currentTime += 0.5;
  note.glide(52);
  engine.ctx.currentTime += 0.5;
  note.stop();
  studio.capture.hit('dum', 0.9);
  studio.stop();
}

test('Studio: nimmt Töne mit Dauer und Gleiten auf, ohne Stille am Anfang', (t) => {
  recordNotes(t);
  assert.equal(studio.tracks.length, 1);
  const [note, hit] = studio.tracks[0].events;
  assert.equal(studio.tracks[0].name, 'Oud');
  assert.deepEqual(note, { t: 0, type: 'note', inst: 'oud', midi: 50, dur: 1, vel: 0.7, glides: [[0.5, 52]] });
  assert.equal(hit.t, 1);
  assert.equal(studio.length, 1.4);
});

test('Studio: der laufende Beat wird genau einmal zur eigenen Spur, Melodie bleibt dazu im Takt', (t) => {
  recordNotes(t, { withBeat: true });
  assert.deepEqual(studio.tracks.map((x) => x.name), ['Beat', 'Oud']);
  assert.equal(studio.tracks[1].events[0].t, 1);
  assert.ok(studio.tracks[0].events[0].t < 0.01);
  assert.equal(beat.playing, false);
  beat.start();
  studio.record();
  assert.equal(beat.playing, false); // vorhandene Beat-Spur spielt stattdessen
  studio.stop();
  assert.equal(studio.tracks.length, 2);
});

test('Studio: ein beim Stoppen unfertiger Lauf enthält nur, was erklungen ist', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  studio.record();
  engine.ctx.currentTime += 0.12;
  studio.capture.phrase('oudLauf', maqam('rast'));
  engine.ctx.currentTime += 0.6;
  studio.stop();
  assert.deepEqual(studio.tracks[0].events.map((e) => [e.t, e.dur]), [[0, 0.4], [0.5, 0.1]]);
});

test('Studio: Wiedergabe beachtet Stummschalten, Lautstärke und Löschen', (t) => {
  recordNotes(t);
  const { id } = studio.tracks[0];
  studio.setVolume(id, 0.5);
  engine.calls = [];
  studio.play();
  assert.equal(engine.calls.find(([type]) => type === 'play')[3], 0.5);
  studio.stop();
  studio.toggleMute(id);
  engine.calls = [];
  studio.play();
  assert.ok(!engine.calls.some(([type]) => type === 'play'));
  studio.remove(id);
  assert.equal(studio.playing, false);
  assert.equal(studio.tracks.length, 0);
});

test('Studio: speichert, lädt wieder und übersteht kaputte oder gesperrte Speicher', (t) => {
  recordNotes(t);
  const stored = localStorage.getItem('tarab.song.v1');
  setup(stored);
  assert.equal(studio.tracks[0].events.length, 2);
  for (const broken of ['{kaputt', 'null', '42', '[null,{"id":1}]', '[{"id":1,"name":"x","volume":1,"events":[{"t":"a"}]}]']) {
    setup(broken);
    assert.deepEqual(studio.tracks, [], broken);
  }
  const [good] = JSON.parse(stored);
  const [note] = good.events;
  const damaged = [
    { ...good, muted: '"><img src=x onerror=alert(1)>' }, { ...good, volume: 99 },
    ...[{ glides: [null] }, { t: 1e7 }, { midi: 5000 }, { dur: -1 }].map((change) => ({ ...good, events: [{ ...note, ...change }] })),
  ];
  setup(JSON.stringify([good, ...damaged]));
  assert.deepEqual(studio.tracks, [good]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('gesperrt'); } });
  try {
    const locked = new Studio(engine, beat);
    assert.deepEqual(locked.tracks, []);
    locked.clear();
    assert.equal(locked.saved, false);
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: fakeStorage() });
  }
});

test('Studio: hält nach drei Minuten an, behält die Spur und meldet es', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  let reported = 0;
  studio.addEventListener('limit', () => { reported += 1; });
  studio.record();
  engine.ctx.currentTime += 1;
  studio.capture.noteOn('oud', 50); // Finger bleibt liegen
  engine.ctx.currentTime += 180;
  t.mock.timers.tick(80);
  assert.equal(studio.recording, false);
  assert.equal(reported, 1);
  assert.ok(studio.tracks[0].events[0].dur > 179);
});

test('Klänge: Trommeln und erstes Instrument zuerst, nach einem Fehler kein Fortschritt mehr', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const ctx = { decodeAudioData: async () => ({ numberOfChannels: 1, length: 1, sampleRate: 44100, duration: 1, getChannelData: () => Float32Array.of(1) }) };
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) });
    const shares = [];
    const sounds = await loadSounds(ctx, (share) => shares.push(share));
    assert.equal(shares.at(-1), 1);
    const [first] = Object.values(INSTRUMENTS);
    assert.ok(first.zones.every((z) => sounds.has(z.file)));
    await sounds.complete;
    assert.ok(Object.values(CLIPS).every((c) => sounds.has(c.file)));

    const waiting = [];
    globalThis.fetch = (url) => (String(url).includes('dum-1') ? Promise.reject(new TypeError('Netz weg')) : new Promise((resolve) => waiting.push(resolve)));
    let progress = 0;
    const failure = assert.rejects(loadSounds(ctx, () => { progress += 1; }), /dum-1/);
    const answer = () => waiting.splice(0).forEach((resolve) => resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }));
    for (let i = 0; i < 4; i++) { answer(); await settle(); } // bis dum-1 an der Reihe ist
    for (let i = 0; i < 5; i++) { t.mock.timers.tick(5000); await settle(); }
    await failure;
    const before = progress;
    answer();
    await settle();
    assert.equal(progress, before);
  } finally {
    globalThis.fetch = original;
  }
});

test('Studio: leerer Song lässt sich nicht exportieren', async () => {
  await assert.rejects(studio.exportWav(), /noch nichts/);
});

test('encodeWav: gültiger Kopf und begrenzte Werte', () => {
  const view = new DataView(encodeWav([Float32Array.of(0, 2), Float32Array.of(-2, 0.5)], 44100));
  const text = (at, n) => String.fromCharCode(...new Uint8Array(view.buffer, at, n));
  assert.equal(text(0, 4) + text(8, 8) + text(36, 4), 'RIFFWAVEfmt data');
  assert.equal(view.getUint32(4, true), view.byteLength - 8);
  assert.equal(view.getUint32(24, true), 44100);
  assert.equal(view.getUint32(40, true), 8);
  assert.deepEqual([0, 1, 2, 3].map((i) => view.getInt16(44 + i * 2, true)), [0, -32767, 32767, 16384]);
});
