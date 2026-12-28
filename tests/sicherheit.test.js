// Start im Projektordner: node --test
// Fremde und beschädigte Daten: Nichts davon darf die App aufhalten, hängen lassen oder das Mikrofon offen halten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMidi } from '../tarab/js/midi.js';
import { Lesson, fit, isPiece, isResult, pieceFromMidi, pieceFromTrack } from '../tarab/js/lesson.js';
import { INSTRUMENTS } from '../tarab/js/samples.js';
import { Studio } from '../tarab/js/studio.js';
import { Beat } from '../tarab/js/beat.js';
import { Engine } from '../tarab/js/engine.js';
import { OwnBoards } from '../tarab/js/own-boards.js';
import { unpackSong } from '../tarab/js/share.js';
import { VoiceLibrary } from '../tarab/js/voice-store.js';
import { initTake } from '../tarab/js/ui/sound-input.js';
import { openMic } from '../tarab/js/recorder.js';

// Fester Zufall: Ein Fehlschlag lässt sich wiederholen
let seed;
const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
const below = (n) => Math.floor(random() * n);
const pick = (list) => list[below(list.length)];

const settle = () => new Promise((resolve) => setImmediate(resolve));
const quiet = (t) => t.mock.method(console, 'warn', () => {});

function store(entries) {
  const data = new Map(Object.entries(entries));
  globalThis.localStorage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}

/* ---------- MIDI ---------- */
const bytesOf = (text) => [...text].map((c) => c.charCodeAt(0));
const long = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const midiFile = (track) => [...bytesOf('MThd'), ...long(6), 0, 1, 0, 1, 0, 96, ...bytesOf('MTrk'), ...long(track.length), ...track];
const TRACK = [
  0, 0xff, 3, 4, ...bytesOf('Lead'), 0, 0xff, 0x51, 3, 7, 0xa1, 0x20, 0, 0xff, 0x58, 4, 4, 2, 24, 8, 0, 0xe0, 0, 48,
  ...Array.from({ length: 12 }, (_, i) => [0, 0x90, 55 + i, 90, 48, 0x80, 55 + i, 0]).flat(), 0, 0xff, 0x2f, 0,
];

function damage(bytes) {
  const list = [...bytes];
  for (let n = 1 + below(8); n > 0; n--) {
    const at = below(list.length);
    pick([
      () => { list[at] = below(256); },
      () => list.splice(at, below(6)),
      () => list.splice(at, 0, ...Array.from({ length: below(8) }, () => below(256))),
      () => { list.length = Math.max(20, at); },
    ])();
  }
  return Uint8Array.from(list).buffer;
}

test('MIDI: beschädigte Dateien ergeben spielbare Noten oder eine Meldung, nie einen Absturz', () => {
  seed = 1;
  let playable = 0;
  for (let i = 0; i < 4000; i++) {
    let piece;
    try {
      piece = pieceFromMidi(parseMidi(damage(midiFile(TRACK))), 'x');
    } catch (error) {
      assert.equal(error.constructor, Error, error.stack); // eigene Meldung, kein Programmfehler
      continue;
    }
    playable += 1;
    assert.ok(isPiece({ ...piece, id: 'x' }), JSON.stringify(piece));
    for (const { notes } of piece.parts) new Lesson(fit(notes, 8 + below(15)).notes, { mode: 'wait', bpm: piece.bpm, start: 0 });
  }
  assert.ok(playable > 500, `${playable} spielbar`);
});

test('MIDI: zu viele Noten werden abgelehnt', () => {
  const crowd = Array.from({ length: 60000 }, (_, i) => [0, 40 + (i % 40), 90]).flat();
  assert.throws(() => parseMidi(Uint8Array.from(midiFile([0, 0x90, ...crowd.slice(1)])).buffer), /zu viele Noten/);
});

