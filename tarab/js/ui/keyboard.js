// Keyboard: „Leicht“ zeigt nur die Töne der Tonleiter, „Klavier“ alle Tasten mit umgestimmten Vierteltönen.
import { INSTRUMENTS } from '../samples.js';
import { MAQAMAT, scaleNote, pianoNote } from '../theory.js';
import { $, chips } from './dom.js';

const NAMES = ['C', 'Cis', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'As', 'A', 'B', 'H'];
const BLACK = [1, 3, 6, 8, 10];

// Vierteltöne heißen nach dem Ton darüber: E↓ liegt zwischen Es und E
function noteName(midi) {
  const key = Math.ceil(Math.round(midi * 2) / 2);
  return NAMES[((key % 12) + 12) % 12] + (key - midi > .25 ? '↓' : '');
}

export function initKeyboard(app) {
  const root = $('keys');
  let inst = Object.keys(INSTRUMENTS)[0];
  let mode = 'easy';
  let octave = 0;
  const fingers = new Map(); // pointerId -> { key, voice }

  // Grundlage so wählen, dass die zwei sichtbaren Oktaven mitten im aufgenommenen Bereich des Instruments liegen
  function shift() {
    const recorded = INSTRUMENTS[inst].zones.map((z) => z.midi);
    const middle = (Math.min(...recorded) + Math.max(...recorded)) / 2;
    return 12 * (Math.round((middle - app.maqam.tonic - 12) / 12) + octave);
  }

  const keyHtml = (midi, extra = '', style = '') => {
    const name = noteName(midi);
    const quarter = name.endsWith('↓');
    const tonic = Math.abs((midi - app.maqam.tonic) % 12) < .01;
    return `<div class="key${quarter ? ' quarter' : ''}${tonic ? ' tonic' : ''}${extra}" data-midi="${midi}" role="button" tabindex="0"${style}><b>${name}</b>${quarter ? '<small>¼</small>' : ''}</div>`;
  };

  function easyRow(from) {
    return Array.from({ length: 8 }, (_, i) => keyHtml(scaleNote(app.maqam, from + i) + shift())).join('');
  }

  function pianoRow(base) {
    let whites = 0;
    let html = '';
    for (let key = base; key <= base + 12; key++) {
      const { midi, inScale } = pianoNote(app.maqam, key);
      const off = inScale ? '' : ' off';
      if (BLACK.includes(key % 12)) html += keyHtml(midi, ` black${off}`, ` style="left:${whites * 12.5}%"`);
      else { html += keyHtml(midi, off); whites++; }
    }
    return html;
  }

  function render() {
    releaseAll();
    const c = Math.floor(app.maqam.tonic / 12) * 12 + shift();
    root.innerHTML = mode === 'easy'
      ? `<div class="row">${easyRow(7)}</div><div class="row">${easyRow(0)}</div>`
      : `<div class="row">${pianoRow(c + 12)}</div><div class="row">${pianoRow(c)}</div>`;
    $('oct').textContent = `Oktave ${octave > 0 ? '+' : ''}${octave}`;
    $('maqam-mood').textContent = app.maqam.mood;
    $('mode-easy').setAttribute('aria-checked', mode === 'easy');
    $('mode-piano').setAttribute('aria-checked', mode === 'piano');
  }

  /* Spielen: mehrere Finger, Wischen gleitet von Ton zu Ton */
  const keyAt = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('#keys .key');
  // Weiter unten angeschlagen klingt kräftiger
  const strength = (key, e) => {
    const box = key.getBoundingClientRect();
    return .55 + .45 * Math.min(1, Math.max(0, (e.clientY - box.top) / box.height));
  };
  function release(id) {
    const finger = fingers.get(id);
    if (!finger) return;
    finger.voice.stop();
    finger.key.classList.remove('down');
    fingers.delete(id);
  }
  function releaseAll() { [...fingers.keys()].forEach(release); }

  root.addEventListener('pointerdown', (e) => {
    const key = keyAt(e);
    if (!key) return;
    release(e.pointerId); // falls ein Loslassen verloren ging, sonst klänge der alte Ton endlos
    root.setPointerCapture(e.pointerId);
    key.classList.add('down');
    fingers.set(e.pointerId, { key, voice: app.studio.capture.noteOn(inst, +key.dataset.midi, strength(key, e)) });
  });
  root.addEventListener('pointermove', (e) => {
    const finger = fingers.get(e.pointerId);
    const key = finger && keyAt(e);
    if (!key || key === finger.key) return;
    finger.key.classList.remove('down');
    key.classList.add('down');
    finger.key = key;
    if (INSTRUMENTS[inst].kind === 'sustain') finger.voice.glide(+key.dataset.midi);
    else {
      finger.voice.stop();
      finger.voice = app.studio.capture.noteOn(inst, +key.dataset.midi, strength(key, e) * .85);
    }
  });
  for (const type of ['pointerup', 'pointercancel']) root.addEventListener(type, (e) => release(e.pointerId));

  // Tastatur: Eingabe oder Leertaste spielt die angewählte Taste, solange sie gedrückt ist
  root.addEventListener('keydown', (e) => {
    if (e.repeat || !e.target.dataset.midi || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    release('keyboard');
    e.target.classList.add('down');
    fingers.set('keyboard', { key: e.target, voice: app.studio.capture.noteOn(inst, +e.target.dataset.midi, .8) });
  });
  for (const type of ['keyup', 'focusout']) root.addEventListener(type, () => release('keyboard'));

  /* Auswahl */
  chips($('inst-chips'), Object.entries(INSTRUMENTS).map(([id, i]) => ({ id, name: i.name, ar: i.ar })), inst, (id) => { inst = id; octave = 0; render(); });
  chips($('maqam-chips'), MAQAMAT, app.maqam.id, (id) => { app.maqam = MAQAMAT.find((m) => m.id === id); render(); });
  $('mode-easy').addEventListener('click', () => { mode = 'easy'; render(); });
  $('mode-piano').addEventListener('click', () => { mode = 'piano'; render(); });
  $('oct-up').addEventListener('click', () => { octave = Math.min(2, octave + 1); render(); });
  $('oct-down').addEventListener('click', () => { octave = Math.max(-2, octave - 1); render(); });

  render();
  return {};
}
