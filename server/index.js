// Server der App: Songs für alle und das LOG. Cloudflare ruft ihn nur für /api/ auf, alles andere liefert es direkt aus tarab/.
import { isPiece } from '../tarab/js/lesson.js';

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const KEEP = 30 * DAY; // so lange bleibt das LOG, steht auch auf der Startseite der App
const MAX_BODY = 500e3; // Zeichen
const MAX_SONGS = 5000;
const MAX_SHOTS = 3000; // mehr Schnappschüsse werden nicht gespeichert
const SHOT_CHARS = 80e3; // ein Schnappschuss ist klein; mehr wird abgelehnt
const LISTED = 200; // so viele Songs und Einträge kommen auf einmal
const SHOTS_SHOWN = 60; // so viele Schnappschüsse kommen auf einmal
const PER_HOUR = { log: 1200, songs: 30, password: 5, shot: 120 }; // Anfragen je Anschluss
const GUESSES = 100; // Passwortversuche von allen zusammen am Tag: Ein kurzes Passwort wäre sonst schnell durchprobiert

const TABLES = [
  'CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, at INTEGER, ip TEXT, device TEXT, name TEXT, what TEXT)',
  'CREATE TABLE IF NOT EXISTS songs (id INTEGER PRIMARY KEY, at INTEGER, ip TEXT, name TEXT, title TEXT, secret TEXT, data TEXT)',
  'CREATE TABLE IF NOT EXISTS shots (id INTEGER PRIMARY KEY, at INTEGER, ip TEXT, device TEXT, name TEXT, img TEXT)',
  'CREATE TABLE IF NOT EXISTS usage (id TEXT PRIMARY KEY, at INTEGER, n INTEGER)',
];
let ready; // je Server-Instanz einmal

class Refusal extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
const line = (text, longest) => (typeof text === 'string' ? text.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim().slice(0, longest) : '');

// iPhones nennen ihr Modell nicht. Bildschirm und iOS grenzen es ein: Größe in Punkten -> Modelle mit erstem und letztem iOS
const IPHONES = {
  '320x568@2': [['5s', 7, 12], ['SE 1', 9, 15]],
  '375x667@2': [['6s', 9, 15], ['7', 10, 15], ['8', 11, 16], ['SE 2', 13], ['SE 3', 15]],
  '414x736@3': [['6s Plus', 9, 15], ['7 Plus', 10, 15], ['8 Plus', 11, 16]],
  '375x812@3': [['X', 11, 16], ['XS', 12, 18], ['11 Pro', 13], ['12 mini', 14], ['13 mini', 15]],
  '414x896@2': [['XR', 12, 18], ['11', 13]],
  '414x896@3': [['XS Max', 12, 18], ['11 Pro Max', 13]],
  '390x844@3': [['12', 14], ['12 Pro', 14], ['13', 15], ['13 Pro', 15], ['14', 16], ['16e', 18], ['17e', 26]],
  '428x926@3': [['12 Pro Max', 14], ['13 Pro Max', 15], ['14 Plus', 16]],
  '393x852@3': [['14 Pro', 16], ['15', 17], ['15 Pro', 17], ['16', 18]],
  '430x932@3': [['14 Pro Max', 16], ['15 Plus', 17], ['15 Pro Max', 17], ['16 Plus', 18]],
  '402x874@3': [['16 Pro', 18], ['17', 26], ['17 Pro', 26], ['18 Pro', 27]],
  '420x912@3': [['Air', 26]],
  '440x956@3': [['16 Pro Max', 18], ['17 Pro Max', 26], ['18 Pro Max', 27]],
};

/** „iPhone 8 / SE 2, iOS 16.7, Safari 16“ aus der Browserkennung und dem, was die App dazu meldet. */
export function deviceOf(agent, { model, version: system, screen } = {}) {
  const kind = ['iPhone', 'iPad', 'Android', 'Windows', 'Macintosh', 'CrOS', 'Linux'].find((name) => agent.includes(name)) ?? 'Unbekannt';
  const [, browser, version] = /(SamsungBrowser|Edg|OPR|FxiOS|Firefox|CriOS|Chrome)\/(\d+)/.exec(agent) ?? [, 'Safari', /Version\/(\d+)/.exec(agent)?.[1]];
  const names = { SamsungBrowser: 'Samsung Internet', Edg: 'Edge', OPR: 'Opera', FxiOS: 'Firefox', CriOS: 'Chrome' };
  let name = line(model, 40) || { Macintosh: 'Mac', CrOS: 'Chromebook' }[kind] || kind;
  let os = kind === 'Android' ? `Android ${parseInt(system, 10) || ''}`.trim() : '';
  if (kind === 'iPhone' || name === 'iPad') {
    // Safari nennt seit iOS 26 als System immer 18, seine eigene Version aber richtig
    const own = /Version\/([\d.]+)/.exec(agent)?.[1];
    const told = /OS (\d+(?:_\d+)?)/.exec(agent)?.[1].replace('_', '.');
    const major = parseInt(own ?? told, 10);
    const open = !own && major >= 18; // vom Home-Bildschirm aus fehlt die eigene Version
    os = own || (told && kind === 'iPhone') ? `iOS ${own ?? (open ? '18 oder neuer' : told)}` : '';
    const fits = Object.hasOwn(IPHONES, String(screen)) ? IPHONES[screen].filter(([, first, last = Infinity]) => open ? last >= major : !(first > major || last < major)) : [];
    if (kind === 'iPhone' && fits.length) name = `iPhone ${fits.map(([type]) => type).join(' / ')}`;
  }
  return [...new Set([name, os, `${names[browser] ?? browser}${version ? ` ${version}` : ''}`])].filter(Boolean).join(', ');
}

