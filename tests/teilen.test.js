// Prüft Song-Links und Vorlagen: Hin- und Rückweg, Längen, beschädigte und bösartige Links.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { findSongLink, packSong, unpackSong } from '../tarab/js/share.js';
import { TEMPLATES, buildTemplate } from '../tarab/js/templates.js';
import { INSTRUMENTS } from '../tarab/js/samples.js';
import { MAQAMAT } from '../tarab/js/theory.js';
import { isTrack } from '../tarab/js/studio.js';

const [bayati] = MAQAMAT;
const note = (t, midi, more) => ({ t, type: 'note', inst: 'org', midi, dur: 0.3, vel: 0.8, glides: [], ...more });
const track = (events, more) => ({ id: 1, name: 'Keyboard', inst: 'org', muted: false, volume: 1, events, ...more });
const voice = track([{ t: 0, type: 'voice', id: 'v1', dur: 2, skip: 0, at: 0, length: 2, gain: 1, echo: 0.5, fx: 'stage' }], { name: 'Stimme' });
const SONG = [
  track([
    { t: 0.06, type: 'hit', id: 'dum', vel: 0.94 }, { t: 0.0612, type: 'note', inst: 'bass', midi: 38, dur: 0.216, vel: 0.9, glides: [] },
    { t: 0.1935, type: 'hit', id: 'hihat', vel: 0.5 },
  ], { name: 'Beat', grid: { start: 0.06, bpm: 118 }, volume: 0.85 }),
  track([note(0.501, 63.5, { glides: [[0.1, 65], [0.25, 67.5, 0.006]] }), note(0.5, 55), note(178.3, 72, { dur: 1.5 })], { name: 'Üben „laut“ <b>', muted: true }),
  track([{ t: 1, type: 'clip', id: 'zaghrouta', dur: null }, { t: 3, type: 'clip', id: 'ruf', dur: 0.4 }], { name: 'Klänge' }),
];

const link = (text, form = 'z') => `#song=1${form}${(form === 'z' ? deflateSync(text) : Buffer.from(text)).toString('base64url')}`;
const DAMAGED = /beschädigt/;