/* ---------- Browser-Speicher ---------- */
const NASTY = [
  null, true, '', 'abc', '5', '"><img src=x onerror=alert(1)>', 'constructor', '__proto__', 'length', 'dum-1.mp3',
  0, -1, -5, 0.5, 7, 1e9, 1e300, -1e300, [], {}, [null], [1, 2], { length: 3 },
];

/** Ersetzt oder löscht zufällige Stellen in einer Kopie. */
function corrupt(data) {
  const copy = structuredClone(data);
  for (let n = 1 + below(2); n > 0; n--) {
    let spot = copy;
    let key = pick(Object.keys(spot));
    while (spot[key] && typeof spot[key] === 'object' && Object.keys(spot[key]).length && random() < 0.85) {
      spot = spot[key];
      key = pick(Object.keys(spot));
    }
    if (random() < 0.15) delete spot[key];
    else spot[key] = structuredClone(pick(NASTY));
  }
  return JSON.parse(JSON.stringify(copy)); // so kommt es auch aus dem Speicher
}

const VOICE = { t: 1, type: 'voice', id: 'k3-a1', at: 1, shift: 0, skip: 0, length: 4, dur: 4, fx: 'stage', echo: 0.5, beat: 0.6, gain: 2, shape: '0990' };
const SONG = [
  {
    id: 1, name: 'Oud', inst: 'oud', muted: false, volume: 1, grid: { start: 0.2, bpm: 100 },
    events: [0, 1, 2, 3, 4].map((t) => ({ t, type: 'note', inst: 'oud', midi: 50 + t, dur: 0.5, vel: 0.7, glides: [[0.1, 52]] })),
  },
  { id: 2, name: 'Mix', inst: 'hit', muted: false, volume: 0.5, events: [{ t: 0, type: 'hit', id: 'dum', vel: 0.9 }, { t: 1, type: 'clip', id: 'zaghrouta', dur: null }] },
  { id: 3, name: 'Stimme', inst: 'voice', muted: false, volume: 1, events: [VOICE] },
];

/** Echte Engine ohne Ton, damit auch das Nachschlagen im Klangverzeichnis geprüft wird. */
globalThis.AudioParam = class {};
const DRUM = { buffer: { duration: 1.5 }, onset: 0 };
const audioNode = () => ({ connect() {}, gain: {}, delayTime: { setValueAtTime() {} } });
class QuietEngine extends Engine {
  constructor() {
    super({
      currentTime: 10, sampleRate: 8000,
      createBuffer(_channels, length, rate) {
        if (!(length > 0 && rate >= 3000 && rate <= 768000)) throw new RangeError('wie im Browser');
        return { duration: length / rate, getChannelData: () => new Float32Array(length), copyToChannel() {} };
      },
      ...Object.fromEntries(['Analyser', 'WaveShaper', 'Gain', 'DynamicsCompressor', 'BiquadFilter', 'Convolver', 'Delay', 'StereoPanner'].map((type) => [`create${type}`, audioNode])),
    }, Object.assign(new Map([['dum-1.mp3', DRUM], ['zaghrouta.mp3', { buffer: { duration: 2.5 }, onset: 0.1 }]]), { need: async () => {} }));
  }
  play(event) {
    this.prefer([event]);
    for (const value of Object.values(event)) if (typeof value === 'number') assert.ok(value >= 0 && value <= 300, JSON.stringify(event));
    return { stop() {} };
  }
  stopAll() {}
}

test('Speicher: ein beliebig beschädigter Song lädt, spielt und lässt sich üben', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  seed = 2;
  const engine = new QuietEngine();
  let kept = 0;
  for (let i = 0; i < 4000; i++) {
    const text = JSON.stringify(corrupt(SONG));
    store({ 'tarab.song.v1': text });
    const studio = new Studio(engine, new Beat(engine));
    kept += studio.tracks.length;
    assert.ok(studio.length >= 0 && studio.length < 300, `${studio.length} ${text}`);
    for (const piece of studio.tracks.map(pieceFromTrack).filter(Boolean)) {
      assert.ok(INSTRUMENTS[piece.inst], text);
      new Lesson(fit(piece.parts[0].notes, 10).notes, { mode: 'wait', bpm: piece.bpm, start: 0 });
    }
    studio.play();
    studio.stop();
  }
  assert.ok(kept > 6000, `${kept} Spuren behalten`); // die unbeschädigten Spuren bleiben
  store({ 'tarab.song.v1': JSON.stringify(SONG) });
  assert.deepEqual(new Studio(engine, new Beat(engine)).tracks, SONG);
});

