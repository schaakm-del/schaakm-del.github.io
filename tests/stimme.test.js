// Start im Projektordner: node --test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { VOICE_FX, echoTime, isVoiceEvent, measureTake, placeVoice, voiceShape, voiceTail } from '../tarab/js/voice.js';
import { joinPackets, micConstraints, micProblem } from '../tarab/js/recorder.js';
import { VoiceLibrary, toFloat, toInt16 } from '../tarab/js/voice-store.js';
import { Beat } from '../tarab/js/beat.js';
import { Studio } from '../tarab/js/studio.js';

const RATE = 48000;
const tone = (seconds, level = 0.1) => Float32Array.from({ length: seconds * RATE }, (_, i) => level * Math.sin(i / 20));
const silence = (seconds) => new Float32Array(seconds * RATE);
const join = (...parts) => Float32Array.from(parts.flatMap((p) => [...p]));

class FakeEngine {
  ctx = { currentTime: 10, createBuffer: (_c, length, sampleRate) => ({ length, sampleRate, copyToChannel() {} }) };
  sounds = new Map();
  played = [];
  play(event, when, level) {
    const handle = { event, when, level, stopped: false, changes: 0, setLevel: (v) => { handle.level = v; }, change: () => { handle.changes++; }, stop: () => { handle.stopped = true; } };
    this.played.push(handle);
    return handle;
  }
  hit() {}
  describe(e) { return e.type === 'voice' ? { name: 'Stimme', seconds: e.dur + voiceTail(e) } : { name: 'Trommeln', seconds: 0.4 }; }
  stopAll() {}
}
class FakeStore {
  data = new Map();
  async put(entry) { this.data.set(entry.id, entry); }
  async get(id) { return this.data.get(id); }
  async delete(id) { this.data.delete(id); }
  async ids() { return [...this.data.keys()]; }
}
const voiceEvent = (more = {}) => ({ t: 1, type: 'voice', id: 'a', at: 1, shift: 0, skip: 0, length: 4, dur: 4, fx: 'dry', echo: 0, beat: 0, gain: 2, shape: '0990', ...more });

let engine, beat, studio;
const setup = (stored) => {
  const data = new Map(stored ? [['tarab.song.v1', stored]] : []);
  globalThis.localStorage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  engine = new FakeEngine();
  beat = new Beat(engine);
  studio = new Studio(engine, beat);
};
beforeEach((t) => {
  t.mock?.timers?.reset();
  setup();
});
const settle = () => new Promise((resolve) => setImmediate(resolve));

test('Echo: halber Schlag auf der Bühne, ganzer beim Mawwal, ohne Beat 100 bpm', () => {
  assert.equal(echoTime({ fx: 'stage', beat: 60 / 120 }), 0.25);
  assert.equal(echoTime({ fx: 'mawwal', beat: 60 / 120 }), 0.5);
  assert.equal(echoTime({ fx: 'stage', beat: 0 }), 0.3);
  for (const fx of Object.keys(VOICE_FX)) assert.ok(voiceTail({ fx, echo: 1, beat: 1 }) < 12, fx); // schwingt sich nie auf
  assert.ok(voiceTail({ fx: 'mawwal', echo: 0.5, beat: 0.6 }) > voiceTail({ fx: 'stage', echo: 0.5, beat: 0.6 }));
});

test('Aufnahme: Stille außen fällt weg, die Lautstärke wird angeglichen', () => {
  const take = measureTake(join(silence(1), tone(2), silence(0.5), tone(1), silence(2)), RATE);
  assert.ok(Math.abs(take.start / RATE - 0.8) < 0.03);
  assert.ok(Math.abs(take.end / RATE - 4.7) < 0.03);
  const quiet = measureTake(tone(1, 0.02), RATE);
  assert.ok(Math.abs(quiet.gain / take.gain - 5) < 0.3);
  assert.equal(measureTake(silence(1), RATE), null);
  assert.equal(measureTake(new Float32Array(0), RATE), null);
  assert.ok(measureTake(tone(3), RATE, RATE).start >= RATE); // vor dem Songanfang Gesungenes zählt nicht
});

