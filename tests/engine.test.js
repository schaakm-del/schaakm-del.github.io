// Klang-Engine und Export mit nachgebautem Audio-Kontext. Start im Projektordner: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HITS, INSTRUMENTS } from '../tarab/js/samples.js';
import { Engine, peakOf } from '../tarab/js/engine.js';
import { Beat } from '../tarab/js/beat.js';
import { Studio } from '../tarab/js/studio.js';

class FakeParam {
  value = 0;
  setValueAtTime() {}
  linearRampToValueAtTime() {}
  setTargetAtTime() {}
  setValueCurveAtTime() {}
  cancelScheduledValues() {}
}
globalThis.AudioParam = FakeParam;

/** Alle Knoten sehen gleich aus; Quellen merken sich Beginn und Ende. */
class FakeContext {
  sampleRate = 100;
  currentTime = 0;
  destination = {};
  sources = [];
  constructor() {
    const made = () => ({
      gain: new FakeParam(), delayTime: new FakeParam(), pan: new FakeParam(), frequency: new FakeParam(), Q: new FakeParam(), detune: new FakeParam(), playbackRate: new FakeParam(),
      threshold: new FakeParam(), knee: new FakeParam(), ratio: new FakeParam(), attack: new FakeParam(), release: new FakeParam(), connect() {}, disconnect() {},
    });
    for (const type of ['Gain', 'Analyser', 'BiquadFilter', 'Delay', 'DynamicsCompressor', 'Convolver', 'WaveShaper', 'StereoPanner', 'Oscillator', 'BufferSource']) {
      this[`create${type}`] = () => {
        const node = { ...made(), start(at) { node.from = at; }, stop(at) { node.to = at; } };
        if (type === 'BufferSource') this.sources.push(node);
        return node;
      };
    }
  }
  createBuffer(channels, length, sampleRate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: (c) => data[c] };
  }
}

const setup = () => {
  const ctx = new FakeContext();
  const files = [...Object.values(INSTRUMENTS).flatMap((i) => i.zones.map((z) => z.file)), ...Object.values(HITS).flatMap((h) => [...h.files, ...h.soft ?? []])];
  const sounds = new Map(files.map((file) => [file, { buffer: ctx.createBuffer(1, 200, 100), onset: 0 }])); // jeder Klang dauert zwei Sekunden
  return { ctx, engine: new Engine(ctx, sounds) };
};
const sounding = (ctx, at) => ctx.sources.filter((s) => s.from <= at && (s.to ?? s.from + 2) > at).length;

test('peakOf: lautester Ausschlag über alle Kanäle', () => {
  assert.equal(peakOf([Float32Array.of(0, 0.25), Float32Array.of(-0.5, 0.1)]), 0.5);
  assert.equal(peakOf([]), 0);
});

test('Viele Schläge auf einmal: die Zahl der Stimmen bleibt begrenzt', () => {
  const { ctx, engine } = setup();
  for (let i = 0; i < 900; i++) engine.hit('tek', i / 300); // dichter, als eine Stimme ausblenden kann
  for (const at of [1, 2, 2.9]) assert.ok(sounding(ctx, at) <= 60, `${sounding(ctx, at)} Stimmen bei ${at} s`);
});

test('Leise Schläge nehmen die leisen Aufnahmen, laute die lauten', () => {
  const { ctx, engine } = setup();
  const { files, soft } = HITS.hihat;
  engine.hit('hihat', 0, 0.9);
  engine.hit('hihat', 0, 0.5);
  const [loud, quiet] = ctx.sources.map((s) => [...engine.sounds].find(([, sound]) => sound.buffer === s.buffer)[0]);
  assert.ok(files.includes(loud) && soft.includes(quiet), `${loud}, ${quiet}`);
});

test('Echo: folgt dem Tempo im Abstand einer punktierten Achtel', () => {
  const { ctx, engine } = setup();
  const times = new Set();
  FakeParam.prototype.setValueAtTime = (value) => times.add(value);
  engine.tempo = 90;
  FakeParam.prototype.setValueAtTime = () => {};
  assert.deepEqual([...times], [0.5]);
  assert.equal(ctx.sources.length, 0);
});

test('Gehaltene Töne überstehen einen Trommelwirbel, ob live gespielt oder aus einer Spur', () => {
  const { ctx, engine } = setup();
  engine.noteOn('ney', 70, 0);
  engine.play({ type: 'note', inst: 'mijwiz', midi: 65, dur: 4, vel: 0.8 }, 0);
  const [live, planned] = ctx.sources;
  for (let i = 0; i < 180; i++) engine.hit('tek', 0.1 + i / 60);
  assert.equal(live.to, undefined);
  assert.ok(planned.to > 4);
});

/** Rechnet in Schritten wie der Browser: hält an jeder angemeldeten Stelle an und wartet auf resume(). */
class FakeOffline extends FakeContext {
  static last;
  #stops = [];
  constructor(channels, length, rate) {
    super();
    Object.assign(this, { channels, length, rate });
    FakeOffline.last = this;
  }
  suspend(at) {
    return new Promise((resolve) => this.#stops.push([at, resolve]));
  }
  async startRendering() {
    while (this.#stops.length) {
      const [at, reached] = this.#stops.shift();
      this.currentTime = at;
      await new Promise((resume) => { this.resume = resume; reached(); });
    }
    this.finished = true;
    return this.createBuffer(this.channels, this.length, this.rate);
  }
}

const songOf = (seconds, perSecond) => {
  globalThis.OfflineAudioContext = FakeOffline;
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  const { engine } = setup();
  const studio = new Studio(engine, new Beat(engine));
  const events = Array.from({ length: seconds * perSecond }, (_, i) => ({ t: i / perSecond, type: 'hit', id: 'dum', vel: 0.9 }));
  studio.tracks = [{ id: 1, name: 'Trommeln', inst: 'hit', muted: false, volume: 1, events }];
  return studio;
};

test('Export: plant auch dichte Songs nur kurz voraus und meldet den Fortschritt', async () => {
  for (const [perSecond, limit] of [[4, 6], [250, 80]]) {
    let most = 0;
    const shares = [];
    const blob = await songOf(10, perSecond).exportWav((share) => {
      shares.push(share);
      const { sources, currentTime } = FakeOffline.last;
      most = Math.max(most, sources.filter((s) => s.from > currentTime).length);
    });
    assert.equal(FakeOffline.last.sources.length, 10 * perSecond);
    assert.ok(most <= limit, `${most} wartende Stimmen`);
    assert.ok(shares.every((share, i) => i === 0 || share > shares[i - 1]) && shares.at(-1) === 1);
    assert.equal(blob.type, 'audio/wav');
  }
});

test('Export: lässt sich abbrechen und rechnet dann keine Töne mehr', async () => {
  const abort = new AbortController();
  await assert.rejects(songOf(10, 10).exportWav((share) => { if (share > 0.3) abort.abort(); }, abort.signal), { name: 'AbortError' });
  assert.ok(FakeOffline.last.sources.length < 60);
  assert.ok(FakeOffline.last.finished); // sonst bliebe der Speicher belegt
});
