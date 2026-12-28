// Prüft den Server ohne Cloudflare: gleiche SQL-Sprache, hier mit der Datenbank von Node.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

const HOME = 'https://tarab.example';
const PASSWORD = 'nur-im-test';
const PIECE = { id: 'import-1', name: 'Mein Lied', inst: 'oud', bpm: 100, rhythm: null, original: true, geheim: 'x', part: 0, parts: [{ name: 'Oud', notes: [{ beat: 0, midi: 62, beats: 1 }, { beat: 1, midi: 63.5, beats: 1, extra: 1 }] }] };

let server;
let db;
const wrap = (sqlite) => {
  const statement = (sql, values = []) => ({
    bind: (...next) => statement(sql, next),
    first: async () => sqlite.prepare(sql).get(...values) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
    run: async () => sqlite.prepare(sql).run(...values),
  });
  return { prepare: (sql) => statement(sql), batch: async (list) => Promise.all(list.map((s) => s.all())) };
};

async function call(method, path, body, { ip = '1.2.3.4', origin = HOME, cf, agent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) Version/26.1 Mobile/15E148 Safari/604.1', password = PASSWORD } = {}) {
  const headers = { origin, 'cf-connecting-ip': ip, 'user-agent': agent };
  const request = Object.assign(new Request(`${HOME}/api/${path}`, { method, headers, body: body && JSON.stringify(body) }), { cf });
  const response = await server.default.fetch(request, { DB: db, LOG_PASSWORD: password });
  return { status: response.status, data: await response.json() };
}

beforeEach(async () => {
  db = wrap(new DatabaseSync(':memory:'));
  server = await import(`../server/index.js?${Math.random()}`); // jede Prüfung mit frischer Instanz
});

test('Songs: einer lädt hoch, alle sehen ihn, nur er oder das LOG entfernt ihn', async () => {
  const { data: mine } = await call('POST', 'songs', { piece: PIECE, name: 'Ali' });
  assert.deepEqual((await call('GET', 'songs', undefined, { ip: '9.9.9.9' })).data, [{ id: mine.id, title: 'Mein Lied', name: 'Ali' }]);
  const { data: piece } = await call('GET', `songs/${mine.id}`);
  assert.deepEqual(piece.parts[0].notes, [{ beat: 0, midi: 62, beats: 1 }, { beat: 1, midi: 63.5, beats: 1 }]);
  assert.equal(piece.geheim ?? piece.original, undefined);
  await call('DELETE', `songs/${mine.id}`, { secret: 'geraten' });
  assert.equal((await call('GET', 'songs')).data.length, 1);
  await call('DELETE', `songs/${mine.id}`, { secret: mine.secret });
  assert.equal((await call('GET', 'songs')).data.length, 0);
  assert.equal((await call('GET', `songs/${mine.id}`)).status, 404);
});

test('Songs: Kaputtes, Riesiges, Fremdes und Massen werden abgewiesen', async () => {
  assert.equal((await call('POST', 'songs', { piece: { ...PIECE, parts: [] } })).status, 400);
  assert.equal((await call('POST', 'songs', null)).status, 400);
  assert.equal((await call('POST', 'songs', { piece: PIECE, name: 'x'.repeat(600e3) })).status, 413);
  assert.equal((await call('POST', 'songs', { piece: PIECE }, { origin: 'https://fremd.example' })).status, 403);
  assert.equal((await call('GET', 'admin')).status, 404);
  const many = await Promise.all(Array.from({ length: 40 }, () => call('POST', 'songs', { piece: PIECE })));
  assert.ok(many.filter(({ status }) => status === 200).length <= 30);
  assert.ok(many.some(({ status }) => status === 429));
});

test('LOG: zeigt Name, Gerät, IP, Zeit und Aktion, aber nur mit Passwort', async () => {
  const before = Date.now();
  await call('POST', 'log', { name: ' Ali\n<b> ', events: [{ what: 'App geöffnet', ago: 3000 }, { what: '' }, { what: 'Öffnet: Lernen', ago: -5 }] });
  const { data } = await call('POST', 'admin', { password: PASSWORD });
  assert.deepEqual(data.events.map(({ ip, device, name, what }) => [ip, device, name, what]), [
    ['1.2.3.4', 'iPhone, iOS 26.1, Safari 26', 'Ali <b>', 'Öffnet: Lernen'], ['1.2.3.4', 'iPhone, iOS 26.1, Safari 26', 'Ali <b>', 'App geöffnet'],
  ]);
  assert.ok(Math.abs(before - 3000 - data.events[1].at) < 1000);
  assert.deepEqual((await call('POST', 'admin', { password: 'falsch' })).data, { error: 'Falsches Passwort.' });
  assert.equal((await call('POST', 'admin', { password: '' }, { password: '' })).status, 503);
});

test('LOG: Raten wird je Anschluss und insgesamt gesperrt, richtige Eingaben zählen nicht', async () => {
  for (let i = 0; i < 20; i += 1) assert.equal((await call('POST', 'admin', { password: PASSWORD })).status, 200);
  const tries = await Promise.all(Array.from({ length: 12 }, (_, i) => call('POST', 'admin', { password: String(i) }, { ip: `2001:db8:1:2::${i}` })));
  assert.equal(tries.filter(({ status }) => status === 403).length, 5); // dieselbe Leitung, auch mit wechselnder IPv6-Adresse
  assert.equal((await call('POST', 'admin', { password: PASSWORD }, { ip: '2001:db8:1:2::99' })).status, 429);
  for (let i = 0; i < 110; i += 1) await call('POST', 'admin', { password: 'x' }, { ip: `10.0.0.${i}` });
  assert.equal((await call('POST', 'admin', { password: 'x' }, { ip: '10.0.1.1' })).status, 429);
});