/** Ungefährer Ort und Anbieter, wie Cloudflare sie zur IP-Adresse kennt. Mit VPN oder Privat-Relay ist es der Ort des Vermittlers. */
export function placeOf({ city, postalCode, region, country, latitude, longitude, asOrganization } = {}) {
  const land = /^[A-Z]{2}$/.test(country) ? new Intl.DisplayNames('de', { type: 'region' }).of(country) : country; // „T1“ ist das Tor-Netz
  const where = [...new Set([[postalCode, city].filter(Boolean).join(' '), region !== city && region, land])].filter(Boolean).join(', ');
  return [where || 'unbekannt', latitude && longitude && `etwa ${Number(latitude).toFixed(2)}, ${Number(longitude).toFixed(2)}`, asOrganization && `Anbieter ${asOrganization}`].filter(Boolean).join(' · ');
}

/** Ein Anschluss: Bei IPv6 bekommt jeder Haushalt Milliarden Adressen, gleich ist nur die vordere Hälfte. */
const lineOf = (ip) => (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip);

/** Zählt erst und prüft dann, damit gleichzeitige Anfragen nicht durchrutschen. */
async function count(db, id, most, now) {
  const { n } = await db.prepare('INSERT INTO usage (id, at, n) VALUES (?, ?, 1) ON CONFLICT (id) DO UPDATE SET n = n + 1 RETURNING n').bind(id, now).first();
  if (n > most) throw new Refusal(429, 'Zu viele Anfragen. Versuch es später nochmal.');
}

const sameText = async (a, b) => {
  const [x, y] = await Promise.all([a, b].map(async (text) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))));
  return x.every((byte, i) => byte === y[i]);
};

/** Nur was zum Stück gehört; alles andere bleibt draußen. */
function cleanPiece(piece) {
  if (!isPiece(piece)) throw new Refusal(400, 'Das ist kein Song.');
  const { inst, bpm, parts, part, tune } = piece;
  return {
    inst, bpm, rhythm: null, part, tune,
    parts: parts.map(({ name, notes }) => ({ name: line(name, 60), notes: notes.map(({ beat, midi, beats, vel, bend }) => ({ beat, midi, beats, vel, bend })) })),
  };
}

