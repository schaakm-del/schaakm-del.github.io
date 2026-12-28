// Start im Projektordner: node --test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { MAQAMAT, PHRASES, RHYTHMS, TRACKS, keyOf, noteName, parseTrack, pianoNote, scaleNote } from '../tarab/js/theory.js';
import { CLIPS, HITS, INSTRUMENTS } from '../tarab/js/samples.js';
import { SONGS } from '../tarab/js/songs.js';
import { Lesson, fit, insertAfter, fromSequence, isPiece, melody, phrases, pieceFromMidi, pieceFromTrack, playable, played } from '../tarab/js/lesson.js';
import { parseMidi } from '../tarab/js/midi.js';
import { Beat } from '../tarab/js/beat.js';
import { Studio, encodeWav } from '../tarab/js/studio.js';
import { loadSounds } from '../tarab/js/engine.js';
import { titleOf } from '../tarab/js/ui/sound-input.js';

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
  play(event, when, level) {
    if (event.type === 'hit' && level === undefined) this.hit(event.id, when, event.vel);
    else this.calls.push(['play', event, when, level]);
  }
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
  assert.equal(new Set(RHYTHMS.map((r) => r.id)).size, RHYTHMS.length);
  for (const r of RHYTHMS) {
    for (const [track, pattern] of Object.entries(r.tracks)) {
      assert.ok(TRACKS.includes(track), `${r.id}: ${track}`);
      assert.match(pattern, new RegExp(`^[xo.]{${r.steps}}$`), `${r.id}: ${track}`);
    }
  }
  for (const { id, steps, fills = [] } of RHYTHMS) {
    for (const fill of fills) {
      for (const [track, pattern] of Object.entries(fill.tracks)) assert.match(pattern, new RegExp(`^[-xor.]{${steps}}$`), `${id}: Übergang ${track}`);
    }
  }
  const skeleton = (id) => {
    const { dum, tek } = rhythm(id).tracks;
    return Array.from(dum, (d, i) => (d === 'x' ? 'D' : tek[i] === 'x' ? 'T' : '-')).join('');
  };
  assert.equal(skeleton('dabke'), 'T-D---T-D---T---');
  assert.equal(skeleton('chobi'), 'D-D---D-T---T---');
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
    assert.ok(INSTRUMENTS[p.inst], p.id);
    for (const [at, degree, length, vel, from = 0] of p.notes) {
      assert.ok(at >= 0 && length > 0 && vel > 0 && vel <= 1 && Number.isInteger(degree) && Number.isInteger(from), p.id);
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

test('Beat: der Bass folgt der Tonleiter und kommt mit in die Aufnahme', (t) => {
  beat.maqam = maqam('rast');
  assert.equal(beat.event('bass', 1, 0.9).midi, 36); // Grundton C
  assert.equal(beat.event('bass', 0.5, 0.9).midi, 31); // Quinte darunter
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  beat.setRhythm('party');
  beat.start();
  studio.record();
  engine.ctx.currentTime += 0.3;
  studio.stop();
  const [first] = studio.tracks[0].events.filter((e) => e.type === 'note');
  assert.equal(first.inst, 'bass');
  assert.equal(first.midi, 36);
});

test('Beat: Übergänge kommen im vierten und achten Takt, ein eigenes Muster bleibt ohne', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  /** Schläge der Spur id je Takt, acht Takte lang. */
  const perBar = (id) => {
    const start = engine.ctx.currentTime + 0.05;
    const from = engine.calls.length;
    beat.start();
    for (let ms = 0; ms < 16000; ms += 25) {
      engine.ctx.currentTime += 0.025;
      t.mock.timers.tick(25);
    }
    beat.stop();
    const bars = Array(8).fill(0);
    for (const [type, name, when] of engine.calls.slice(from)) if (type === 'hit' && name === id && when < start + 16) bars[Math.floor((when - start) / 2)] += 1;
    return bars;
  };
  beat.setRhythm('party');
  beat.setBpm(120); // ein Takt = 2 s
  assert.deepEqual(perBar('tek'), [4, 4, 4, 7, 4, 4, 4, 10]);
  beat.toggle('riqJingle', 0);
  assert.deepEqual(perBar('tek'), Array(8).fill(4));
});

