// Töne hereinholen: Tondatei vom Handy lesen oder übers Mikrofon mithören. Gemeinsam für eigene Boards und den Lernmodus.
import { findMelody } from '../melody.js';
import { openMic, micProblem } from '../recorder.js';
import { toMono } from '../own-boards.js';
import { measureTake } from '../voice.js';
import { openBusy } from './busy.js';
import { $ } from './dom.js';

const MAX_FILE = 40e6; // Byte
const MAX_VIDEO = 200e6; // Byte; das Bild macht fast alles davon aus, gebraucht wird nur der Ton
const MAX_LENGTH = 20 * 60; // Sekunden; entpackt belegt Ton ein Vielfaches der Datei, 20 Minuten in Stereo sind schon rund 460 MB
const SURELY_SHORT = 5e6; // Byte; so klein ist auch schlecht aufgelöster Ton kaum länger, das Nachsehen lohnt nicht
const HEAD_TIMEOUT = 3000;

/** Kürzt einen Namen, möglichst zwischen zwei Wörtern. */
export const shorten = (name, longest) => (name.length > longest ? name.slice(0, longest + 1).replace(/\s+\S*$/, '').slice(0, longest) : name);

/** Lesbarer Name aus einem Dateinamen. */
export const titleOf = (file, longest) => shorten(file.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').trim(), longest);

const isVideo = (file) => file.type.startsWith('video/');

/** Spieldauer in Sekunden, ohne die Datei zu entpacken; NaN, wenn der Browser sie nicht nennt. */
async function lengthOf(file) {
  const audio = new Audio();
  const link = URL.createObjectURL(file);
  await new Promise((resolve) => {
    audio.onloadedmetadata = audio.onerror = resolve;
    setTimeout(resolve, HEAD_TIMEOUT); // manche iPhones laden ohne Antippen nichts vor
    Object.assign(audio, { preload: 'metadata', src: link });
  });
  const { duration } = audio;
  audio.removeAttribute('src');
  URL.revokeObjectURL(link);
  return duration;
}

/** Der Ton einer Tondatei oder eines Videos als eine Spur: { samples, rate }. Fehler tragen eine Meldung für den Nutzer. */
export async function readSound({ ctx, toast }, file) {
  const most = isVideo(file) ? MAX_VIDEO : MAX_FILE;
  if (file.size > most) throw new Error(`Die Datei ist zu groß. Höchstens ${most / 1e6} MB.`);
  const slow = setTimeout(toast, 300, 'Einen Moment, die Datei wird gelesen …');
  try {
    const length = file.size > SURELY_SHORT ? await lengthOf(file) : 0;
    if (length > MAX_LENGTH && length < Infinity) throw new Error('Die Aufnahme ist zu lang. Höchstens 20 Minuten.');
    return await decode(ctx, file);
  } finally {
    clearTimeout(slow);
  }
}
async function decode(ctx, file) {
  try {
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    return { samples: toMono(buffer), rate: buffer.sampleRate };
  } catch (cause) {
    throw new Error(isVideo(file) ? 'In diesem Video findet dein Browser keinen Ton.' : 'Diese Datei kann dein Browser nicht abspielen. Nimm MP3, M4A oder WAV.', { cause });
  }
}

/** Sucht im Wartefenster die Melodie und gibt sie an use({ notes, tune }) weiter. Ergebnis: das von use, nach Abbruch oder Fehler undefined. */
export async function withMelody({ toast }, samples, rate, use) {
  const { signal, progress } = openBusy('Die Melodie wird gesucht …');
  try {
    return await use(await findMelody(samples, rate, (share) => { signal.throwIfAborted(); progress(share); }));
  } catch (error) {
    if (signal.aborted) return undefined;
    console.error('Notensuche gescheitert:', error);
    toast('Das Suchen hat nicht geklappt. Prüf dein Internet und versuch es nochmal.');
    return undefined;
  } finally {
    if (!signal.aborted) $('busy').close(); // abgebrochen ist es schon zu, und inzwischen kann ein anderes offen sein
  }
}

/**
 * Aufnahme übers Mikrofon, höchstens longest Sekunden. onChange meldet Beginn und Ende, onOpen, dass das Mikrofon läuft, onSound(samples, rate) bekommt
 * das Gehörte ohne Stille am Rand. headphones wie bei openMic: true lässt das Signal unbearbeitet.
 */
export function initTake(app, { longest, headphones, onChange, onOpen = () => {}, onSound }) {
  let take; // laufende Aufnahme: { mic, timer }, solange das Mikrofon öffnet: {}
  let ending; // gestoppte Aufnahme, deren letzte Töne noch kommen

  async function start() {
    app.beat.stop();
    app.studio.stop();
    const mine = take = {};
    onChange();
    try {
      const mic = await openMic(app.ctx, { headphones, onLost: () => stop() });
      if (take !== mine) { mic.release(); return; } // inzwischen weggetippt
      mine.mic = mic;
      mine.timer = setTimeout(stop, longest * 1000);
      onOpen();
    } catch (error) {
      console.warn('Mikrofon:', error);
      if (take !== mine) return;
      take = undefined;
      onChange();
      app.toast(micProblem(error));
    }
  }

  async function stop({ discard = false } = {}) {
    if (discard) ending = undefined;
    if (!take) return;
    const { mic, timer } = take;
    clearTimeout(timer);
    take = undefined;
    onChange();
    if (!mic || discard) { mic?.release(); return; }
    ending = mic;
    const { samples, rate } = await mic.stop();
    if (ending !== mic) return; // inzwischen weggetippt
    ending = undefined;
    const heard = measureTake(samples, rate);
    if (!heard) { app.toast('Es war nichts zu hören. Geh näher ans Mikrofon.'); return; }
    onSound(samples.slice(heard.start, heard.end), rate);
  }

  return {
    toggle() {
      if (take) stop();
      else if (!ending) start(); // ein Doppeltipp auf Stopp soll keine neue Aufnahme beginnen
    },
    cancel: () => stop({ discard: true }),
    running: () => Boolean(take),
  };
}
