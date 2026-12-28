// Prüft das mitlaufende Original: Ablage, Verlangsamen in gleicher Tonhöhe, Abspielstelle.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { Originals } = await import('../tarab/js/originals.js');
const { stretch } = await import('../tarab/js/stretch.js');

const RATE = 8000;
const sine = (hz, seconds) => Float32Array.from({ length: seconds * RATE }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / RATE));
/** Stärke eines Tons in einer halben Sekunde ab from */
function level(samples, hz, from) {
  let x = 0;
  let y = 0;
  for (let i = 0; i < RATE / 2; i++) {
    x += samples[from * RATE + i] * Math.cos((2 * Math.PI * hz * i) / RATE);
    y += samples[from * RATE + i] * Math.sin((2 * Math.PI * hz * i) / RATE);
  }
  return Math.hypot(x, y) / (RATE / 4);
}
const ctx = { createBuffer: (channels, length, rate) => ({ length, rate, copyToChannel(data) { this.data = data; } }) };
function fakeStore() {
  const entries = new Map();
  return { entries, put: async (e) => { entries.set(e.id, e); }, get: async (id) => entries.get(id), delete: async (id) => { entries.delete(id); }, ids: async () => [...entries.keys()] };
}

test('stretch: länger, aber gleiche Tonhöhe und Lautstärke', async () => {
  for (const speed of [0.75, 0.5]) {
    const [slow, high] = await stretch([sine(400, 4), sine(800, 4)], RATE, speed);
    assert.equal(slow.length, Math.floor((4 * RATE) / speed));
    for (const at of [1, 3]) {
      assert.ok(Math.abs(level(slow, 400, at) - 0.5) < 0.05, `${speed} bei ${at} s: ${level(slow, 400, at)}`);
      assert.ok(Math.abs(level(high, 800, at) - 0.5) < 0.05, `zweite Spur, ${speed} bei ${at} s: ${level(high, 800, at)}`);
    }
  }
});

test('stretch: lässt sich abbrechen und verträgt winzige Aufnahmen', async () => {
  await assert.rejects(stretch([sine(440, 4)], RATE, 0.5, () => { throw new Error('genug'); }), /genug/);
  assert.equal((await stretch([new Float32Array(20)], RATE, 0.5))[0].length, 40);
});

test('Originals: übersteht den Neustart, räumt auf und meldet Fehlendes', async () => {
  const store = fakeStore();
  assert.equal(await new Originals(ctx, store).add('import-1', sine(440, 1), RATE), true);
  const later = new Originals(ctx, store);
  const buffer = await later.get('import-1', 1);
  assert.equal(buffer.length, RATE);
  assert.ok(Math.abs(level(buffer.data, 440, 0) - 0.5) < 0.01);
  assert.equal(await later.get('import-1', 1), buffer); // nur einmal ausgepackt
  assert.equal((await later.get('import-1', 0.5)).length, 2 * RATE);

  await later.add('import-2', sine(330, 1), RATE);
  await later.tidy(new Set(['import-2']));
  assert.deepEqual([...store.entries.keys()], ['import-2']);
  const warn = console.warn;
  console.warn = () => {};
  assert.equal(await later.get('import-1', 1), undefined);
  console.warn = warn;
});

test('Originals: Aus einer MP3 kommen beide Tonspuren, zusammen sind sie das Lied', async () => {
  const [rest, keys] = [sine(330, 1), sine(660, 1)];
  const sound = { length: RATE, sampleRate: RATE, numberOfChannels: 2, getChannelData: (c) => [rest, keys][c] };
  const originals = new Originals({ ...ctx, decodeAudioData: async () => sound }, fakeStore());
  await originals.addFile('spezial-1-1-spuren', new ArrayBuffer(8));
  assert.equal(await originals.get('spezial-1-1-spuren', 1), sound);
  const { samples, rate } = await originals.whole('spezial-1-1-spuren');
  assert.equal(rate, RATE);
  for (const hz of [330, 660]) assert.ok(Math.abs(level(samples, hz, 0) - 0.5) < 0.01, `${hz} Hz fehlt`);
});

test('Originals: laute und leise Aufnahmen kommen gleich laut', async () => {
  const originals = new Originals(ctx, fakeStore());
  assert.equal(originals.level, 1); // noch keine offen
  const heard = [];
  for (const factor of [0.2, 1, 1.5]) {
    await originals.add(`import-${factor}`, sine(440, 1).map((v) => v * factor), RATE);
    heard.push(factor * originals.level);
  }
  assert.ok(Math.max(...heard) / Math.min(...heard) < 1.01, heard.join());
  await originals.add('import-still', new Float32Array(RATE), RATE);
  assert.equal(originals.level, 1);
});

test('Originals: ohne Speicher bleibt der offene Song hörbar', async () => {
  const warn = console.warn;
  console.warn = () => {};
  const originals = new Originals(ctx, { ...fakeStore(), put: async () => { throw new Error('voll'); } });
  assert.equal(await originals.add('import-1', sine(440, 1), RATE), false);
  assert.equal((await originals.get('import-1', 1)).length, RATE);
  console.warn = warn;
});
