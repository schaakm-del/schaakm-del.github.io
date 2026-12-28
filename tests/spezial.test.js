// „Manuel Spezial“: MP3 in Teile schneiden, Lieder an ihrer Länge erkennen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { readMp3 } from '../tarab/js/mp3.js';
import { PARTS, SPECIAL, songOf } from '../tarab/js/special.js';
import { getPrivate, myCode, unlock } from '../tarab/js/private.js';
import { isOwnId } from '../tarab/js/storage.js';

const SOUNDS = new URL('../tarab/klang/', import.meta.url);
const file = readdirSync(SOUNDS).filter((name) => name.endsWith('.mp3')).sort()[0];
const bytes = new Uint8Array(readFileSync(new URL(file, SOUNDS)));

test('MP3: Teile ergeben zusammen wieder den ganzen Ton, lückenlos und lesbar', () => {
  const whole = readMp3(bytes);
  const middle = whole.seconds / 2;
  const [first, second] = [whole.cut(0, middle), whole.cut(middle, whole.seconds + 1)].map((part) => new Uint8Array(part));
  assert.deepEqual([...first, ...second], [...new Uint8Array(whole.cut(0, whole.seconds + 1))]);
  assert.ok(Math.abs(readMp3(first).seconds + readMp3(second).seconds - whole.seconds) < 1e-6);
});

test('MP3: Titelbild davor und das Verzeichnis im ersten Rahmen zählen nicht als Ton', () => {
  const plain = readMp3(bytes);
  const picture = new Uint8Array(300).fill(0xff);
  const tagged = new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 2, 44, ...picture, ...bytes]); // 2 * 128 + 44 = 300 Byte
  assert.equal(readMp3(tagged).seconds, plain.seconds);
  assert.doesNotMatch(Buffer.from(plain.cut(0, 1)).toString('latin1').slice(0, 64), /Xing|Info/);
});

test('MP3: anderes und Beschädigtes ergibt undefined', () => {
  assert.equal(readMp3(new Uint8Array()), undefined);
  assert.equal(readMp3(new TextEncoder().encode('RIFF kein MP3 '.repeat(50))), undefined);
  assert.equal(readMp3(new Uint8Array(5000).fill(0xff)), undefined);
});

test('Manuel Spezial: jedes Lied ist lückenlos in Teile von höchstens vier Minuten geteilt', () => {
  for (const { parts, seconds } of SPECIAL) {
    assert.equal(parts[0].from, 0);
    parts.forEach((part, i) => {
      assert.ok(part.to - part.from <= 240.5, part.title);
      assert.equal(part.to >= seconds, i === parts.length - 1);
      if (i) assert.equal(part.from, parts[i - 1].to);
    });
  }
  assert.ok(PARTS.every(({ id }) => isOwnId(id)));
  assert.equal(new Set(PARTS.map(({ id }) => id)).size, PARTS.length);
});

test('Manuel Spezial: erkennt ein Lied an seiner Länge und keins an einer fremden', () => {
  for (const song of SPECIAL) assert.equal(songOf(song.seconds + 0.5), song);
  assert.equal(songOf(200), undefined);
});

test('Private Lieder: Nur der richtige Schlüssel öffnet sie, ohne ihn liegt nichts Lesbares im Repo', async (t) => {
  const store = new Map();
  globalThis.localStorage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  const raw = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const sealed = Buffer.concat([iv, Buffer.from(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, Buffer.from('Noten')))]);
  let status = 200;
  t.mock.method(globalThis, 'fetch', async () => new Response(sealed, { status }));
  const code = Buffer.from(raw).toString('base64url');

  assert.equal(await unlock('https://example.org/tarab/#spezial=' + 'A'.repeat(22)), false);
  assert.equal(await unlock('hallo'), false);
  assert.equal(myCode(), '');
  assert.equal(await unlock(` https://example.org/tarab/#spezial=${code} `), true);
  assert.equal(myCode(), code);
  assert.equal(Buffer.from(await getPrivate('spezial-1-1.json')).toString(), 'Noten');
  status = 404;
  await assert.rejects(getPrivate('fehlt.mp3'), /HTTP 404/);

  const folder = new URL('../tarab/privat/', import.meta.url);
  assert.deepEqual(readdirSync(folder).sort(), PARTS.flatMap(({ id }) => [`${id}.json.bin`, `${id}.mp3.bin`]).sort());
  for (const name of readdirSync(folder)) { // verschlüsselt heißt: jedes Byte gleich häufig, keine lesbare Datei
    const seen = new Array(256).fill(0);
    const data = readFileSync(new URL(name, folder)).subarray(0, 4096);
    for (const byte of data) seen[byte]++;
    assert.ok(Math.max(...seen) < 45, `${name} sieht nicht verschlüsselt aus`);
  }
});
