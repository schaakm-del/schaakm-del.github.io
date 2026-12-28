// Wartefenster für lange Rechnungen: zeigt den Fortschritt und lässt sich jederzeit abbrechen.
import { $ } from './dom.js';
import { turnCube } from './motion.js';
import { SLEEPERS, nextFriend, pictureOf, playFilm, setFilm } from './photos.js';

const PHOTO_TIME = 6000;

let running; // AbortController der laufenden Rechnung

function slideOf(friend) {
  const slide = Object.assign(document.createElement('span'), { className: 'photo slide' });
  slide.append(Object.assign(new Image(), { alt: '', src: pictureOf(friend) }));
  setFilm(slide, friend);
  return slide;
}

/** Zeigt sofort einen Freund und dreht alle paar Sekunden zum nächsten, bis signal abbricht oder das Fenster zugeht. */
function showPhotos(dialog, signal) {
  const frame = dialog.querySelector('.photo');
  let slide = slideOf(nextFriend());
  slide.firstChild.onerror = ({ target }) => { target.onerror = null; target.src = pictureOf(SLEEPERS[0]); }; // ohne Netz: der liegt schon auf dem Handy
  frame.replaceChildren(slide);
  playFilm(slide);
  const timer = setInterval(async () => {
    const next = slideOf(nextFriend());
    try { await next.firstChild.decode(); } catch { return; } // kein Netz: der alte bleibt stehen
    if (signal.aborted || !dialog.open) return;
    const old = slide;
    slide = next;
    await turnCube(frame, old, next);
    if (frame.contains(next)) playFilm(next);
  }, PHOTO_TIME);
  dialog.addEventListener('close', () => { clearInterval(timer); frame.replaceChildren(); }, { once: true });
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