test('Link: Song kommt mit allen Spuren an, Zeiten auf wenige Millisekunden genau', async () => {
  const { fragment, missing } = await packSong(SONG, MAQAMAT[2]);
  assert.match(fragment, /^#song=1z[\w-]+$/);
  assert.deepEqual(missing, []);
  const { tracks, maqam, incomplete } = await unpackSong(fragment);
  assert.equal(maqam.id, 'hijaz');
  assert.equal(incomplete, false);
  assert.deepEqual(tracks.map((t) => [t.name, t.volume, t.muted, t.grid]), SONG.map((t) => [t.name, t.volume, t.muted, t.grid]));
  const near = (a, b, tolerance) => assert.ok(a === b || Math.abs(a - b) <= tolerance, `${a} statt ${b}`);
  tracks.forEach((t, i) => t.events.forEach((e, k) => {
    const from = SONG[i].events[k];
    assert.deepEqual([e.type, e.inst, e.id, e.midi], [from.type, from.inst, from.id, from.midi]);
    near(e.t, from.t, 0.004);
    near(e.dur, from.dur, 0.004);
    near(e.vel, from.vel, 0.025);
    assert.equal(e.glides?.length, from.glides?.length);
    e.glides?.forEach(([dt, midi, ease], g) => { assert.equal(ease, from.glides[g][2]); near(dt, from.glides[g][0], 0.004); assert.equal(midi, from.glides[g][1]); });
  }));
  const again = await packSong(tracks, maqam);
  assert.equal(again.fragment, fragment); // weitergeschickt bleibt der Song gleich
});

test('Link: geht auch ohne Packer im Browser, Angehängtes stört nicht', async (t) => {
  const { CompressionStream } = globalThis;
  t.after(() => { globalThis.CompressionStream = CompressionStream; });
  globalThis.CompressionStream = undefined;
  const { fragment } = await packSong(SONG, bayati);
  assert.match(fragment, /^#song=1j/);
  assert.equal((await unpackSong(`${fragment}).`)).tracks.length, 3);
});

test('Link: ohne Entpacker im Browser kommt ein verständlicher Hinweis', async (t) => {
  const { DecompressionStream } = globalThis;
  t.after(() => { globalThis.DecompressionStream = DecompressionStream; });
  globalThis.DecompressionStream = undefined;
  await assert.rejects(unpackSong(link('[]')), /Browser ist zu alt/);
});

test('Link: Stimme und eigene Klänge bleiben auf dem Gerät und werden genannt', async () => {
  const mixed = track([{ t: 0, type: 'clip', id: 'eigen-1', dur: 1 }, { t: 1, type: 'clip', id: 'ruf', dur: 1 }], { name: 'Klänge 2' });
  const { fragment, missing } = await packSong([voice, mixed, SONG[1]], bayati);
  assert.deepEqual(missing, ['Stimme', 'Klänge 2']);
  const { tracks } = await unpackSong(fragment);
  assert.deepEqual(tracks.map((t) => t.events.length), [1, 3]);
  await assert.rejects(packSong([voice], bayati), /nur auf deinem Handy.*Tondatei/);
});

test('Link: übliche Songs bleiben kurz, zu lange verweisen auf die Tondatei', async () => {
  let seed = 7; // fester Zufall, damit die Länge immer gleich ist
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const played = (seconds) => {
    const events = [];
    for (let t = 0; t < seconds; t += 0.15 + random() * 0.35) events.push(note(t, 60 + Math.floor(random() * 14), { dur: 0.05 + random() * 0.4, vel: 0.55 + random() * 0.45 }));
    return track(events);
  };
  const beat = (bars) => {
    const [{ grid, events: [hit] }] = SONG;
    const step = 60 / grid.bpm / 4;
    return track(Array.from({ length: bars * 16 }, (_, i) => ['dum', 'tek', 'hihat', 'clap'].filter((_, k) => i % (k + 1) === 0)
      .map((id) => ({ ...hit, id, t: grid.start + i * step + (random() - 0.5) * 0.005, vel: 0.83 + random() * 0.1 }))).flat(), { grid });
  };
  const minute = (await packSong([beat(30), played(60), played(60)], bayati)).fragment;
  assert.ok(minute.length < 4000, `${minute.length} Zeichen`);
  await assert.rejects(packSong(Array.from({ length: 6 }, () => played(180)), bayati), /zu lang.*Tondatei/);
  await assert.rejects(packSong(Array.from({ length: 40 }, () => SONG[1]), bayati), /zu lang/);
});

test('Link: beschädigt, abgeschnitten, leer oder aus der Zukunft gibt eine Meldung statt eines Absturzes', async () => {
  const { fragment } = await packSong(SONG, bayati);
  const broken = ['#song=', '#song=1', '#song=1z', '#song=1zAAAA', '#song=1q@@', fragment.slice(0, -9), fragment.slice(0, 40), `${fragment.slice(0, 30)}AAAA${fragment.slice(34)}`,
    `#song=1z${'A'.repeat(9000)}`, `${fragment}AAAA`, link('kein json'), link('kein json', 'j'), link('"'), link('null'), link('42'), link('{}'), link('[]'), link('["bayati",[],[]]')];
  for (const bad of broken) await assert.rejects(unpackSong(bad), DAMAGED, bad.slice(0, 60));
  await assert.rejects(unpackSong(fragment.replace('=1', '=2')), /neueren Fassung/);
});

test('Link: Kompressionsbombe wird beim Entpacken abgebrochen', async () => {
  const bomb = link(' '.repeat(5e6));
  assert.ok(bomb.length < 8000);
  await assert.rejects(unpackSong(bomb), (error) => DAMAGED.test(error.message) && error.cause.message === 'zu groß');
});

test('Link: bösartige Inhalte werden verworfen', async () => {
  const data = (change = {}, sounds = ['norg']) => {
    const fields = { name: 'x', percent: 100, muted: 0, grid: 0, kinds: [0], gaps: [0], vels: [16], tones: [60], lengths: [50], glides: [0], ...change };
    return link(JSON.stringify(['bayati', sounds, [Object.values(fields)]]));
  };
  assert.equal((await unpackSong(data())).tracks.length, 1);
  const bad = [
    { name: null }, { name: ['x'] }, { name: { length: 1 } }, { percent: 999 }, { percent: '"><img src=x onerror=alert(1)>' }, { grid: 5 }, { grid: [0, 0] }, { grid: [0, 1e9] }, { grid: [0, '118'] }, { grid: [1e300, 118], gaps: [-1e302] },
    { kinds: null }, { kinds: { length: 1e9 } }, { kinds: [7] }, { kinds: ['constructor'] }, { kinds: ['__proto__'] },
    { gaps: [] }, { gaps: [1e9] }, { gaps: [null, {}], kinds: [0, 0] }, { vels: [] }, { vels: [9999] }, { tones: [] }, { tones: [5000] }, { tones: [[60]] }, { lengths: [] }, { lengths: [null] }, { lengths: [-5] },
    { glides: [{ length: 1e9 }] }, { glides: [[null]] }, { glides: [[[0, 1e9]]] }, { glides: [[[1e9, 60]]] }, { glides: ['xx'] },
    { kinds: Array(9000).fill(0), gaps: Array(9000).fill(0), vels: Array(9000).fill(16), tones: Array(9000).fill(60), lengths: Array(9000).fill(9), glides: Array(9000).fill(0) },
    { glides: [Array(9000).fill([0, 90])] },
  ];
  for (const change of bad) await assert.rejects(unpackSong(data(change)), DAMAGED, JSON.stringify(change).slice(0, 80));
  for (const sound of ['nconstructor', 'n__proto__', 'htoString', 'cvalueOf', 'xorg', 'n', '', null, 7, ['n', 'org']]) await assert.rejects(unpackSong(data({}, [sound])), DAMAGED, String(sound));
  await assert.rejects(unpackSong(link(JSON.stringify(['bayati', ['norg'], Array(1000).fill([])]))), DAMAGED);
  const long = await unpackSong(data({ name: 'x'.repeat(5000) }));
  assert.equal(long.tracks[0].name.length, 40);
});

test('Link: gestaute Klänge werden ausgedünnt, damit das Handy nicht stehen bleibt', async () => {
  const many = (n, v) => Array(n).fill(v);
  const { tracks, incomplete } = await unpackSong(link(JSON.stringify(['bayati', ['norg'], [
    ['Flut', 100, 0, 0, many(3000, 0), many(3000, 0), many(3000, 16), many(3000, 60), many(3000, 50), many(3000, 0)],
    ['Später', 100, 0, 0, [0], [2000], [16], [60], [500], [many(3000, [0, 90])]],
  ]])));
  assert.deepEqual(tracks.map((t) => t.events.length), [40, 1]);
  assert.equal(tracks[1].events[0].glides.length, 39);
  assert.equal(incomplete, true);
});

test('Link: unbekannte Instrumente werden übersprungen, der Rest erklingt', async () => {
  const song = (kinds) => link(JSON.stringify(['gibtsnicht', ['norg', 'nflugelhorn', 'hneu'], [['x', 100, 0, 0, kinds, [0, 10, 10], [16, 16, 16], [60, 62, 64], [50, 50, 50], [0, 0, 0]]]]));
  const { tracks, maqam, incomplete } = await unpackSong(song([1, 0, 2]));
  assert.deepEqual(tracks[0].events.map((e) => [e.inst, e.midi, e.t]), [['org', 62, 0.05]]);
  assert.equal(maqam, undefined);
  assert.equal(incomplete, true);
  await assert.rejects(unpackSong(song([1, 1, 2])), DAMAGED);
});

test('Vorlagen: volle Takte, gemeinsamer Schluss, 16 Sekunden bis zwei Minuten, gültige Spuren in der Lage der Instrumente', async () => {
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, TEMPLATES.length);
  for (const template of TEMPLATES) {
    for (const { inst, name, form, octave, volume, ...motifs } of template.lines) {
      const where = `${template.id}: ${name ?? inst}`;
      assert.equal(form.length, template.beat.length, where);
      assert.deepEqual([...new Set(form.replaceAll('-', ''))].sort(), Object.keys(motifs).sort(), where);
      for (const [letter, run] of Object.entries(motifs)) {
        let length = 1; // ohne Angabe gilt die vorige Länge, auch über den Taktstrich
        const bars = run.split('|').map((bar) => bar.trim().split(/\s+/).reduce((sum, token) => sum + (length = Number(token.split('/')[1] ?? length)), 0));
        assert.deepEqual(bars, bars.length === 1 ? [8] : [4, 4], `${where} ${letter}`);
      }
    }
    const { tracks, maqam, rhythm } = buildTemplate(template);
    const last = (template.beat.length * 8 * 60) / rhythm.bpm;
    assert.ok(last >= 16 && last <= 120, `${template.id}: ${last} s`);
    assert.equal(maqam.id, template.maqam);
    for (const [i, t] of tracks.entries()) {
      assert.ok(isTrack({ id: i, muted: false, volume: 1, ...t }), `${template.id}: ${t.name}`);
      for (const { inst, midi } of t.events.filter((e) => e.type === 'note')) {
        const recorded = INSTRUMENTS[inst].zones.map((z) => z.midi);
        assert.ok(midi > Math.min(...recorded) - 3 && midi < Math.max(...recorded) + 3, `${template.id}: ${t.name} ${midi}`);
      }
    }
    const { fragment, missing } = await packSong(tracks.map((t) => ({ muted: false, volume: 1, ...t })), maqam);
    assert.ok(fragment.length < 4000 && !missing.length, `${template.id}: ${fragment.length} Zeichen`); // nur Klänge, die jede App kennt
  }
});

test('findet den Song-Link in einer kopierten Nachricht', async () => {
  const { fragment } = await packSong([track([note(0, 62)])], bayati);
  assert.equal(findSongLink(`Hör mal: https://schaakm-del.github.io/tarab/${fragment} Yalla!`), fragment);
  assert.equal(findSongLink('nur Text'), undefined);
  assert.equal(findSongLink(''), undefined);
});
