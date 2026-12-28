// Prüft den Service Worker ohne Browser: Stände sind vollständig, mischen sich nie, und Klänge passen zu ihrer Fassung.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const APP = new URL('../tarab/', import.meta.url);
const HOME = 'https://beispiel.test/tarab/';
const DAY = 86400000;
const source = readFileSync(new URL('sw.js', APP), 'utf8');

/** Speicher des Handys: überlebt den Worker. */
function createCaches() {
  const stores = new Map();
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const entries = stores.get(name);
    return {
      match: async (url) => entries.get(url)?.clone(),
      put: async (url, response) => { entries.set(url, response); },
      keys: async () => [...entries.keys()].map((url) => ({ url })),
      delete: async (url) => entries.delete(url),
    };
  };
  return {
    open, keys: async () => [...stores.keys()], delete: async (name) => stores.delete(name),
    match: async (url) => [...stores.values()].find((entries) => entries.has(url))?.get(url).clone(),
  };
}

/** Kleine Seite in Fassung v; jede Datei nennt ihre Fassung. */
const site = (v, samples = v) => {
  const changed = Date.now() - (100 - v) * DAY;
  const file = (text) => ({ text: `${text}//${v}`, changed });
  return {
    '': file('<link rel="stylesheet" href="stil.css"><script type="module" src="js/app.js"></script>'),
    'stil.css': file(''), 'js/app.js': file("import './samples.js'; new URL('./worklet.js', import.meta.url);"),
    'js/samples.js': { text: `//${samples}`, changed }, 'js/worklet.js': file(''), 'klang/dum.mp3': file(''),
  };
};

function createWorker(caches, server) {
  const handlers = {};
  const timers = [];
  const openTabs = new Set();
  const asked = [];
  runInNewContext(source, {
    caches, URL, Response, location: new URL('sw.js', HOME), console: { warn() {} }, skipWaiting() {},
    addEventListener: (type, handler) => { handlers[type] = handler; },
    setTimeout: (done, ms) => timers.push({ done, ms }),
    clients: { get: async (id) => (openTabs.has(id) ? { id } : undefined) },
    fetch: async (request) => {
      const url = request.url ?? request;
      asked.push(url.slice(HOME.length));
      const found = await server.files?.[url.slice(HOME.length)];
      if (!server.files) throw new TypeError('kein Netz');
      if (!found) return new Response('', { status: 404 });
      const github = { server: 'GitHub.com', 'last-modified': new Date(found.changed).toUTCString() };
      return new Response(found.text, { headers: { ...(!server.timeless && github), 'content-type': 'text/plain' } });
    },
  });
  const send = async (type, event) => {
    const pending = [];
    let answer;
    handlers[type]({ ...event, waitUntil: (work) => pending.push(work), respondWith: (response) => { answer = response; } });
    const response = await answer;
    const finished = (async () => { for (const work of pending) await work; })();
    return { text: await response?.text(), finished };
  };
  const request = (path, extra) => ({ url: HOME + path, method: 'GET', mode: 'cors', destination: 'script', headers: new Headers(), ...extra });
  const visit = async (tab, path = '') => {
    openTabs.add(tab);
    return send('fetch', { request: request(path, { mode: 'navigate' }), resultingClientId: tab });
  };
  const get = async (tab, path, extra) => (await send('fetch', { request: request(path, extra), clientId: tab })).text;
  return {
    asked, visit, get, openTabs, timers,
    install: async () => (await send('install', {})).finished,
    message: async (data) => (await send('message', { data })).finished,
    /** Öffnet die App und liefert die Fassungen aller Dateien. */
    versions: async (tab) => {
      const page = await visit(tab);
      await page.finished;
      const rest = await Promise.all(['stil.css', 'js/app.js', 'js/worklet.js'].map((path) => get(tab, path)));
      return [page.text, ...rest].map((text) => Number(text.split('//').at(-1)));
    },
  };
}
const all = (v) => [v, v, v, v];