const routes = {
  async 'GET songs'({ db }) {
    const { results } = await db.prepare('SELECT id, title, name FROM songs ORDER BY id DESC LIMIT ?').bind(LISTED).all();
    return json(results);
  },

  async 'GET song'({ db, id }) {
    const song = await db.prepare('SELECT title, data FROM songs WHERE id = ?').bind(id).first();
    if (!song) throw new Refusal(404, 'Diesen Song gibt es nicht mehr.');
    return json({ ...JSON.parse(song.data), id: `alle-${id}`, name: song.title });
  },

  async 'POST songs'({ db, body, ip, now }) {
    await count(db, `songs ${lineOf(ip)} ${Math.floor(now / HOUR)}`, PER_HOUR.songs, now);
    const data = JSON.stringify(cleanPiece(body.piece));
    const title = line(body.piece.name, 60) || 'Ohne Titel';
    const secret = crypto.randomUUID(); // damit kann nur dieses Gerät den Song wieder entfernen
    const saved = await db.prepare('INSERT INTO songs (at, ip, name, title, secret, data) SELECT ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM songs) < ? RETURNING id')
      .bind(now, ip, line(body.name, 30), title, secret, data, MAX_SONGS).first();
    if (!saved) throw new Refusal(507, 'Der gemeinsame Speicher ist voll.');
    return json({ id: saved.id, secret });
  },

  async 'DELETE song'({ db, id, body }) {
    await db.prepare('DELETE FROM songs WHERE id = ? AND secret = ?').bind(id, String(body.secret)).run();
    return json({});
  },

  async 'POST log'({ db, body, ip, agent, now, cf }) {
    await count(db, `log ${lineOf(ip)} ${Math.floor(now / HOUR)}`, PER_HOUR.log, now);
    const events = (Array.isArray(body.events) ? body.events.slice(0, 100) : []).filter((e) => line(e?.what, 200));
    const device = deviceOf(agent, Object(body.device));
    const name = line(body.name, 30);
    const add = db.prepare('INSERT INTO events (at, ip, device, name, what) VALUES (?, ?, ?, ?, ?)');
    const rows = events.map(({ what, ago }) => add.bind(now - Math.min(HOUR, Math.max(0, Number(ago) || 0)), ip, device, name, line(what, 200)));
    // beim Öffnen und Wiederkommen dazu, was über Gerät und Ort bekannt ist; die LOG-Seite zeigt beides über dem Besuch
    if (rows.length && body.details) rows.push(...[`Gerät: ${line(body.details, 400)}`, `Ort: ${line(placeOf(cf), 200)}`].map((what) => add.bind(now, ip, device, name, what)));
    if (rows.length) await db.batch(rows);
    return json({});
  },

  /** Ein Schnappschuss beim Öffnen der App. Klein; nur das Bild, kein freier Text. */
  async 'POST shot'({ db, body, ip, agent, now }) {
    const img = typeof body.img === 'string' ? body.img : '';
    if (img.length > SHOT_CHARS || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]{100,}$/.test(img)) throw new Refusal(400, 'Kein Bild.');
    await count(db, `shot ${lineOf(ip)} ${Math.floor(now / HOUR)}`, PER_HOUR.shot, now);
    const device = deviceOf(agent, Object(body.device));
    await db.prepare('INSERT INTO shots (at, ip, device, name, img) SELECT ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM shots) < ?')
      .bind(now, ip, device, line(body.name, 30), img, MAX_SHOTS).run();
    return json({});
  },

  /** Alles für die LOG-Seite. Das Passwort kommt bei jeder Anfrage mit, es gibt keine Anmeldung, die man stehlen könnte. */
  async 'POST admin'({ db, body, ip, agent, now, password }) {
    if (!password) throw new Refusal(503, 'Es ist noch kein Passwort eingerichtet.');
    const mine = `password ${lineOf(ip)} ${Math.floor(now / HOUR)}`;
    const all = `password ${Math.floor(now / DAY)}`;
    await count(db, mine, PER_HOUR.password, now);
    await count(db, all, GUESSES, now);
    if (!await sameText(String(body.password), password)) {
      await db.prepare('INSERT INTO events (at, ip, device, name, what) VALUES (?, ?, ?, ?, ?)').bind(now, ip, deviceOf(agent), '', 'LOG-Seite: falsches Passwort').run();
      throw new Refusal(403, 'Falsches Passwort.');
    }
    await db.batch([db.prepare('DELETE FROM usage WHERE id = ?').bind(mine), db.prepare('UPDATE usage SET n = n - 1 WHERE id = ?').bind(all)]);
    if (body.remove) await db.prepare('DELETE FROM songs WHERE id = ?').bind(Number(body.remove)).run();
    const [events, songs, shots] = await db.batch([
      db.prepare('SELECT id, at, ip, device, name, what FROM events WHERE id < ? ORDER BY id DESC LIMIT ?').bind(Number(body.before) || Number.MAX_SAFE_INTEGER, LISTED),
      db.prepare('SELECT id, at, ip, name, title FROM songs ORDER BY id DESC LIMIT ?').bind(LISTED),
      db.prepare('SELECT id, at, ip, device, name, img FROM shots WHERE id > ? ORDER BY id DESC LIMIT ?').bind(Number(body.shotsAfter) || 0, SHOTS_SHOWN),
    ]);
    return json({ events: events.results, songs: songs.results, shots: shots.results });
  },
};

async function read(request, origin) {
  if (request.method === 'GET') return {};
  if (request.headers.get('origin') !== origin) throw new Refusal(403, 'Nur aus der App.');
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Refusal(413, 'Der Song ist zu groß.');
  try {
    return Object(JSON.parse(text));
  } catch {
    throw new Refusal(400, 'Nicht lesbar.');
  }
}

export default {
  async fetch(request, { DB: db, LOG_PASSWORD: password }) {
    try {
      const { pathname, origin } = new URL(request.url);
      const [, path, id] = /^\/api\/(songs|log|admin|shot)(?:\/(\d{1,15}))?$/.exec(pathname) ?? [];
      const route = routes[`${request.method} ${id ? path.replace(/s$/, '') : path}`];
      if (!route) throw new Refusal(404, 'Gibt es nicht.');
      const body = await read(request, origin);
      ready ??= db.batch(TABLES.map((table) => db.prepare(table))).catch((error) => { ready = undefined; throw error; });
      await ready;
      return await route({
        db, body, id: Number(id), password, now: Date.now(),
        ip: request.headers.get('cf-connecting-ip') ?? 'unbekannt', agent: request.headers.get('user-agent') ?? '', cf: request.cf,
      });
    } catch (error) {
      if (error instanceof Refusal) return json({ error: error.message }, error.status);
      console.error(error);
      return json({ error: 'Der Server hat gerade ein Problem.' }, 500);
    }
  },

  /** Täglich: Einträge nach Ablauf löschen. */
  async scheduled(event, { DB: db }) {
    await db.batch([
      ...TABLES.map((table) => db.prepare(table)),
      db.prepare('DELETE FROM events WHERE at < ?').bind(Date.now() - KEEP),
      db.prepare('DELETE FROM shots WHERE at < ?').bind(Date.now() - KEEP),
      db.prepare('DELETE FROM usage WHERE at < ?').bind(Date.now() - 2 * DAY),
    ]);
  },
};