test('Lage: früher als der Songanfang wird übersprungen statt verschoben', () => {
  assert.deepEqual(placeVoice({ at: 1, shift: 0.2, length: 3 }), { t: 1.2, skip: 0, dur: 3 });
  assert.deepEqual(placeVoice({ at: 0.1, shift: -0.3, length: 3 }), { t: 0, skip: 0.2, dur: 2.8 });
});

test('Pakete: Aussetzer bleiben als Stille an der richtigen Stelle', () => {
  const packets = [{ frame: 100, samples: Float32Array.of(1, 1) }, { frame: 104, samples: Float32Array.of(1) }];
  assert.deepEqual([...joinPackets(packets)], [1, 1, 0, 0, 1]);
  assert.equal(joinPackets([]).length, 0);
});

test('Mikrofon: Rohsignal mit Kopfhörern, Echounterdrückung ohne; jeder Fehler hat eine Lösung', () => {
  assert.equal(micConstraints(true).audio.echoCancellation, false);
  assert.equal(micConstraints(false).audio.echoCancellation, true);
  assert.match(micProblem({ name: 'NotAllowedError' }), /gesperrt.*nochmal/s);
  assert.match(micProblem({ name: 'NotFoundError' }), /Kein Mikrofon/);
  assert.match(micProblem({ name: 'NotReadableError' }), /Anruf/);
  assert.match(micProblem({ problem: 'insecure' }), /https/);
  assert.match(micProblem(new Error('?')), /neu/);
});

test('Ablage: 16 Bit hin und zurück, Übersicht mit einer Ziffer je Abschnitt', () => {
  const back = toFloat(toInt16(Float32Array.of(0, 0.5, -1, 3)));
  [0, 0.5, -1, 1].forEach((v, i) => assert.ok(Math.abs(back[i] - v) < 1e-4));
  assert.equal(voiceShape(Float32Array.of(0, 0, 0.5, 0.5, 1, -1), 3), '059');
});

test('Studio: Stimme ist eine normale Spur, Regler wirken auch mitten im Ton', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const { id } = studio.add('Stimme', [voiceEvent({ t: 0, at: 0 })]);
  assert.equal(studio.tracks[0].name, 'Stimme');
  assert.ok(studio.length >= 4);
  studio.play();
  const [take] = engine.played;
  studio.setVolume(id, 0.5);
  assert.equal(take.level, 0.5);
  studio.toggleMute(id);
  assert.equal(take.level, 0);
  studio.setVolume(id, 0.7);
  assert.equal(take.level, 0);
  studio.toggleMute(id);
  assert.equal(take.level, 0.7);
  studio.changeVoice(id, { fx: 'mawwal', echo: 0.5 });
  assert.equal(take.changes, 1);
  assert.equal(studio.tracks[0].events[0].fx, 'mawwal');
  studio.remove(id);
  assert.ok(take.stopped);
  assert.equal(studio.playing, false);
});

