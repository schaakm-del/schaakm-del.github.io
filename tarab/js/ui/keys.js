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

/**
 * Mehrere Finger auf den Tasten in root. press(key, vel) startet einen Ton und gibt seine Stimme zurück,
 * slide(voice, key, vel) führt ihn beim Wischen auf die nächste Taste. Ohne slide zählt nur das Antippen.
 */
export function touchKeys(root, { press, slide }) {
  const fingers = new Map(); // pointerId -> { key, voice }
  const keyAt = (e) => {
    const key = document.elementFromPoint(e.clientX, e.clientY)?.closest('.key');
    return key && root.contains(key) ? key : null;
  };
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

  root.addEventListener('pointerdown', (e) => {
    const key = keyAt(e);
    if (!key) return;
    release(e.pointerId); // falls ein Loslassen verloren ging, sonst klänge der alte Ton endlos
    root.setPointerCapture(e.pointerId);
    key.classList.add('down');
    fingers.set(e.pointerId, { key, voice: press(key, strength(key, e)) });
  });
  root.addEventListener('pointermove', (e) => {
    const finger = fingers.get(e.pointerId);
    const key = finger && slide && keyAt(e);
    if (!key || key === finger.key) return;
    finger.key.classList.remove('down');
    key.classList.add('down');
    finger.key = key;
    finger.voice = slide(finger.voice, key, strength(key, e));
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
