// Keyboard: „Leicht“ zeigt nur die Töne der Tonleiter, „Klavier“ alle Tasten mit umgestimmten Vierteltönen.
import { INSTRUMENTS } from '../samples.js';
import { MAQAMAT, scaleNote, pianoNote } from '../theory.js';
import { $, chips } from './dom.js';
import { keyHtml, octaveShift, pianoRow, touchKeys } from './keys.js';

export function initKeyboard(app) {
  const root = $('keys');
  let inst = Object.keys(INSTRUMENTS)[0];
  let mode = 'easy';
  let octave = 0;

  // Die zwei sichtbaren Oktaven liegen mitten im aufgenommenen Bereich des Instruments
  const shift = () => octaveShift(inst, app.maqam.tonic + 12) + 12 * octave;

  const isTonic = (midi) => Math.abs((midi - app.maqam.tonic) % 12) < .01;

  function easyRow(from) {
    const notes = Array.from({ length: 8 }, (_, i) => scaleNote(app.maqam, from + i) + shift());
    return `<div class="row">${notes.map((midi) => keyHtml(midi, { tonic: isTonic(midi) })).join('')}</div>`;
  }

  const octaveRow = (c) => pianoRow(c, c + 12, (key) => {
    const note = pianoNote(app.maqam, key);
    return { ...note, tonic: isTonic(note.midi) };
  });

  function render() {
    fingers.releaseAll();
    const c = Math.floor(app.maqam.tonic / 12) * 12 + shift();
    root.innerHTML = mode === 'easy'
      ? easyRow(7) + easyRow(0)
      : octaveRow(c + 12) + octaveRow(c);
    $('oct').textContent = `Oktave ${octave > 0 ? '+' : ''}${octave}`;
    $('maqam-mood').textContent = app.maqam.mood;
    $('mode-easy').setAttribute('aria-checked', mode === 'easy');
    $('mode-piano').setAttribute('aria-checked', mode === 'piano');
  }

  /* Spielen: Wischen gleitet von Ton zu Ton, gezupfte Saiten werden neu angeschlagen */
  const press = (key, vel) => app.studio.capture.noteOn(inst, +key.dataset.midi, vel);
  const fingers = touchKeys(root, {
    press,
    slide(voice, key, vel) {
      if (INSTRUMENTS[inst].kind === 'sustain') { voice.glide(+key.dataset.midi); return voice; }
      voice.stop();
      return press(key, vel * .85);
    },
  });

  /* Auswahl */
  chips($('inst-chips'), Object.entries(INSTRUMENTS).map(([id, i]) => ({ id, name: i.name, ar: i.ar })), inst, (id) => { inst = id; octave = 0; render(); });
  const selectMaqam = chips($('maqam-chips'), MAQAMAT, app.maqam.id, (id) => { app.maqam = MAQAMAT.find((m) => m.id === id); render(); });
  $('mode-easy').addEventListener('click', () => { mode = 'easy'; render(); });
  $('mode-piano').addEventListener('click', () => { mode = 'piano'; render(); });
  $('oct-up').addEventListener('click', () => { octave = Math.min(2, octave + 1); render(); });
  $('oct-down').addEventListener('click', () => { octave = Math.max(-2, octave - 1); render(); });

  render();
  return { show() { selectMaqam(app.maqam.id); render(); } }; // eine Vorlage kann die Tonleiter gewechselt haben
}
