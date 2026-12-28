// „Manuel Spezial“: Ton und Noten jedes Teils liegen bereit und lassen sich öffnen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { isPiece } from '../tarab/js/lesson.js';
import { getPrivate } from '../tarab/js/private.js';
import { INSTRUMENTS } from '../tarab/js/samples.js';
import { PARTS, SPECIAL, soundOf } from '../tarab/js/special.js';
import { isOwnId } from '../tarab/js/storage.js';

const TARAB = new URL('../tarab/', import.meta.url);

test('Manuel Spezial: Teile schließen lückenlos an, keiner ist zu lang zum Üben', () => {
  for (const { parts, seconds } of SPECIAL) {
    assert.equal(parts[0].from, 0);
    assert.equal(parts.at(-1).to, seconds);
    parts.forEach(({ to }, i) => assert.equal(to, parts[i + 1]?.from ?? seconds));
    for (const { title, from, to } of parts) assert.ok(to - from <= 240.5, title);
  }
  assert.ok(PARTS.every(({ id, sound }) => isOwnId(id) && isOwnId(sound)));
  assert.equal(soundOf(PARTS[0].id), PARTS[0].sound);
  assert.equal(soundOf('import-1'), 'import-1');
  assert.equal(new Set(PARTS.map(({ id }) => id)).size, PARTS.length);
});

/** Anteil der Zeit in Sekunden bis end, in der eine Note klingt, und die längste Zeit ohne Note. */
function played({ notes }, bpm, end) {
  const spans = notes.map(({ beat, beats }) => [beat * 60 / bpm, (beat + beats) * 60 / bpm]);
  const waits = [...spans, [end]].map(([from], i) => from - (spans[i - 1]?.[1] ?? 0));
  return { share: spans.reduce((sum, [from, to]) => sum + to - from, 0) / end, wait: Math.max(...waits) };
}

test('Manuel Spezial: Zu jedem Teil gibt es Noten und eine MP3, beide öffnen sich', async (t) => {
  t.mock.method(globalThis, 'fetch', async (path) => new Response(readFileSync(new URL(path, TARAB))));
  assert.deepEqual(readdirSync(new URL('privat/', TARAB)).sort(), PARTS.flatMap(({ id, sound }) => [`${id}.json.bin`, `${sound}.mp3.bin`]).sort());
  for (const { id, title, sound, from, to } of PARTS) {
    const piece = JSON.parse(new TextDecoder().decode(await getPrivate(`${id}.json`)));
    assert.ok(isPiece(piece), id);
    assert.equal(piece.name, title);
    assert.deepEqual(piece.parts.map(({ name }) => name), ['Keyboard', 'Ganzes Lied']);
    assert.equal(piece.part, 0);
    assert.equal(INSTRUMENTS[piece.inst].family, 'keys');
    const whole = played(piece.parts[1], piece.bpm, to - from);
    assert.ok(whole.share > 0.85 && whole.wait < 6, `${id}: Noten in ${whole.share} der Zeit, ${whole.wait} s ohne`);
    const [first, second] = new Uint8Array(await getPrivate(`${sound}.mp3`));
    assert.ok(first === 0xff && second >= 0xe0, `${id}: kein MP3-Anfang`);
  }
});

test('Manuel Spezial: Fehlt eine Datei, sagt der Fehler, welche', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }));
  await assert.rejects(getPrivate('fehlt.mp3'), /HTTP 404: fehlt\.mp3/);
});
