// Töne hereinholen: Tondatei vom Handy lesen oder übers Mikrofon mithören. Gemeinsam für eigene Boards und den Lernmodus.
import { openMic, micProblem } from '../recorder.js';
import { toMono } from '../own-boards.js';
import { measureTake } from '../voice.js';

const MAX_FILE = 40e6; // Byte

/** Lesbarer Name aus einem Dateinamen. */
export const titleOf = (file, longest) => file.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, longest);

/** Tondatei als eine Spur: { samples, rate }. Fehler tragen eine Meldung für den Nutzer. */
export async function readSound(ctx, file) {
  if (file.size > MAX_FILE) throw new Error('Die Datei ist zu groß. Höchstens 40 MB.');
  try {
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    return { samples: toMono(buffer), rate: buffer.sampleRate };
  } catch (cause) {
    throw new Error('Diese Datei kann dein Browser nicht abspielen. Nimm MP3, M4A oder WAV.', { cause });
  }
}

/**
 * Aufnahme übers Mikrofon, höchstens longest Sekunden. onChange meldet Beginn und Ende, onSound(samples, rate) bekommt
 * das Gehörte ohne Stille am Rand. headphones wie bei openMic: true lässt das Signal unbearbeitet.
 */
export function initTake(app, { longest, headphones, onChange, onSound }) {
  let take; // laufende Aufnahme: { mic, timer }, solange das Mikrofon öffnet: {}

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
    } catch (error) {
      console.warn('Mikrofon:', error);
      if (take !== mine) return;
      take = undefined;
      onChange();
      app.toast(micProblem(error));
    }
  }

  async function stop({ discard = false } = {}) {
    if (!take) return;
    const { mic, timer } = take;
    clearTimeout(timer);
    take = undefined;
    onChange();
    if (!mic || discard) { mic?.release(); return; }
    const { samples, rate } = await mic.stop();
    const heard = measureTake(samples, rate);
    if (!heard) { app.toast('Es war nichts zu hören. Geh näher ans Mikrofon.'); return; }
    onSound(samples.slice(heard.start, heard.end), rate);
  }

  return {
    toggle: () => (take ? stop() : start()),
    cancel: () => stop({ discard: true }),
    running: () => Boolean(take),
  };
}