test('LOG: nach 30 Tagen ist ein Eintrag weg', async () => {
  await call('POST', 'log', { events: [{ what: 'neu' }, { what: 'alt' }] });
  await db.prepare('UPDATE events SET at = ? WHERE what = ?').bind(Date.now() - 31 * 864e5, 'alt').run();
  await server.default.scheduled({}, { DB: db });
  assert.deepEqual((await call('POST', 'admin', { password: PASSWORD })).data.events.map((e) => e.what), ['neu']);
});

test('Schnappschuss: nur ein echtes kleines Bild, mit Gerät und Name, neue zuerst', async () => {
  const img = (c = 'A') => `data:image/jpeg;base64,${c.repeat(200)}`;
  assert.equal((await call('POST', 'shot', { name: 'Ali', img: img() })).status, 200);
  assert.equal((await call('POST', 'shot', { img: 'kein bild' })).status, 400);
  assert.equal((await call('POST', 'shot', { img: 'data:image/jpeg;base64,AAAA' })).status, 400); // zu kurz
  assert.equal((await call('POST', 'shot', { img: `data:image/jpeg;base64,${'A'.repeat(90e3)}` })).status, 400); // zu groß
  const first = (await call('POST', 'admin', { password: PASSWORD })).data.shots;
  assert.equal(first.length, 1);
  assert.deepEqual([first[0].name, first[0].device, first[0].img], ['Ali', 'iPhone, iOS 26.1, Safari 26', img()]);
  await call('POST', 'shot', { name: 'Sara', img: img('B') });
  const neu = (await call('POST', 'admin', { password: PASSWORD, shotsAfter: first[0].id })).data.shots;
  assert.deepEqual(neu.map((s) => s.name), ['Sara']); // nur der neue, nicht noch einmal alle Bilder
});

test('Schnappschuss: nach 30 Tagen weg', async () => {
  const img = `data:image/jpeg;base64,${'A'.repeat(200)}`;
  await call('POST', 'shot', { name: 'neu', img });
  await call('POST', 'shot', { name: 'alt', img });
  await db.prepare('UPDATE shots SET at = ? WHERE name = ?').bind(Date.now() - 31 * 864e5, 'alt').run();
  await server.default.scheduled({}, { DB: db });
  assert.deepEqual((await call('POST', 'admin', { password: PASSWORD })).data.shots.map((s) => s.name), ['neu']);
});

test('deviceOf: nennt Gerät und Browser lesbar', () => {
  const { deviceOf } = server;
  assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 10; K) Chrome/140.0.0.0 Mobile Safari/537.36', { model: 'SM-S921B', version: '16.0.0' }), 'SM-S921B, Android 16, Chrome 140');
  assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 10; K) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36'), 'Android, Samsung Internet 28');
  assert.equal(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/26.0 Safari/605.1.15'), 'Mac, Safari 26');
  assert.equal(deviceOf(''), 'Unbekannt, Safari');
  const iphone = (os, own) => `Mozilla/5.0 (iPhone; CPU iPhone OS ${os} like Mac OS X) AppleWebKit/605.1.15 ${own ? `Version/${own} ` : ''}Mobile/15E148`;
  assert.equal(deviceOf(iphone('16_7', '16.6'), { screen: '375x667@2' }), 'iPhone 8 / SE 2 / SE 3, iOS 16.6, Safari 16');
  assert.equal(deviceOf(iphone('18_6', '26.1'), { screen: '402x874@3' }), 'iPhone 16 Pro / 17 / 17 Pro, iOS 26.1, Safari 26');
  assert.equal(deviceOf(iphone('18_6'), { screen: '420x912@3' }), 'iPhone Air, iOS 18 oder neuer, Safari');
  assert.equal(deviceOf(iphone('18_6', '26.1'), { screen: 'constructor' }), 'iPhone, iOS 26.1, Safari 26');
  assert.equal(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/26.0 Safari/605.1.15', { model: 'iPad' }), 'iPad, iOS 26.0, Safari 26');
});

test('LOG: beim Öffnen stehen Gerät und ungefährer Ort dabei, sonst nicht', async () => {
  const cf = { city: 'Köln', region: 'Nordrhein-Westfalen', country: 'DE', postalCode: '50667', latitude: '50.93', longitude: '6.95', asOrganization: 'Beispielnetz' };
  await call('POST', 'log', { details: 'Bildschirm 390 × 844\n· Sprache de', events: [{ what: 'App geöffnet' }] }, { cf });
  await call('POST', 'log', { events: [{ what: 'Öffnet: Lernen' }] }, { cf });
  await call('POST', 'log', { details: 'x', events: [{ what: 'App geöffnet' }] }); // ohne Angaben von Cloudflare
  assert.deepEqual((await call('POST', 'admin', { password: PASSWORD })).data.events.map(({ what }) => what).reverse(), [
    'App geöffnet', 'Gerät: Bildschirm 390 × 844 · Sprache de', 'Ort: 50667 Köln, Nordrhein-Westfalen, Deutschland · etwa 50.93, 6.95 · Anbieter Beispielnetz',
    'Öffnet: Lernen', 'App geöffnet', 'Gerät: x', 'Ort: unbekannt',
  ]);
});