test('Link: ein beliebig beschädigter Song von anderen spielt oder ergibt eine Meldung', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  seed = 5;
  store({});
  const song = ['bayati', ['noud', 'hdum', 'czaghrouta'], [
    ['Oud', 80, 0, [0, 100], [0, 0, 1, 0, 0], [0, 20, 20, 20, 20], [14, 14, 18, 14, 14], [50, 52, 53.5, 55], [18, 18, 18, 18], [[[2, 51]], 0, 0, [[1, 54, 12]]]],
    ['Mix', 100, 1, 0, [1, 2], [0, 40], [18], [], [null], []],
  ]];
  const engine = new QuietEngine();
  const guest = new Studio(engine, new Beat(engine));
  let playable = 0;
  for (let i = 0; i < 4000; i++) {
    const text = JSON.stringify(i ? corrupt(song) : song);
    let found;
    try {
      found = await unpackSong(`#song=1j${Buffer.from(text).toString('base64url')}`);
    } catch (error) {
      assert.match(error.message, /beschädigt/, text);
      continue;
    }
    playable += 1;
    guest.tracks = found.tracks;
    assert.ok(guest.length >= 0 && guest.length < 300, text);
    for (const piece of found.tracks.map(pieceFromTrack).filter(Boolean)) fit(piece.parts[0].notes, 10);
    guest.play();
    guest.stop();
  }
  assert.ok(playable > 1000, `${playable} spielbar`);
});

test('Speicher: von beschädigten Liedern bleiben nur spielbare', () => {
  seed = 3;
  const piece = { id: 'import-1', name: 'Lied', inst: 'org', bpm: 100, rhythm: null, part: 0, imported: true, parts: [{ name: 'a', notes: [60, 62, 64, 65].map((midi, beat) => ({ beat, midi, beats: 1 })) }] };
  assert.ok(isPiece(piece));
  assert.ok(!isPiece({ ...piece, parts: [{ name: 'a', notes: [{ beat: 2 ** 54, midi: 60, beats: 1 }] }] })); // dort käme das Zeichnen nie ans Ende
  for (let i = 0; i < 6000; i++) {
    const damaged = corrupt(piece);
    if (!isPiece(damaged)) continue;
    const { notes } = fit(damaged.parts[damaged.part].notes, 10);
    assert.ok(new Lesson(notes, { mode: 'wait', bpm: damaged.bpm, start: 0 }).end > -Infinity);
  }
  assert.ok(isResult({ stars: 3, share: 0.97 }));
  for (const stars of NASTY) assert.ok(typeof stars === 'number' || !isResult({ stars, share: 1 }));
});

test('Speicher: beschädigte eigene Boards halten nichts auf, eigene Töne überschreiben keine mitgelieferten', async (t) => {
  quiet(t);
  seed = 4;
  const boards = [{ id: 'eigen-1', name: 'B', clips: [{ id: 'eigen-2', name: 'K' }, { id: 'eigen-3', name: 'L' }] }, { id: 'eigen-4', name: 'C', clips: [] }];
  const engine = new QuietEngine();
  for (let i = 0; i < 2000; i++) {
    store({ 'tarab.boards.v1': JSON.stringify(corrupt(boards)) });
    const entries = new Map(Object.entries(corrupt({ 'eigen-2': { id: 'eigen-2', rate: 8000, pcm: [1, 2, 3] }, 'dum-1.mp3': { id: 'dum-1.mp3', rate: 8000, pcm: [1] } })));
    const own = new OwnBoards(engine, { ids: async () => [...entries.keys()], get: async (id) => entries.get(id), delete: async (id) => entries.delete(id) });
    assert.equal(await own.restore(), true);
    assert.equal(engine.sounds.get('dum-1.mp3'), DRUM);
  }
});