test('Worker: ein Stand enthält jede Skript- und Stildatei der App', async () => {
  const names = readdirSync(APP, { recursive: true }).map((name) => name.replaceAll('\\', '/')).filter((name) => /\.(js|css)$/.test(name) && name !== 'sw.js' && !name.startsWith('log/')); // log/ ist eine eigene Seite und braucht immer Netz
  const files = Object.fromEntries(names.map((name) => [name, { text: readFileSync(new URL(name, APP), 'utf8'), changed: 0 }]));
  files[''] = { text: readFileSync(new URL('index.html', APP), 'utf8'), changed: 0 };
  const caches = createCaches();
  await createWorker(caches, { files }).install(); // scheitert, wenn ein Verweis ins Leere zeigt
  const code = await caches.open('tarab-code');
  const [{ url }] = await code.keys();
  const stand = await (await code.match(url)).json();
  assert.deepEqual(Object.keys(stand.files).sort(), Object.keys(files).map((name) => HOME + name).sort());
});

test('Worker: startet ohne Netz und zeigt ein Update beim nächsten Öffnen', async () => {
  const server = { files: site(1) };
  const worker = createWorker(createCaches(), server);
  await worker.install();
  server.files = null;
  assert.deepEqual(await worker.versions('a'), all(1));
  server.files = site(2);
  assert.deepEqual(await worker.versions('b'), all(2));
  assert.equal((await worker.visit('c', 'index.html?x=1#drums')).text, site(2)[''].text);
});

test('Worker: ein offener Tab behält seinen Stand, auch wenn der Worker zwischendurch schläft', async () => {
  const server = { files: site(1) };
  const caches = createCaches();
  let worker = createWorker(caches, server);
  await worker.install();
  await worker.versions('alt');
  for (const v of [2, 3, 4]) {
    server.files = site(v);
    await worker.versions(`neu${v}`);
    await worker.get(`neu${v}`, 'klang/dum.mp3');
  }
  worker = createWorker(caches, server); // wieder aufgewacht, weiß nichts mehr
  assert.match(await worker.get('alt', 'js/worklet.js'), /\/\/1$/);
  assert.match(await worker.get('neu3', 'js/worklet.js'), /\/\/3$/);

  worker = createWorker(caches, server); // alle Tabs geschlossen
  await worker.versions('neu');
  const stands = (await (await caches.open('tarab-code')).keys()).filter(({ url }) => url.includes('/stand/'));
  assert.equal(stands.length, 2);
  assert.equal((await caches.keys()).length, 3); // Stände und die Klänge der letzten zwei Fassungen
});

test('Worker: unvollständige, gemischte und zu langsame Updates ändern nichts am alten Stand', async () => {
  const server = { files: site(1) };
  const worker = createWorker(createCaches(), server);
  await worker.install();

  const broken = site(2);
  delete broken['js/worklet.js'];
  server.files = broken;
  assert.deepEqual(await worker.versions('a'), all(1));

  const now = Object.fromEntries(Object.entries(site(2)).map(([name, file]) => [name, { ...file, changed: Date.now() }]));
  server.files = { ...now, 'js/app.js': site(1)['js/app.js'] }; // Veröffentlichung noch nicht überall angekommen
  assert.deepEqual(await worker.versions('b'), all(1));

  const next = Object.fromEntries(Object.entries(site(3)).map(([name, file]) => [name, { ...file, changed: Date.now() }]));
  for (const [files, tab, before] of [[now, 'c', 1], [next, undefined, 2]]) { // ältere iPhones nennen den neuen Tab nicht
    let arrive;
    server.files = { ...files, 'stil.css': new Promise((resolve) => { arrive = resolve; }) };
    worker.timers.length = 0;
    const opening = worker.visit(tab);
    while (worker.timers.length < 2) await new Promise(setImmediate);
    worker.timers.filter(({ ms }) => ms === 4000).forEach(({ done }) => done());
    const page = await opening;
    arrive(files['stil.css']);
    await page.finished;
    assert.equal(page.text, site(before)[''].text);
    assert.equal(await worker.get(tab ?? 'unbekannt', 'js/app.js'), site(before)['js/app.js'].text); // obwohl der neue Stand inzwischen da ist
  }
  assert.deepEqual(await worker.versions('d'), all(3));
});

