// Start im Projektordner: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fit, phrases, pieceFromTrack, settle } from '../tarab/js/lesson.js';

const line = (heights, dur = 0.25, from = 0) => heights.map((midi, i) => ({ beat: from + i * dur, midi, beats: dur }));
const heights = (notes) => notes.map(({ midi }) => midi);

test('settle: verwechselte Oktaven rücken zurecht', () => {
  assert.deepEqual(heights(settle(line([57, 59, 60, 72, 74, 60, 59, 57, 45, 57, 59]), 1)), [57, 59, 60, 60, 62, 60, 59, 57, 57, 57, 59]);
});

test('settle: ein Vorspiel weit über dem Gesang kommt in dessen Lage, jeder Ton bleibt derselbe', () => {
  const solo = [86, 89, 87, 86, 86, 87, 89, 86];
  const all = settle([...line(solo), ...line(Array.from({ length: 40 }, (_, i) => [50, 52, 53, 55][i % 4]), 0.25, 4)], 1);
  assert.deepEqual(heights(all.slice(0, 8)), solo.map((midi) => midi - 36));
  assert.deepEqual(heights(all.slice(8, 12)), [50, 52, 53, 55]);
});

test('settle: was wirklich gesungen wird, bleibt: weiter Umfang, Sprung um eine Oktave auf einen langen Ton', () => {
  const wide = [50, 53, 57, 60, 64, 67, 64, 60, 57, 53, 50];
  assert.deepEqual(heights(settle(line(wide), 1)), wide);
  const leap = [{ beat: 0, midi: 55, beats: 2 }, { beat: 2, midi: 67, beats: 2.5 }, { beat: 4.5, midi: 65, beats: 1 }, { beat: 5.5, midi: 55, beats: 2 }];
  assert.deepEqual(settle(leap, 1), leap);
  assert.deepEqual(settle([], 1), []);
});

test('pieceFromTrack: legt nur Melodien aus Aufnahmen neu, selbst Gespieltes bleibt', () => {
  const events = [57, 59, 72, 60, 59, 57].map((midi, i) => ({ t: i * 0.25, type: 'note', inst: 'ney', midi, dur: 0.25, vel: 0.8 }));
  assert.deepEqual(heights(pieceFromTrack({ id: 1, name: 'x', inst: 'ney', events }).parts[0].notes), [57, 59, 72, 60, 59, 57]);
  const sung = events.map((event) => ({ ...event, bend: [[0, 0]] }));
  assert.deepEqual(heights(pieceFromTrack({ id: 1, name: 'x', inst: 'ney', events: sung }).parts[0].notes), [57, 59, 60, 60, 59, 57]);
});

test('Zuhören: auf wenigen Tasten klingt die Melodie trotzdem in ihrer wahren Lage', () => {
  const notes = line([50, 57, 64, 71, 74, 71, 64, 57, 50]);
  const shown = fit(notes, 8).notes;
  assert.ok(shown.some((note, i) => note.midi !== notes[i].midi));
  assert.deepEqual(phrases(shown, 'ney').map(({ midi }) => midi), heights(notes));
});
