// Verbindung zum Server der App (server/index.js): Songs für alle und das LOG. Ohne Server, etwa auf GitHub Pages oder
// ohne Netz, bleibt beides aus und die App läuft wie sonst.
import { loadJson, saveJson } from './storage.js';

const NAME_KEY = 'tarab.name.v1';
const PAUSE = 5000; // so lange sammeln sich Einträge, bevor sie zusammen losgehen
const PATIENCE = 6000;
const LONGEST = 60; // Zeichen einer Beschriftung im LOG

let server = false;
let logging = false; // erst nach dem Start, denn vorher hat niemand den Hinweis gelesen
let device = {}; // Modell, System und Bildschirm, woran der Server das Gerät erkennt
let details; // geht nur beim Öffnen und Wiederkommen mit
let queue = [];
let timer;

async function ask(method, path, body, options) {
  const response = await fetch(`api/${path}`, { method, body: body && JSON.stringify(body), signal: AbortSignal.timeout?.(PATIENCE), ...options });
  if (!response.ok || !response.headers.get('content-type')?.includes('json')) throw Object.assign(new Error(`HTTP ${response.status}: ${path}`), { status: response.status });
  return response.json();
}

export const isOnline = () => server;
export const myName = () => loadJson(NAME_KEY, '', (name) => typeof name === 'string');
export const setMyName = (name) => saveJson(NAME_KEY, name.trim().slice(0, 30));

/** Fragt einmal, ob es den Server gibt. */
export async function connect() {
  try {
    await ask('GET', 'songs');
    server = true;
    device.screen = `${screen.width}x${screen.height}@${devicePixelRatio}`;
    if (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) device.model = 'iPad'; // iPads geben sich als Mac aus
    const { model, platformVersion: version } = await navigator.userAgentData?.getHighEntropyValues?.(['model', 'platformVersion']) ?? {};
    if (model) Object.assign(device, { model, version });
  } catch { /* kein Server oder kein Netz */ }
  return server;
}

/* ---------- Songs für alle ---------- */
export const listSongs = () => ask('GET', 'songs');
export const getSong = (id) => ask('GET', `songs/${id}`);
export const publish = (piece) => ask('POST', 'songs', { piece, name: myName() });
export const withdraw = ({ id, secret }) => ask('DELETE', `songs/${id}`, { secret });

/* ---------- LOG ---------- */
function send() {
  clearTimeout(timer);
  timer = undefined;
  if (!queue.length) return;
  const events = queue.map(({ what, n, at }) => ({ what: n > 1 ? `${what} (${n}-mal)` : what, ago: Date.now() - at }));
  queue = [];
  const body = { name: myName(), device, details, events };
  details = undefined;
  ask('POST', 'log', body, { keepalive: true }) // geht auch noch raus, wenn die App gerade schließt
    .catch((error) => console.warn('LOG nicht angekommen:', error));
}

/** Ein Schnappschuss beim Öffnen, fürs LOG. Geht nur mit Server und nur, wenn die Kamera etwas geliefert hat. */
export function sendShot(img) {
  if (!server || !img) return;
  ask('POST', 'shot', { name: myName(), device, img }, { keepalive: true })
    .catch((error) => console.warn('Schnappschuss nicht angekommen:', error));
}

export function log(what) {
  if (!logging) return;
  const last = queue.at(-1);
  if (last?.what === what) last.n += 1;
  else queue.push({ what, n: 1, at: Date.now() });
  timer ??= setTimeout(send, PAUSE);
}

const labelOf = (el) => (el.getAttribute('aria-label') ?? el.querySelector('b')?.textContent ?? el.textContent).replace(/\s+/g, ' ').trim().slice(0, LONGEST);

/** Was der Browser über das Gerät verrät, in einer Zeile. iPhones nennen weder Netz noch Speicher noch Akku. */
async function readDetails() {
  const { languages, hardwareConcurrency: cores, deviceMemory: memory, connection } = navigator;
  const battery = await navigator.getBattery?.().catch(() => undefined);
  details = [
    `Bildschirm ${screen.width} × ${screen.height} (${devicePixelRatio}×)`, `Sprache ${languages.join(', ')}`, `Zeitzone ${Intl.DateTimeFormat().resolvedOptions().timeZone}`,
    { wifi: 'WLAN', cellular: 'Mobilfunk' }[connection?.type], cores && `${cores} Kerne`, memory && `${memory} GB Speicher`,
    battery && `Akku ${Math.round(battery.level * 100)} %`,
    matchMedia('(display-mode: standalone)').matches ? 'vom Home-Bildschirm geöffnet' : 'im Browser geöffnet',
    document.referrer && `kam von ${new URL(document.referrer).host}`,
  ].filter(Boolean).join(' · ');
}

/** Beginnt das LOG: jeder Knopf außer den Tasten und Trommeln selbst. */
export function startLog(playing) {
  if (!server || logging) return;
  logging = true;
  readDetails();
  log('App geöffnet');
  document.addEventListener('click', ({ target }) => {
    const button = target.closest('button, a:not([href^="#"])'); // Seitenwechsel meldet die App selbst
    if (button && !button.closest(playing) && labelOf(button)) log(`Tippt auf: ${labelOf(button)}`);
  }, true);
  document.addEventListener('visibilitychange', () => {
    log(document.hidden ? 'App verlassen' : 'Wieder in der App');
    if (document.hidden) send();
    else readDetails();
  });
}
