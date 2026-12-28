// Service Worker: Die App startet ohne Netz und wartet mit Netz nur einmal kurz auf den Server.
// - Startseite, Skripte und Stile bilden zusammen einen Stand. Er liegt als ein einziger Eintrag im Speicher, also ganz oder
//   gar nicht, und ein Tab bekommt alles aus dem Stand, mit dem er geöffnet wurde. So mischen sich alte und neue Dateien nie.
// - Jedes Öffnen gleicht den Stand mit dem Server ab. Antwortet der zu langsam, startet der alte und der neue folgt beim
//   nächsten Öffnen.
// - Klänge, Bilder und Schriften kommen aus dem Speicher und werden nach einem Update im Hintergrund erneuert.
// - Filme bleiben beim Browser: Das iPhone holt sie in Teilstücken.
// Abschalten: Datei nicht löschen, sonst behalten Handys den alten Worker. Inhalt ersetzen durch
//   addEventListener('install', () => skipWaiting());
//   addEventListener('activate', (event) => event.waitUntil(registration.unregister()));

const HOME = new URL('./', location.href).href;
const CODE = 'tarab-code'; // die Stände und zu jedem Tab, welchen er benutzt
const MEDIA = 'tarab-medien-'; // ein Speicher je Fassung von samples.js, denn Stimmung und Schleifen dort gelten nur für ihre Klänge
const STAND = `${HOME}stand/`;
const TAB = `${HOME}tab/`;
const SAMPLES = `${HOME}js/samples.js`;
const LINKS = /(?:(?:href|src)="|['"](?=\.))([\w./-]+\.(?:js|css))["']/g; // Verweise in der Startseite und zwischen Skripten
const PATIENCE = 4000; // so lange wartet das Öffnen auf den Server
const SPREAD = 30000; // GitHub Pages gibt allen Dateien einer Veröffentlichung bis auf Sekunden dieselbe Zeit
const ROLLOUT = 15 * 60000; // danach ist eine Veröffentlichung sicher überall angekommen

const tabs = new Map(); // Tab -> Stand, damit nicht jede Datei im Speicher nachsieht
let last; // zuletzt geöffneter Stand; ältere iPhones verraten nicht, welcher Tab daraus wird

/* ---------- Stände ---------- */
async function load(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  const { headers } = response;
  return {
    text: await response.text(), type: headers.get('content-type'),
    changed: Date.parse(headers.get('last-modified')) || 0, github: headers.get('server') === 'GitHub.com',
  };
}

/** Lädt alle Dateien frisch und legt einen neuen Stand an, wenn sich etwas geändert hat. Ergebnis: der aktuelle Stand. */
async function refresh(saved) {
  const early = new Map(Object.keys(saved?.files ?? {}).map((url) => [url, load(url)])); // alle zugleich statt der Reihe nach
  for (const file of early.values()) file.catch(() => { /* zählt nur, wenn die neue Fassung die Datei noch braucht */ });
  const files = {};
  const collect = async (url) => {
    if (url in files) return;
    files[url] = null;
    files[url] = await (early.get(url) ?? load(url));
    await Promise.all([...files[url].text.matchAll(LINKS)].map(([, link]) => collect(new URL(link, url).href)));
  };
  await collect(HOME);

  const times = Object.values(files).map((file) => file.changed);
  const changed = Math.max(...times);
  if (files[HOME].github && changed - Math.min(...times) > SPREAD && Date.now() - changed < ROLLOUT) throw new Error('Update noch unterwegs');

  const same = saved && Object.entries(files).every(([url, { text }]) => text === saved.files[url]?.text);
  if (same && Math.abs(changed - saved.changed) <= SPREAD) return saved;
  const id = same ? saved.id : Math.max(Date.now(), (saved?.id ?? 0) + 1);
  const sounds = saved && files[SAMPLES]?.text === saved.files[SAMPLES]?.text ? saved.sounds : id;
  const stand = { id, changed, sounds, files };
  try {
    await (await caches.open(CODE)).put(STAND + id, new Response(JSON.stringify(stand)));
  } catch (error) {
    console.warn('Stand nicht gespeichert:', error); // voller Speicher: gilt trotzdem für diesen Tab
  }
  return stand;
}

async function read(url) {
  const saved = await (await caches.open(CODE)).match(url);
  return saved?.json().catch(() => undefined);
}

async function newest() {
  const keys = await (await caches.open(CODE)).keys();
  const url = keys.map((key) => key.url).filter((key) => key.startsWith(STAND)).sort().at(-1);
  return url && read(url);
}

async function standOf(tab) {
  if (!tabs.has(tab)) {
    const note = await (await caches.open(CODE)).match(TAB + tab);
    tabs.set(tab, (note && await read(await note.text())) ?? last ?? await newest());
  }
  return tabs.get(tab);
}

/** Löscht Stände und Klänge, die kein offener Tab mehr braucht. Die zwei neuesten Stände bleiben. */
async function tidy(current) {
  const cache = await caches.open(CODE);
  const keys = (await cache.keys()).map(({ url }) => url);
  const stands = keys.filter((url) => url.startsWith(STAND)).sort();
  const needed = new Set(stands.slice(-2));
  for (const url of keys.filter((key) => key.startsWith(TAB))) {
    const tab = url.slice(TAB.length);
    if (tab === current || await clients.get(tab)) needed.add(await (await cache.match(url)).text());
    else await cache.delete(url);
  }
  const media = new Set();
  for (const url of stands) {
    if (needed.has(url)) media.add(MEDIA + (await read(url))?.sounds);
    else await cache.delete(url);
  }
  for (const name of await caches.keys()) if (name.startsWith(MEDIA) && !media.has(name)) await caches.delete(name);
}

/* ---------- Klänge, Bilder, Schriften ---------- */
const isMedia = (url) => url.startsWith(HOME) && !/(?:\/|\.html|\.js|\.css|\.mp4)$/.test(url);
// Cloudflare nennt keine Änderungszeit (changed ist dann 0). Dort bekommt jede Datei beim Speichern einen Vermerk, und
// veraltet ist, was vor dem Stand geladen wurde.
const LOADED = 'x-geladen';
const outdated = ({ headers }, stand) => !(stand.changed
  ? Math.abs(Date.parse(headers.get('last-modified')) - stand.changed) <= SPREAD
  : Number(headers.get(LOADED)) >= stand.id);

async function loadMedia(cache, url, stand) {
  let response = await fetch(url, { cache: stand.changed ? 'default' : 'no-cache' });
  if (stand.changed && outdated(response, stand)) response = await fetch(url, { cache: 'no-cache' }); // kam aus dem Zwischenspeicher des Browsers
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  const kept = stand.changed ? response.clone() : new Response(response.clone().body, { headers: [...response.headers, [LOADED, Date.now()]] });
  await cache.put(url, kept).catch((error) => console.warn('Nicht gespeichert:', error));
  return response;
}

async function media(event, stand) {
  const { url } = event.request;
  const cache = await caches.open(MEDIA + stand.sounds);
  const saved = await cache.match(url);
  if (saved && !outdated(saved, stand)) return saved;
  const fresh = loadMedia(cache, url, stand);
  if (saved) {
    event.waitUntil(fresh.catch(() => { /* beim nächsten Öffnen wieder */ }));
    return saved;
  }
  try {
    return await fresh;
  } catch (error) {
    const older = await caches.match(url); // Netz weg mitten im Update: lieber der alte Klang als keiner
    if (older) return older;
    throw error;
  }
}

/* ---------- Anfragen ---------- */
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const answer = ({ text, type }) => new Response(text, { headers: { 'content-type': type } });

/** Der Stand fürs Öffnen: frisch vom Server oder, wenn der zu lange braucht, der gespeicherte. */
async function currentStand(event) {
  const saved = await newest();
  const update = refresh(saved);
  event.waitUntil(update.then(() => tidy(event.resultingClientId)).catch(() => { /* ohne Netz bleibt alles, wie es ist */ }));
  return saved ? Promise.race([update.catch(() => saved), pause(PATIENCE).then(() => saved)]) : update;
}

async function openApp(event) {
  const tab = event.resultingClientId;
  try {
    const stuck = pause(2 * PATIENCE).then(() => { throw new Error('Speicher oder Netz antwortet nicht'); });
    last = await Promise.race([currentStand(event), stuck]);
    tabs.set(tab, last);
    const note = new Response(STAND + last.id);
    event.waitUntil(caches.open(CODE).then((cache) => cache.put(TAB + tab, note)).catch(() => { /* gilt bis der Worker schläft */ }));
    return answer(last.files[HOME]);
  } catch (error) {
    console.warn('Start am Worker vorbei:', error);
    tabs.set(tab, undefined); // dann auch alle weiteren Dateien dieses Tabs, sonst mischen sie sich
    return fetch(event.request);
  }
}

async function serve(event) {
  const { request } = event;
  const stand = await standOf(event.clientId);
  const file = stand?.files[request.url];
  if (file) return answer(file);
  return stand && isMedia(request.url) ? media(event, stand) : fetch(request);
}

addEventListener('install', (event) => {
  skipWaiting();
  event.waitUntil(newest().then(refresh));
});

addEventListener('fetch', (event) => {
  const { request } = event;
  const [page] = request.url.split(/[?#]/);
  if (request.method !== 'GET' || !page.startsWith(HOME) || page.startsWith(`${HOME}api/`) || page.startsWith(`${HOME}privat/`) || page.endsWith('.mp4') || request.headers.has('range')) return;
  if (request.cache === 'reload' && !request.destination) return; // notfall.js will ausdrücklich das Netz
  if (request.mode !== 'navigate') event.respondWith(serve(event).catch(() => fetch(request)));
  else if (page === HOME || page === `${HOME}index.html`) event.respondWith(openApp(event));
});

// Beim ersten Besuch lief alles noch am Worker vorbei: Die Seite schickt, was sie geladen hat
addEventListener('message', (event) => event.waitUntil((async () => {
  const stand = await newest();
  if (!stand) return;
  const cache = await caches.open(MEDIA + stand.sounds);
  const kept = new Set((await cache.keys()).map(({ url }) => url));
  const missing = event.data.filter((url) => isMedia(url) && !kept.has(url));
  await Promise.all(missing.map((url) => loadMedia(cache, url, stand).catch((error) => console.warn('Fehlt ohne Netz:', error))));
})()));
