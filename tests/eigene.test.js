// Prüft eigene Soundboards ohne Browser: Schneiden, Ablage und Aufräumen.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

let stored;
globalThis.localStorage = { getItem: (key) => stored[key] ?? null, setItem: (key, value) => { stored[key] = value; } };
const { OwnBoards, cutClip, toMono } = await import('../tarab/js/own-boards.js');

const RATE = 1000;
const tone = (seconds, level = 0.5) => Float32Array.from({ length: seconds * RATE }, (_, i) => level * Math.sin(i * 0.9));
const engine = () => ({
  sounds: new Map(),
  ctx: { createBuffer: (channels, length, rate) => ({ length, rate, copyToChannel() {} }) },
});
class FakeStore {
  entries = new Map();
  async put(entry) { this.entries.set(entry.id, entry); }
  async get(id) { return this.entries.get(id); }
  async delete(id) { this.entries.delete(id); }
  async ids() { return [...this.entries.keys()]; }
}

beforeEach(() => { stored = {}; });

test('cutClip: richtiger Ausschnitt, weiche Ränder, nie übersteuert', () => {
  const samples = new Float32Array(5 * RATE);
  samples.set(tone(1), 2 * RATE);
  const clip = cutClip(samples, RATE, 2, 3);
  assert.equal(clip.length, RATE);
  assert.equal(clip[0], 0);
  assert.equal(clip.at(-1), 0);
  assert.ok(clip.every((v) => Math.abs(v) <= 0.95));
  assert.equal(samples[2 * RATE + 500], tone(1)[500]); // Vorlage bleibt unberührt
  assert.equal(cutClip(samples, RATE, 0, 1), null); // Stille
  const spike = tone(1, 0.01);
  spike[500] = 0.9;
  assert.ok(cutClip(spike, RATE, 0, 1).every((v) => Math.abs(v) <= 0.95));
});

test('toMono: mittelt alle Kanäle', () => {
  const channels = [Float32Array.of(1, 0), Float32Array.of(0, 0.5)];
  assert.deepEqual([...toMono({ length: 2, numberOfChannels: 2, getChannelData: (c) => channels[c] })], [0.5, 0.25]);
});

test('OwnBoards: Klänge überstehen den Neustart, Gelöschtes verschwindet überall', async () => {
  const store = new FakeStore();
  const first = new OwnBoards(engine(), store);
  const board = first.add('Mein Board');
  assert.equal(await first.addClip(board, 'eins', tone(1), RATE), true);
  await first.addClip(board, 'zwei', tone(1), RATE);
  store.entries.set('verwaist', { id: 'verwaist', rate: RATE, pcm: new Int16Array(3) });

  const next = engine();
  const second = new OwnBoards(next, store);
  assert.equal(await second.restore(), true);
  const [loaded] = second.list;
  assert.deepEqual(loaded.clips.map((c) => c.name), ['eins', 'zwei']);
  assert.ok(loaded.clips.every((c) => next.sounds.has(c.id)));
  assert.ok(!store.entries.has('verwaist'));

  second.removeClip(loaded, loaded.clips[0].id);
  assert.equal(next.sounds.size, 1);
  second.remove(loaded);
  assert.equal(next.sounds.size, 0);
  assert.equal(store.entries.size, 0);
  assert.deepEqual(JSON.parse(stored['tarab.boards.v1']), []);
});

test('OwnBoards: beschädigte Daten und gesperrter Speicher halten nichts auf', async (t) => {
  t.mock.method(console, 'warn', () => {});
  stored['tarab.boards.v1'] = '[null,{"id":1},{"id":"a","name":"gut","clips":[]},{"id":"b","name":"x","clips":[{}]}]';
  const locked = { ids: async () => { throw new Error('gesperrt'); }, put: async () => { throw new Error('voll'); }, delete: async () => {} };
  const boards = new OwnBoards(engine(), locked);
  assert.deepEqual(boards.list.map((b) => b.name), ['gut']);
  assert.equal(await boards.restore(), false);
  assert.equal(await boards.addClip(boards.list[0], 'bleibt', tone(1), RATE), false);
  assert.equal(boards.list[0].clips.length, 1); // bis zum Schließen spielbar
});

test('videoIn: findet das Video in jeder Art von YouTube-Link und sonst nichts', async () => {
  const { videoIn } = await import('../tarab/js/ui/youtube.js');
  for (const link of [
    'https://youtu.be/M7lc1UVf-VE?si=abc', 'https://www.youtube.com/watch?v=M7lc1UVf-VE', 'https://m.youtube.com/watch?list=RD12&v=M7lc1UVf-VE&index=9',
    'https://music.youtube.com/watch?v=M7lc1UVf-VE&feature=share', 'youtube.com/shorts/M7lc1UVf-VE', 'https://www.youtube.com/live/M7lc1UVf-VE?t=5', 'Hör mal: https://youtu.be/M7lc1UVf-VE super',
  ]) assert.equal(videoIn(link), 'M7lc1UVf-VE', link);
  for (const link of ['', 'M7lc1UVf-VE', 'https://example.com/watch?v=M7lc1UVf-VE', 'https://nichtyoutube.com/watch?v=M7lc1UVf-VE', 'https://www.youtube.com/@kanal', 'https://youtu.be/zukurz', 'https://youtu.be/M7lc1UVf-VE-zu-lang']) assert.equal(videoIn(link), undefined, link);
});