test('Tondaten: ein beschädigter Eintrag hält die übrigen nicht auf', async (t) => {
  quiet(t);
  for (const bad of [undefined, 'kaputt', { id: 'a' }, { id: 'a', rate: 8000, pcm: [] }, { id: 'a', rate: 1, pcm: [1] }]) {
    const entries = new Map([['a', bad], ['b', { id: 'b', rate: 8000, pcm: Int16Array.of(1, 2) }], ['dum-1.mp3', { id: 'dum-1.mp3', rate: 8000, pcm: Int16Array.of(1) }]]);
    const device = { ids: async () => [...entries.keys()], get: async (id) => entries.get(id), delete: async (id) => entries.delete(id) };
    const engine = new QuietEngine();
    store({
      'tarab.song.v1': JSON.stringify(['a', 'b'].map((id, i) => ({ id: i + 1, name: id, inst: 'voice', muted: false, volume: 1, events: [{ ...VOICE, id }] }))),
      'tarab.boards.v1': JSON.stringify([{ id: 'eigen-1', name: 'B', clips: [{ id: 'a', name: 'a' }, { id: 'b', name: 'b' }] }]),
    });
    const studio = new Studio(engine, new Beat(engine));
    assert.deepEqual(await new VoiceLibrary(engine, studio, { ...device }).restore(), { lost: 1, locked: false });
    assert.deepEqual(studio.tracks.map((track) => track.name), ['b']);
    assert.ok(engine.sounds.has('b'));
    engine.sounds.delete('b');
    entries.set('a', bad);
    assert.equal(await new OwnBoards(engine, device).restore(), true);
    assert.ok(engine.sounds.has('b'));
    assert.equal(engine.sounds.get('dum-1.mp3'), DRUM);
  }
});

test('Studio: Klänge, die erst nach dem Start laden, zählen beim Abspielen zur Songlänge', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const engine = new QuietEngine();
  const late = engine.sounds.get('zaghrouta.mp3');
  engine.sounds.delete('zaghrouta.mp3');
  store({ 'tarab.song.v1': JSON.stringify([{ ...SONG[1], events: [{ t: 0, type: 'clip', id: 'zaghrouta', dur: null }] }]) });
  const studio = new Studio(engine, new Beat(engine));
  assert.equal(studio.length, 0);
  engine.sounds.set('zaghrouta.mp3', late);
  studio.play();
  engine.ctx.currentTime += 1;
  t.mock.timers.tick(80);
  assert.equal(studio.playing, true);
  engine.ctx.currentTime += 2;
  t.mock.timers.tick(80);
  assert.equal(studio.playing, false);
});

