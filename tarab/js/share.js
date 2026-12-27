// Song als Link: packt die Spuren in das Fragment einer Adresse und liest sie wieder. Reine Logik ohne DOM.
// Der Browser schickt ein Fragment nie an einen Server; wer den Link hat, hat den Song.
//
// Aufbau: #song=<Fassung><z oder j><Base64url>, z = JSON mit Deflate gepackt, j = nur JSON.
// JSON: [Maqam, [Klänge], [Spuren]], ein Klang ist Art + Kennung („norg“, „hdum“, „czaghrouta“), eine Spur
// [Name, Lautstärke in %, stumm, [Rasterbeginn, bpm] oder 0, Klänge, Abstände, Stärken, Töne, Längen, Gleiten].
// Ein Gleiten ist [Abstand, Ton] und beim Triller zusätzlich die Übergangszeit in Millisekunden.
// Abstände und Längen zählen in kleinen Zeitschritten; gleichartige Zahlen stehen beisammen, das packt sich besser.

import { CLIPS, HITS, INSTRUMENTS } from './samples.js';
import { MAQAMAT } from './theory.js';
import { isTrack } from './studio.js';

const PREFIX = '#song=';
const VERSION = '1';
const MAX_CODE = 8000; // Zeichen; hält den Link klein genug für Messenger
const MAX_TEXT = 300000; // Byte nach dem Entpacken, schützt vor winzigen Links, die riesig werden
const MAX_EVENTS = 8000; // samt Gleiten; drei dichte Minuten haben etwa halb so viele
const MAX_AT_ONCE = 40; // Klänge je Zehntelsekunde; mehr Stimmen hält die Engine ohnehin nicht, ein böser Link legte sonst das Handy lahm
const MAX_TRACKS = 32;
const MAX_NAME = 40;
const TICK = 0.005; // Sekunden
const TICKS_PER_BEAT = 80; // Spuren mit Raster zählen im Takt: ein Sechzehntel sind 20 Schritte, sein Swing genau einer, so wiederholt sich das Muster
const VEL_STEPS = 20;
const KINDS = { n: ['note', INSTRUMENTS], h: ['hit', HITS], c: ['clip', CLIPS] };

const TOO_LONG = 'Dein Song ist zu lang für einen Link. Teile ihn als Tondatei.';
const ONLY_HERE = 'Stimme und eigene Klänge liegen nur auf deinem Handy, ein Link kann sie nicht mitnehmen. Teile den Song als Tondatei.';
const DAMAGED = 'Der Link ist beschädigt oder unvollständig. Lass ihn dir nochmal schicken.';
const NEWER = 'Der Link kommt aus einer neueren Fassung. Lade die App neu und öffne ihn nochmal.';
const OLD_BROWSER = 'Dein Browser ist zu alt für diesen Link. Aktualisiere ihn und öffne den Link nochmal.';

const round = (n, steps = 1e4) => Math.round(n * steps) / steps;
const tickOf = (grid) => (grid ? 60 / grid.bpm / TICKS_PER_BEAT : TICK);

/** Das Fragment einer Adresse, falls ein Song darin steckt. */
export const isSongLink = (hash) => hash.startsWith(PREFIX);

/** Dasselbe aus einem kopierten Text, etwa einer ganzen Nachricht; sonst undefined. */
export const findSongLink = (text) => text.match(new RegExp(`${PREFIX}[\\w-]+`))?.[0];

/**
 * Packt den Song: { fragment, missing }. missing = Namen der Spuren, von denen etwas fehlt, weil Stimme und eigene Klänge
 * nur auf diesem Gerät liegen. Fehler tragen hier wie beim Lesen eine Meldung für die Oberfläche.
 */
export async function packSong(tracks, maqam) {
  const missing = tracks.filter((track) => !track.events.every(soundOf)).map((track) => track.name);
  const kept = keepEvents(tracks, soundOf);
  if (!kept.length) throw new Error(ONLY_HERE);
  if (kept.length > MAX_TRACKS || sizeOf(kept) > MAX_EVENTS) throw new Error(TOO_LONG);
  const sounds = [];
  const packed = kept.map((track) => packTrack(track, sounds));
  const text = new TextEncoder().encode(JSON.stringify([maqam.id, sounds, packed]));
  const code = globalThis.CompressionStream ? `z${toBase64(await pipe(text, new CompressionStream('deflate')))}` : `j${toBase64(text)}`;
  if (code.length > MAX_CODE) throw new Error(TOO_LONG);
  return { fragment: PREFIX + VERSION + code, missing };
}

/** Liest einen Song aus fremder Hand: { tracks, maqam, incomplete }. */
export async function unpackSong(fragment) {
  const [, version, form, code] = /^(\w)(\w)([\w-]+)/.exec(fragment.slice(PREFIX.length)) ?? []; // was ein Messenger dahinter anhängt, zählt nicht
  if (!code || code.length > MAX_CODE) throw new Error(DAMAGED);
  if (version !== VERSION) throw new Error(NEWER);
  if (form === 'z' && !globalThis.DecompressionStream) throw new Error(OLD_BROWSER);
  try {
    const bytes = fromBase64(code);
    const text = new TextDecoder().decode(form === 'z' ? await pipe(bytes, new DecompressionStream('deflate'), MAX_TEXT) : bytes);
    return readSong(JSON.parse(text));
  } catch (cause) {
    throw new Error(DAMAGED, { cause });
  }
}

