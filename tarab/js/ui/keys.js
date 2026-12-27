// Klaviertasten: Zeichnen und Mehrfinger-Spiel, gemeinsam für Keyboard und Lernmodus.

import { INSTRUMENTS } from '../samples.js';
import { isBlack, keyOf, noteName } from '../theory.js';

export function keyHtml(midi, { tonic = false, extra = '', style = '' } = {}) {
  const name = noteName(midi);
  const quarter = name.endsWith('↓');
  return `<div class="key${quarter ? ' quarter' : ''}${tonic ? ' tonic' : ''}${extra}" data-key="${keyOf(midi)}" data-midi="${midi}" role="button" tabindex="0"${style}><b>${name}</b>${quarter ? '<small>¼</small>' : ''}</div>`;
}

/** Eine Reihe Klaviertasten von from bis to (beides weiße Tasten); tune(key) liefert { midi, inScale, tonic }. */
export function pianoRow(from, to, tune) {
  let whites = 0;
  let html = '';
  for (let key = from; key <= to; key++) {
    const { midi, inScale, tonic } = tune(key);
    const off = inScale ? '' : ' off';
    if (isBlack(key)) html += keyHtml(midi, { tonic, extra: ` black${off}`, style: ` style="--at:${whites}"` });
    else { html += keyHtml(midi, { tonic, extra: off }); whites++; }
  }
  return `<div class="row" style="--whites:${whites}">${html}</div>`;
}

/** Verschiebung in ganzen Oktaven, mit der eine Tonlage mitten im aufgenommenen Bereich des Instruments liegt. */
export function octaveShift(inst, center) {
  const recorded = INSTRUMENTS[inst].zones.map((z) => z.midi);
  return 12 * Math.round(((Math.min(...recorded) + Math.max(...recorded)) / 2 - center) / 12);
}

const STILL = 12; // so viele Pixel darf ein Finger hoch oder runter rutschen, ohne dass der Ton sich beugt
const PULL = 64; // so viele weiter beugen ihn um einen Ganzton

/** Beugung in Halbtönen für einen Finger, der so viele Pixel nach oben gezogen ist; in unhörbar kleinen Stufen. */
export function bendOf(up) {
  const pull = Math.min(1, Math.max(0, Math.abs(up) - STILL) / PULL);
  return Math.sign(up) * Math.round(pull * 40) / 20;
}

/**
 * Mehrere Finger auf den Tasten in root. press(key, vel) startet einen Ton und gibt seine Stimme zurück,
 * slide(voice, key, vel) führt ihn beim seitlichen Wischen auf die nächste Taste, bend(voice, semitones) beugt ihn beim
 * Ziehen nach oben oder unten. Ohne slide zählt nur das Antippen.
 */
export function touchKeys(root, { press, slide, bend }) {
  const fingers = new Map(); // pointerId -> { key, voice, row, x, y, pulled, bent }
  const keyAt = (x, y) => {
    const key = document.elementFromPoint(x, y)?.closest('.key');
    return key && root.contains(key) ? key : null;
  };
  // Weiter unten angeschlagen klingt kräftiger
  const strength = (key, e) => {
    const box = key.getBoundingClientRect();
    return .55 + .45 * Math.min(1, Math.max(0, (e.clientY - box.top) / box.height));
  };
  function hold(finger, key, voice, e) {
    key.classList.add('down');
    Object.assign(finger, { key, voice, x: e.clientX, y: e.clientY, pulled: false, bent: 0 });
  }
  function lift({ key }) {
    key.classList.remove('down');
    key.style.removeProperty('--bend');
  }
  function release(id) {
    const finger = fingers.get(id);
    if (!finger) return;
    finger.voice.stop();
    lift(finger);
    fingers.delete(id);
  }

  root.addEventListener('pointerdown', (e) => {
    const key = keyAt(e.clientX, e.clientY);
    if (!key) return;
    release(e.pointerId); // falls ein Loslassen verloren ging, sonst klänge der alte Ton endlos
    root.setPointerCapture(e.pointerId);
    const finger = { row: e.clientY };
    hold(finger, key, press(key, strength(key, e)), e);
    fingers.set(e.pointerId, finger);
  });
  root.addEventListener('pointermove', (e) => {
    const finger = fingers.get(e.pointerId);
    if (!finger || !slide) return;
    // Für die Taste zählt die Höhe beim Aufsetzen: Seitlich gleitet der Ton, hoch und runter beugt er sich
    const key = keyAt(e.clientX, finger.row);
    if (key && key !== finger.key) {
      lift(finger);
      hold(finger, key, slide(finger.voice, key, strength(key, e)), e);
      return;
    }
    const up = finger.y - e.clientY;
    finger.pulled ||= Math.abs(up) > Math.max(STILL, Math.abs(e.clientX - finger.x)); // schräges Wischen beugt nicht
    const bent = finger.pulled ? bendOf(up) : 0;
    if (bent === finger.bent) return;
    finger.bent = bent;
    finger.key.style.setProperty('--bend', bent);
    bend(finger.voice, bent);
  });
  for (const type of ['pointerup', 'pointercancel']) root.addEventListener(type, (e) => release(e.pointerId));

  // Tastatur: Eingabe oder Leertaste spielt die angewählte Taste, solange sie gedrückt ist
  root.addEventListener('keydown', (e) => {
    const key = e.target;
    if (e.repeat || !key.dataset.midi || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    release('keyboard');
    key.classList.add('down');
    fingers.set('keyboard', { key, voice: press(key, .8) });
  });
  for (const type of ['keyup', 'focusout']) root.addEventListener(type, () => release('keyboard'));

  return { releaseAll() { [...fingers.keys()].forEach(release); } };
}