/* ---------- Mikrofon ---------- */
/** Browser mit nachgebautem Mikrofon. live = offene Mikrofonspuren. */
function fakeBrowser(t, { grant = Promise.resolve(), addModule = async () => {}, resume = async () => {} } = {}) {
  const page = Object.assign(new EventTarget(), { hidden: false });
  const track = Object.assign(new EventTarget(), { muted: false, stop() { browser.live -= 1; } });
  const recorder = class {
    port = { postMessage: () => setTimeout(() => this.port.onmessage({ data: { done: true } }), 40) };
    connect() { setTimeout(() => this.port.onmessage?.({ data: { frame: 0, samples: new Float32Array(4000).fill(0.5) } })); }
    disconnect() {}
  };
  const browser = {
    page,
    live: 0,
    hide() { page.hidden = true; page.dispatchEvent(new Event('visibilitychange')); },
    ctx: Object.assign(new EventTarget(), {
      state: 'running', sampleRate: 8000, destination: {}, audioWorklet: { addModule }, resume,
      createMediaStreamSource: () => ({ connect() {}, disconnect() {} }),
    }),
  };
  const mediaDevices = { getUserMedia: async () => { await grant; browser.live += 1; return { getTracks: () => [track], getAudioTracks: () => [track] }; } };
  for (const [name, value] of Object.entries({ navigator: { mediaDevices }, document: page, isSecureContext: true, AudioWorkletNode: recorder })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  return browser;
}

test('Mikrofon: geht nach jedem Fehler beim Öffnen wieder zu', async (t) => {
  const never = () => new Promise(() => {});
  for (const [options, message] of [[{ resume: never }, /nicht geantwortet/], [{ addModule: never }, /nicht geantwortet/], [{ addModule: async () => { throw new DOMException('Netz weg', 'AbortError'); } }, /nicht geantwortet/]]) {
    await t.test(String(message), async (t) => {
      const browser = fakeBrowser(t, options);
      t.mock.timers.enable({ apis: ['setTimeout'] });
      const refused = assert.rejects(openMic(browser.ctx, { headphones: false }), message);
      await settle();
      t.mock.timers.tick(4000);
      await refused;
      assert.equal(browser.live, 0);
    });
  }
});

test('Mikrofon: im Hintergrund wird nicht aufgenommen', async (t) => {
  let grant;
  const browser = fakeBrowser(t, { grant: new Promise((resolve) => { grant = resolve; }) });
  const refused = assert.rejects(openMic(browser.ctx, { headphones: false }), /im Hintergrund/);
  browser.hide();
  grant();
  await refused;
  assert.equal(browser.live, 0);

  browser.page.hidden = false;
  let lost = 0;
  const mic = await openMic(browser.ctx, { headphones: false, onLost: () => { lost += 1; } });
  assert.equal(browser.live, 1);
  browser.hide();
  assert.equal(lost, 1);
  mic.release();
  assert.equal(browser.live, 0);
});

test('Aufnehmen: wer gleich nach dem Stopp weggeht, bekommt kein Schnittfenster mehr', async (t) => {
  const browser = fakeBrowser(t);
  const heard = [];
  const app = { ctx: browser.ctx, beat: { stop() {} }, studio: { stop() {} }, toast: (text) => assert.fail(text) };
  const take = initTake(app, { longest: 20, headphones: false, onChange() {}, onSound: (samples) => heard.push(samples) });
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  for (const leaves of [false, true]) {
    take.toggle();
    await pause(30);
    take.toggle();
    if (leaves) take.cancel();
    await pause(80);
    assert.equal(heard.length, 1);
    assert.equal(browser.live, 0);
  }
});

test('Aufnehmen: ein Doppeltipp auf Stopp beginnt keine zweite Aufnahme hinter dem Schnittfenster', async (t) => {
  const browser = fakeBrowser(t);
  const heard = [];
  const app = { ctx: browser.ctx, beat: { stop() {} }, studio: { stop() {} }, toast: (text) => assert.fail(text) };
  const take = initTake(app, { longest: 20, headphones: false, onChange() {}, onSound: (samples) => heard.push(samples) });
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  for (const count of [1, 2]) { // danach geht das Aufnehmen wieder
    take.toggle();
    await pause(30);
    take.toggle();
    take.toggle();
    await pause(80);
    assert.equal(heard.length, count);
    assert.equal(take.running(), false);
    assert.equal(browser.live, 0);
  }
});

test('Mikrofon: ein spät geschlossenes stellt den iPhone-Ton nicht um, solange schon das nächste läuft', async (t) => {
  const browser = fakeBrowser(t);
  const session = navigator.audioSession = { type: 'playback' };
  const first = await openMic(browser.ctx, { headphones: false });
  const second = await openMic(browser.ctx, { headphones: false });
  first.release();
  first.release();
  assert.equal(session.type, 'play-and-record');
  second.release();
  assert.equal(session.type, 'playback');
});
