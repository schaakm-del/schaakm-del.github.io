// „Manuel Spezial“: MP3 in Teile schneiden, Lieder an ihrer Länge erkennen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { readMp3 } from '../tarab/js/mp3.js';
import { PARTS, SPECIAL, songOf } from '../tarab/js/special.js';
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