test('Beat: plant voraus, bleibt im Takt und holt nach einer Pause nichts nach', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  beat.setRhythm('maqsum'); // Dum auf 1 und 3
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

test('Studio: ein im Vorlauf getippter Lauf beginnt bei null, sonst fiele die Spur beim nächsten Laden weg', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  studio.record();
  studio.capture.hit('dum');
  engine.ctx.currentTime += 1;
  studio.stop();
  studio.record();
  engine.ctx.currentTime += 0.05;
  studio.capture.phrase('oudLauf');
  engine.ctx.currentTime += 3;
  studio.stop();
  assert.equal(studio.tracks[1].events[0].t, 0);
  assert.equal(new Studio(engine, beat).tracks.length, 2);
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

test('Studio: open ersetzt den ganzen Song und speichert ihn als normale Spuren', (t) => {
  recordNotes(t);
  const [hit, note] = [{ t: 0, type: 'hit', id: 'dum', vel: 0.9 }, { t: 1, type: 'note', inst: 'oud', midi: 50, dur: 1, vel: 0.8, glides: [] }];
  studio.open([{ name: 'Beat', events: [hit], grid: { start: 0, bpm: 118 } }, { name: 'Oud', events: [note, hit, note], volume: 0.6, muted: true }]);
  assert.deepEqual(studio.tracks.map((x) => [x.id, x.inst, x.volume, x.muted]), [[1, 'beat', 1, false], [2, 'oud', 0.6, true]]);
  assert.equal(studio.length, 2);
  setup(localStorage.getItem('tarab.song.v1'));
  assert.equal(studio.tracks.length, 2);
  studio.clear();
  assert.deepEqual(studio.tracks, []);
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
    await sounds.need(['gibt-es-nicht.mp3']); // endet, auch wenn der Klang nie kommt
    assert.ok(Object.values(CLIPS).every((c) => sounds.has(c.file)));

    // Klänge, die jetzt gebraucht werden, kommen vor allen anderen
    const order = [];
    globalThis.fetch = async (url) => { order.push(String(url).split('/').at(-1)); await settle(); return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) }; };
    const slow = await loadSounds(ctx);
    const begun = order.length;
    const last = Object.values(CLIPS).at(-1).file;
    await slow.need([last]);
    assert.ok(slow.has(last));
    assert.ok(order.indexOf(last) <= begun + 6);
    assert.ok(!Object.values(CLIPS).every((c) => slow.has(c.file))); // der Rest lädt noch
    await slow.complete;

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

test('Klänge: jede Spur, jeder Lauf und jede Quelle ist vorhanden', () => {
  for (const track of TRACKS) assert.ok(track === 'bass' ? INSTRUMENTS.bass : HITS[track], track);
  for (const [id, i] of Object.entries(INSTRUMENTS)) {
    for (const zone of i.zones) assert.equal(Boolean(zone.loop), i.kind === 'sustain', `${id}: ${zone.file}`);
  }
  for (const c of Object.values(CLIPS)) assert.ok(c.gain > 0 && c.name && c.ar, c.file);
});

test('Lieder: gültige Töne, volle Takte und eine Quelle', () => {
  for (const song of SONGS) {
    const { steps, perBeat } = rhythm(song.rhythm);
    const beats = song.notes.reduce((sum, [, length]) => sum + length, 0) - song.upbeat;
    assert.ok(Math.abs((beats / (steps / perBeat)) % 1) < 1e-9, `${song.id}: ${beats} Schläge`);
    assert.ok(song.notes.every(([midi, length]) => (midi === null || Number.isInteger(midi * 2)) && length > 0), song.id);
    assert.ok(maqam(song.maqam) && INSTRUMENTS[song.inst] && song.source.url.startsWith('https://'), song.id);
  }
});

// Töne außerhalb des Maqam stehen so in den Noten, begründet in songs.js
const OUTSIDE = { salma: [68.5, 70], uskudar: [70], lamma: [58], fog: [58.5] };

test('Lieder: Töne aus dem Maqam, eindeutige Kennung, lang genug zum Üben', () => {
  assert.equal(new Set(SONGS.map((s) => s.id)).size, SONGS.length);
  for (const song of SONGS) {
    const { tonic, steps } = maqam(song.maqam);
    const scale = new Set(steps.map((step) => (tonic * 2 + step) % 24));
    const pitches = song.notes.map(([midi]) => midi).filter((midi) => midi !== null);
    const outside = [...new Set(pitches.filter((midi) => !scale.has((midi * 2) % 24)))].sort();
    assert.deepEqual(outside, OUTSIDE[song.id] ?? [], song.id);
    assert.ok(pitches.length >= 40, `${song.id}: ${pitches.length} Töne`);
  }
});

test('Noten: Vierteltöne liegen auf der Taste darüber und heißen nach ihr', () => {
  assert.equal(keyOf(63.5), 64);
  assert.equal(keyOf(63.52), 64);
  assert.equal(noteName(63.5), 'E↓');
  assert.equal(noteName(70), 'B');
});

test('fromSequence und melody: Auftakt, Pausen, Oberstimme', () => {
  assert.deepEqual(fromSequence([[62, 1], [null, 1], [64, 2]], 1), [{ beat: -1, midi: 62, beats: 1 }, { beat: 1, midi: 64, beats: 2 }]);
  const line = melody([
    { beat: 0, midi: 60, beats: 1 }, { beat: 0.02, midi: 72, beats: 2 }, // Akkord: der höchste Ton zählt
    { beat: 0.5, midi: 55, beats: 0.5 }, // Begleitung unter dem liegenden Ton
    { beat: 1.5, midi: 74, beats: 1 },
  ]);
  assert.deepEqual(line.map((n) => [n.midi, n.beats]), [[72, 1.48], [74, 1]]);
});

test('fit: alle Lieder passen auf ein schmales Handy, Ausreißer rücken um Oktaven herein', () => {
  for (const song of SONGS) {
    const { notes, from, to } = fit(fromSequence(song.notes, song.upbeat), 9);
    assert.ok(notes.every((n) => n.key >= from && n.key <= to), song.id);
    const whites = Array.from({ length: to - from + 1 }, (_, i) => noteName(from + i)).filter((n) => n.length === 1 && n !== 'B').length;
    assert.ok(whites >= 8 && whites <= 9, `${song.id}: ${whites}`);
  }
  const { notes } = fit([{ beat: 0, midi: 60, beats: 1 }, { beat: 1, midi: 62, beats: 1 }, { beat: 2, midi: 98.5, beats: 1 }], 9);
  assert.equal((98.5 - notes[2].midi) % 12, 0);
});

const NOTES = [{ beat: 0, midi: 62, beats: 1, key: 62 }, { beat: 1, midi: 63.5, beats: 1, key: 64 }];

test('Lesson üben: wartet auf die richtige Taste und zählt Fehler', () => {
  const lesson = new Lesson(NOTES, { mode: 'wait', bpm: 60, start: -2 });
  lesson.begin(100);
  lesson.advance(101);
  assert.equal(lesson.position, -1);
  lesson.advance(110);
  assert.equal(lesson.position, 0);
  assert.equal(lesson.press(64), undefined);
  assert.equal(lesson.press(62).midi, 62);
  lesson.press(64); // darf dem Fallen zuvorkommen
  assert.equal(lesson.position, 1);
  lesson.advance(112);
  assert.ok(lesson.done);
  assert.deepEqual(lesson.result(), { share: 2 / 3, stars: 1 });
  assert.equal(lesson.longest, 2);
});

test('Lesson üben: Wer knapp zu früh drückt, bringt das Lied nicht zum Springen', () => {
  const lesson = new Lesson(NOTES, { mode: 'wait', bpm: 60, start: -2 });
  lesson.begin(100);
  lesson.advance(101.7);
  assert.ok(lesson.press(62));
  assert.ok(Math.abs(lesson.position + 0.3) < 1e-9);
  lesson.advance(102.5); // läuft durch die gedrückte Note hindurch
  assert.ok(Math.abs(lesson.position - 0.5) < 1e-9);
});

test('Lesson: Die Stimme zum Mitspielen schweigt nach einem Fehler bis zum nächsten Treffer', () => {
  const lesson = new Lesson(NOTES, { mode: 'tempo', bpm: 60, start: -1 });
  lesson.begin(0);
  assert.ok(lesson.sings); // das Vorspiel gehört dazu
  lesson.advance(1.3); // Note 1 verpasst
  assert.ok(!lesson.sings);
  lesson.advance(2);
  assert.ok(lesson.press(64));
  assert.ok(lesson.sings);
});

test('playable: Läufe bleiben, Splitter dazwischen fallen weg, und die Note davor klingt weiter', () => {
  const run = [0, 0.15, 0.3, 0.45].map((beat, i) => ({ beat, midi: 60 + i, beats: 0.15 }));
  const plain = (notes) => notes.map(({ beat, midi, beats }) => [beat, midi, Math.round(beats * 100) / 100]);
  assert.deepEqual(plain(playable(run, 0.12)), plain(run));
  const split = [{ beat: 0, midi: 60, beats: 0.5 }, { beat: 0.5, midi: 67, beats: 0.05 }, { beat: 0.55, midi: 62, beats: 0.45 }];
  assert.deepEqual(plain(playable(split, 0.12)), [[0, 60, 0.55], [0.55, 62, 0.45]]);
  const few = playable(run, 0.3);
  assert.ok(few.every((note, i) => !i || note.beat - few[i - 1].beat >= 0.3 - 1e-6));
  assert.deepEqual(playable([], 0.12), []);
});

test('Lesson im Takt: nur rechtzeitige Töne zählen', () => {
  const lesson = new Lesson(NOTES, { mode: 'tempo', bpm: 120, start: -4 });
  lesson.begin(10); // Note 1 bei 12 s, Note 2 bei 12,5 s
  lesson.advance(11.9);
  assert.ok(lesson.press(62));
  assert.equal(lesson.streak, 1);
  lesson.advance(12.75);
  assert.deepEqual([lesson.streak, lesson.longest], [0, 1]); // eine verpasste Note beendet die Serie
  assert.equal(lesson.notes[1].state, 'missed');
  assert.equal(lesson.press(64), undefined);
  assert.equal(lesson.result().share, 0.5);
});

test('Lesson vorspielen: jede Note genau einmal zur richtigen Zeit', () => {
  const lesson = new Lesson(NOTES, { mode: 'listen', bpm: 60, start: -1 });
  lesson.begin(5);
  assert.deepEqual(lesson.upcoming(6.2).map((n) => n.when), [6]);
  assert.deepEqual(lesson.upcoming(9).map((n) => n.when), [7]);
  assert.equal(lesson.press(62), undefined);
  assert.equal(lesson.wrong, 0);
});

function midiFile(...tracks) {
  const chunk = (id, data) => [...Buffer.from(id), 0, 0, data.length >> 8, data.length & 255, ...data];
  return Uint8Array.from([...chunk('MThd', [0, 1, 0, tracks.length, 0, 96]), ...tracks.flatMap((t) => chunk('MTrk', [...t, 0, 0xff, 0x2f, 0]))]).buffer;
}

test('MIDI: Tempo, laufender Status, Vierteltöne, Schlagzeug entfällt, Melodie wird erkannt', () => {
  const lead = [
    0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20, 0, 0xff, 0x58, 4, 4, 2, 24, 8, // 120 bpm, 4/4
    ...[[62, 64], [64, 48], [65, 64], [67, 64]].flatMap(([key, bend], i) => [i ? 0 : 0x83, ...(i ? [] : [0]), 0xe0, 0, bend, 0, 0x90, key, 90, 96, key, 0]),
  ];
  const drums = Array.from({ length: 5 }, () => [0, 0x99, 36, 90, 96, 36, 0]).flat();
  const bass = Array.from({ length: 5 }, () => [0, 0x91, 38, 90, 96, 38, 0]).flat();
  const song = parseMidi(midiFile(bass, lead, drums));
  assert.equal(song.bpm, 120);
  assert.equal(song.quarters, 4);
  assert.equal(song.tracks.length, 2);
  const piece = pieceFromMidi(song, 'Test');
  assert.equal(piece.part, 1);
  assert.equal(piece.rhythm, null); // eigene Songs bekommen keinen fremden Beat
  assert.deepEqual(piece.parts[1].notes.map((n) => [n.beat, n.midi, n.beats]), [[0, 62, 1], [1, 63.5, 1], [2, 65, 1], [3, 67, 1]]); // Leertakt entfällt
});

test('MIDI: unbrauchbare Dateien geben einen verständlichen Fehler', () => {
  assert.throws(() => parseMidi(new ArrayBuffer(3)), /keine MIDI-Datei/);
  assert.throws(() => parseMidi(Uint8Array.from(Buffer.from('ID3xxxxxxxxxxxxxxxxx')).buffer), /keine MIDI-Datei/);
  assert.throws(() => parseMidi(midiFile([])), /keine Noten/);
  assert.throws(() => pieceFromMidi(parseMidi(midiFile([0, 0x90, 60, 90, 96, 60, 0])), 'x'), /keine Melodie/);
  parseMidi(midiFile([0, 0x90, 60, 90, 96, 60, 0]).slice(0, 34)); // abgeschnitten: kein Absturz
});

test('Aufnahme als Übung: nur Spuren mit Melodie', () => {
  const event = (t, midi) => ({ t, type: 'note', inst: 'oud', midi, dur: 0.4, vel: 0.8, glides: [] });
  const track = { id: 3, name: 'Oud', inst: 'oud', events: [event(0.5, 50), event(1, 52), event(1.5, 53.5), event(2, 55)], grid: { start: 0.5, bpm: 120 } };
  assert.deepEqual(pieceFromTrack(track).parts[0].notes.map((n) => n.beat), [0, 1, 2, 3]);
  assert.equal(pieceFromTrack({ ...track, events: track.events.slice(0, 2) }), undefined);
});

test('Aufnahme mit Tonverlauf: Gehaltenes gleitet ineinander, Gezupftes schlägt jeden Ton an', () => {
  const event = (t, midi, bend) => ({ t, type: 'note', midi, dur: 0.6, vel: 0.7, bend });
  const events = [event(0, 60, [[0, -0.4], [0.3, 0]]), event(0.6, 62, [[0, 0.1]]), event(1.2, 62, [[0, 0]]), event(2.4, 64, [[0, 0]])]; // danach Stille
  const piece = pieceFromTrack({ name: 'Song', inst: 'violin', events });
  const { notes } = piece.parts[0]; // 100 bpm: 0,6 s sind ein Schlag
  assert.deepEqual(notes[0], { beat: 0, midi: 60, beats: 1, vel: 0.7, bend: [[0, -0.4], [0.5, 0]] });
  assert.ok(isPiece({ ...piece, id: 'x' }));
  for (const bend of [[], [[0.1, 0]], [[0, 99]], [[0, NaN]], 'x', [null]]) assert.ok(!isPiece({ ...piece, id: 'x', parts: [{ name: 'x', notes: [{ ...notes[0], bend }] }] }), JSON.stringify(bend));

  const held = phrases(notes, 'violin');
  assert.deepEqual(held.map((p) => [p.beat, p.midi, p.beats]), [[0, 59.6, 2], [2, 62, 1], [4, 64, 1]]); // gleicher Ton und Pause: neuer Anschlag
  assert.deepEqual(held[0].glides, [[0.5, 60], [1, 62.1]]);
  assert.deepEqual(played(held[0], 'violin', 12, 2), { type: 'note', inst: 'violin', midi: 71.6, dur: 1, vel: 0.7, glides: [[0.25, 72], [0.5, 74.1]] });
  assert.deepEqual(phrases(notes, 'oud').map((p) => [p.beat, p.midi]), [[0, 59.6], [1, 62.1], [2, 62], [4, 64]]);
  assert.deepEqual(phrases(NOTES, 'violin').map((p) => [p.beat, p.midi, p.glides]), NOTES.map((n) => [n.beat, n.midi, []])); // Volkslieder bleiben, wie sie sind
  assert.deepEqual(insertAfter(notes, 2)[3], { beat: 3, midi: 62, beats: 1 }); // Eingefügtes erbt keinen Verlauf
});

test('Noten verbessern: Einfügen nutzt die Lücke, sonst teilen sich beide Töne die Länge', () => {
  const notes = [{ beat: 0, midi: 60, beats: 1 }, { beat: 1, midi: 62, beats: 0.5 }, { beat: 2, midi: 64, beats: 1 }];
  assert.deepEqual(insertAfter(notes, 0).slice(0, 2), [{ beat: 0, midi: 60, beats: 0.5 }, { beat: 0.5, midi: 60, beats: 0.5 }]);
  assert.deepEqual(insertAfter(notes, 1)[2], { beat: 1.5, midi: 62, beats: 0.5 });
  assert.deepEqual(insertAfter(notes, 2)[3], { beat: 3, midi: 64, beats: 1 });
  assert.equal(notes.length, 3);
  for (let i = 0; i < 3; i++) assert.ok(insertAfter(notes, i).every((n, k, all) => !k || n.beat >= all[k - 1].beat + all[k - 1].beats));
});

test('Startseite: lädt jedes Modul vor, damit ein Update keine alten Dateien mischt', () => {
  const app = new URL('../tarab/', import.meta.url);
  const listed = [...readFileSync(new URL('index.html', app), 'utf8').matchAll(/rel="modulepreload" href="js\/([^"]+)"/g)].map((m) => m[1]);
  const own = ['melody-worker.js', 'notfall.js', 'recorder-worklet.js']; // werden nicht als Modul der App importiert
  const files = readdirSync(new URL('js/', app), { recursive: true }).filter((f) => f.endsWith('.js') && !own.includes(f));
  assert.deepEqual(listed.sort(), files.sort());
});

test('Übung: eine andere Breite ändert Tasten, nie die Zahl oder Reihenfolge der Noten', () => {
  for (const song of SONGS) { // darauf baut das Weiterspielen nach dem Drehen
    const notes = fromSequence(song.notes, song.upbeat);
    for (const whites of [8, 22]) assert.deepEqual(fit(notes, whites).notes.map((n) => n.beat), notes.map((n) => n.beat), song.id);
  }
});

test('Eigene Datei: der Name wird zwischen zwei Wörtern gekürzt', () => {
  assert.equal(titleOf({ name: 'Mein_Lied-aus-Bagdad_live_2024.wav' }, 16), 'Mein Lied aus');
  assert.equal(titleOf({ name: 'Mein Lied.mp3' }, 9), 'Mein Lied');
  assert.equal(titleOf({ name: `${'x'.repeat(40)}.mp3` }, 28), 'x'.repeat(28));
});
