// Wartefenster für lange Rechnungen: zeigt den Fortschritt und lässt sich jederzeit abbrechen.
import { $ } from './dom.js';

const PHOTOS = ['tee', 'strasse', 'sofa', 'bett']; // wechseln sich bei langen Rechnungen ab
const PHOTO_TIME = 6000;

let running; // AbortController der laufenden Rechnung

/** Blendet alle paar Sekunden das nächste Foto über das vorige, bis signal abbricht oder das Fenster zugeht. */
function showPhotos(dialog, signal) {
  const frame = dialog.querySelector('.photo');
  frame.querySelectorAll('.slide').forEach((slide) => slide.remove());
  let shown = 0;
  const timer = setInterval(async () => {
    if (signal.aborted || !dialog.open) { clearInterval(timer); return; }
    const slide = Object.assign(new Image(), { className: 'slide', alt: '', src: `bilder/${PHOTOS[shown++ % PHOTOS.length]}.webp` });
    try { await slide.decode(); } catch { return; } // kein Netz: das alte bleibt stehen
    const old = frame.querySelectorAll('.slide');
    frame.append(slide);
    slide.getBoundingClientRect(); // Anfangszustand festhalten, sonst blendet nichts ein
    slide.classList.add('on');
    setTimeout(() => old.forEach((before) => before.remove()), PHOTO_TIME / 2);
  }, PHOTO_TIME);
}

/** Öffnet das Fenster. signal meldet, dass der Nutzer es geschlossen hat; progress nimmt den Anteil (0..1). */
export function openBusy(text) {
  const dialog = $('busy');
  const { signal } = running = new AbortController();
  for (const id of ['busy-share', 'busy-save']) $(id).hidden = true;
  $('busy-text').textContent = text;
  $('busy-close').textContent = 'Abbrechen';
  $('busy-bar').removeAttribute('value'); // läuft ohne Zahl, bis ein Fortschritt kommt; Firefox meldet beim Mischen keinen
  $('busy-close').onclick = () => dialog.close();
  dialog.onclose = () => { if (!dialog.open) running.abort(); }; // auch über die Zurück-Taste; nach dem Ende wirkungslos
  dialog.showModal();
  showPhotos(dialog, signal);
  return { signal, progress(share) { if (!signal.aborted) $('busy-bar').value = share; } };
}