test('Studio: springt mitten in den Song, Klingendes setzt an der richtigen Stelle ein', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const note = (more) => ({ t: 0, type: 'note', inst: 'org', midi: 60, dur: 4, vel: 1, glides: [], ...more });
  studio.open([
    { name: 'Stimme', events: [voiceEvent({ t: 1, skip: 0.5 })] },
    { name: 'Orgel', events: [note({ glides: [[1, 62], [3, 64, 0.1]] }), note({ dur: 2.05 }), note({ t: 2.1 })] },
    { name: 'Trommeln', events: [{ t: 1.99, type: 'hit', id: 'dum', vel: 1 }, { t: 2, type: 'hit', id: 'tek', vel: 1 }] },
  ]);
  const before = structuredClone(studio.tracks);
  studio.play(2);
  const start = engine.ctx.currentTime + 0.12;
  const played = Object.fromEntries(engine.played.map(({ event, when }) => [`${event.type} ${event.id ?? event.t}`, { ...event, in: Math.round((when - start) * 1000) }]));
  assert.deepEqual(Object.keys(played).sort(), ['hit tek', 'note 2', 'note 2.1', 'voice a']); // nichts Verklungenes, keine winzigen Reste
  assert.deepEqual([played['voice a'].in, played['voice a'].skip, played['voice a'].dur], [0, 1.5, 3]);
  assert.deepEqual([played['note 2'].in, played['note 2'].midi, played['note 2'].dur, played['note 2'].glides], [0, 62, 2, [[1, 64, 0.1]]]);
  assert.deepEqual([played['hit tek'].in, played['note 2.1'].in], [0, 100]);
  engine.ctx.currentTime += 1.12;
  assert.equal(Math.round(studio.position() * 1000), 3000);
  assert.deepEqual(studio.tracks, before); // der Song selbst bleibt, wie er ist
});

test('Studio: mit Gesang bleibt die Pause vor dem ersten Ton erhalten', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  studio.record({ withVoice: true });
  engine.ctx.currentTime += 1.12;
  studio.capture.hit('dum');
  studio.stop();
  assert.equal(studio.tracks[0].events[0].t, 1);
});

test('Studio: speichert Stimmen und verwirft beschädigte', () => {
  studio.add('Stimme', [voiceEvent()]);
  const stored = localStorage.getItem('tarab.song.v1');
  setup(stored);
  assert.equal(studio.tracks[0].events[0].id, 'a');
  assert.ok(!isVoiceEvent({ ...voiceEvent(), dur: 'x' }));
  setup(stored.replace('"gain":2', '"gain":null'));
  assert.equal(studio.tracks.length, 0);
});

test('Ablage: lädt beim Start, räumt Verwaistes auf und entfernt Spuren ohne Tondaten', async () => {
  const store = new FakeStore();
  await store.put({ id: 'a', rate: RATE, pcm: Int16Array.of(1, 2) });
  await store.put({ id: 'verwaist', rate: RATE, pcm: Int16Array.of(1) });
  studio.add('Stimme', [voiceEvent()]);
  studio.add('Stimme', [voiceEvent({ id: 'fehlt' })]);
  assert.deepEqual(await new VoiceLibrary(engine, studio, store).restore(), { lost: 1, locked: false });
  await settle();
  assert.deepEqual(studio.tracks.map((x) => x.events[0].id), ['a']);
  assert.deepEqual(await store.ids(), ['a']);
  assert.ok(engine.sounds.has('a'));
});

test('Ablage: Löschen und „Neu“ löschen auch die Tondaten', async () => {
  const store = new FakeStore();
  const library = new VoiceLibrary(engine, studio, store);
  for (const id of ['a', 'b', 'c']) {
    assert.equal(await library.add(id, tone(0.1), RATE), true);
    studio.add('Stimme', [voiceEvent({ id })]);
  }
  assert.equal(store.data.size, 1 + 2, 'vor add darf nichts verschwinden');
  studio.remove(studio.tracks[0].id);
  await settle();
  assert.deepEqual(await store.ids(), ['b', 'c']);
  studio.clear();
  await settle();
  assert.equal(store.data.size, 0);
  assert.equal(engine.sounds.size, 0);
});

test('Ablage: gesperrter Speicher behält die Spuren und meldet es', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const fail = async () => { throw new Error('gesperrt'); };
  const library = new VoiceLibrary(engine, studio, { ids: fail, put: fail, delete: fail });
  studio.add('Stimme', [voiceEvent()]);
  assert.deepEqual(await library.restore(), { lost: 0, locked: true });
  assert.equal(studio.tracks.length, 1);
  assert.equal(await library.add('neu', tone(0.1), RATE), false);
  assert.ok(engine.sounds.has('neu'));
});