/* ---------- Spuren ---------- */

/** Kürzel eines Klangs, den jede App kennt; undefined für Stimme und eigene Klänge. */
function soundOf({ type, inst, id }) {
  const kind = Object.keys(KINDS).find((k) => KINDS[k][0] === type);
  return kind && Object.hasOwn(KINDS[kind][1], inst ?? id) ? kind + (inst ?? id) : undefined;
}

/** Nur die Ereignisse, für die keep gilt; Spuren, die dabei leer werden, entfallen. */
const keepEvents = (tracks, keep) => tracks.map((track) => ({ ...track, events: track.events.filter(keep) })).filter((track) => track.events.length);

/** Zahl der Klänge in allen Spuren. Auch ein Gleiten zählt, denn es kann einen neuen Klang starten. */
const sizeOf = (tracks) => tracks.flatMap((track) => track.events).reduce((sum, e) => sum + 1 + (e.glides?.length ?? 0), 0);

function packTrack({ name, volume, muted, grid, events }, sounds) {
  const tick = tickOf(grid);
  const ticks = (seconds) => Math.round(seconds / tick);
  const [kinds, gaps, vels, tones, lengths, glides] = [[], [], [], [], [], []];
  let before = 0;
  for (const event of events) {
    const sound = soundOf(event);
    if (!sounds.includes(sound)) sounds.push(sound);
    kinds.push(sounds.indexOf(sound));
    const at = ticks(event.t - (grid?.start ?? 0));
    gaps.push(at - before);
    before = at;
    if (event.type !== 'clip') vels.push(Math.round(event.vel * VEL_STEPS));
    if (event.type !== 'hit') lengths.push(event.dur == null ? null : ticks(event.dur));
    if (event.type !== 'note') continue;
    tones.push(round(event.midi, 100));
    glides.push(event.glides.length ? event.glides.map(([dt, midi, ease]) => [ticks(dt), round(midi, 100), ...(ease ? [Math.round(ease * 1000)] : [])]) : 0);
  }
  return [name.slice(0, MAX_NAME), Math.round(volume * 100), Number(muted), grid ? [grid.start, grid.bpm] : 0, kinds, gaps, vels, tones, lengths, glides];
}

function readSong([maqamId, sounds, packed]) {
  if (packed.length > MAX_TRACKS) throw new Error('zu viele Spuren');
  const all = packed.map((data, id) => readTrack(data, sounds, id));
  const known = keepEvents(all, soundOf);
  if (!known.length || !known.every(isTrack)) throw new Error('keine gültigen Spuren');
  if (sizeOf(known) > MAX_EVENTS) throw new Error('zu viele Klänge');
  const tracks = thin(known);
  return { tracks, maqam: MAQAMAT.find((m) => m.id === maqamId), incomplete: sizeOf(tracks) < sizeOf(all) };
}

/** Lässt weg, was sich an einer Stelle über MAX_AT_ONCE hinaus staut. */
function thin(tracks) {
  const counts = new Map(); // Zehntelsekunde -> Klänge
  const fits = (t) => {
    const slot = Math.floor(t * 10);
    counts.set(slot, (counts.get(slot) ?? 0) + 1);
    return counts.get(slot) <= MAX_AT_ONCE;
  };
  const kept = keepEvents(tracks, (event) => fits(event.t)); // zuerst die Klänge selbst, sonst verdrängt sie ihr Gleiten
  for (const event of kept.flatMap((track) => track.events)) event.glides &&= event.glides.filter(([dt]) => fits(event.t + dt));
  return kept;
}

function readTrack([name, percent, muted, grid, kinds, gaps, vels, tones, lengths, glides], sounds, id) {
  const [start, bpm] = grid || [0];
  const tick = tickOf(grid && { bpm });
  let at = 0;
  let [v, n, l] = [0, 0, 0]; // Lesestellen: nicht jede Art hat Stärke, Ton und Länge
  const events = kinds.map((kind, i) => {
    at += gaps[i];
    const [type] = KINDS[sounds[kind][0]] ?? [];
    const event = { t: round(Math.max(0, start + at * tick)), type, [type === 'note' ? 'inst' : 'id']: sounds[kind].slice(1) };
    if (type !== 'clip') event.vel = vels[v++] / VEL_STEPS;
    if (type !== 'hit') {
      const length = lengths[l++];
      event.dur = length === null ? null : round(length * tick);
    }
    if (type === 'note') {
      event.glides = (glides[n] || []).map(([dt, midi, ease]) => [round(dt * tick), midi, ...(ease ? [ease / 1000] : [])]);
      event.midi = tones[n++];
    }
    return event;
  });
  return { id, name: name.slice(0, MAX_NAME), volume: percent / 100, muted: Boolean(muted), events, ...(grid && { grid: { start, bpm } }) };
}

/* ---------- Bytes ---------- */

/** Schickt Bytes durch einen Packer oder Entpacker und bricht ab, sobald mehr als limit herauskommt. */
async function pipe(bytes, stream, limit = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = [];
  for (let size = 0; ;) {
    const { done, value } = await reader.read();
    if (done) return new Uint8Array(await new Blob(parts).arrayBuffer());
    parts.push(value);
    size += value.length;
    if (size > limit) {
      reader.cancel().catch(() => { /* der Strom ist ohnehin verworfen */ });
      throw new Error('zu groß');
    }
  }
}

const toBase64 = (bytes) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const fromBase64 = (code) => Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