test('Worker: Klänge sofort aus dem Speicher, nach neuer samples.js zuerst frisch, ohne Netz lieber alt als gar nicht', async () => {
  const server = { files: site(1) };
  const worker = createWorker(createCaches(), server);
  await worker.install();
  await worker.message([`${HOME}klang/dum.mp3`, `${HOME}bilder/tee.mp4`, `${HOME}js/app.js`, 'https://fremd.test/x.mp3']);
  const sound = async (tab) => {
    await (await worker.visit(tab)).finished;
    worker.asked.length = 0;
    const text = await worker.get(tab, 'klang/dum.mp3', { destination: '' });
    await new Promise(setImmediate);
    return [text.slice(2), worker.asked.length > 0];
  };
  assert.deepEqual(await sound('a'), ['1', false]);
  server.files = site(2, 1);
  assert.deepEqual(await sound('b'), ['1', true]); // spielt sofort, erneuert im Hintergrund
  assert.deepEqual(await sound('c'), ['2', false]);
  server.files = { ...site(3), 'klang/dum.mp3': undefined };
  assert.equal((await sound('d'))[0], '2');
  server.files = site(3);
  assert.deepEqual(await sound('e'), ['3', true]);
});

test('Worker: auf Servern ohne Änderungszeit kommen Klänge aus dem Speicher und werden nach einem Update einmal erneuert', async () => {
  const server = { files: site(1), timeless: true };
  const worker = createWorker(createCaches(), server);
  await worker.install();
  await worker.versions('a');
  const fetched = () => worker.asked.filter((url) => url === 'klang/dum.mp3').length;
  assert.equal(await worker.get('a', 'klang/dum.mp3'), '//1');
  assert.equal(await worker.get('a', 'klang/dum.mp3'), '//1');
  assert.equal(fetched(), 1);
  await new Promise((done) => { setTimeout(done, 5); });
  server.files = site(2, 1); // neue Fassung, samples.js unverändert
  await worker.versions('b');
  assert.equal(await worker.get('b', 'klang/dum.mp3'), '//1'); // sofort der alte, der neue kommt im Hintergrund
  await new Promise((done) => { setTimeout(done, 5); });
  assert.equal(await worker.get('b', 'klang/dum.mp3'), '//2');
  assert.equal(fetched(), 2);
});

test('Worker: Anfragen an den Server der App gehen immer ins Netz', async () => {
  const worker = createWorker(createCaches(), { files: site(1) });
  await worker.install();
  await worker.versions('a');
  assert.equal(await worker.get('a', 'api/songs'), undefined);
});

test('Worker: Filme, Teilstücke und das Nachladen aus notfall.js gehen am Worker vorbei', async () => {
  const worker = createWorker(createCaches(), { files: site(1) });
  await worker.install();
  await worker.visit('a');
  assert.equal(await worker.get('a', 'bilder/tee.mp4'), undefined);
  assert.equal(await worker.get('a', 'klang/dum.mp3', { headers: new Headers({ range: 'bytes=0-1' }) }), undefined);
  assert.equal(await worker.get('a', 'js/app.js', { cache: 'reload', destination: '' }), undefined);
  assert.ok(await worker.get('a', 'js/app.js', { cache: 'reload' })); // Neuladen im Browser bleibt beim Stand
});

test('Worker: klemmt der Speicher, lädt der ganze Tab aus dem Netz', async () => {
  const stuck = { ...createCaches(), open: () => new Promise(() => {}) };
  const worker = createWorker(stuck, { files: site(1) });
  const opening = worker.visit('a');
  worker.timers.forEach(({ done }) => done());
  assert.match((await opening).text, /\/\/1$/);
  assert.match(await worker.get('a', 'js/app.js'), /\/\/1$/);
});
