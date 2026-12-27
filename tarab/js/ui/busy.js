// Wartefenster für lange Rechnungen: zeigt den Fortschritt und lässt sich jederzeit abbrechen.
import { $ } from './dom.js';

let running; // AbortController der laufenden Rechnung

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
  return { signal, progress(share) { if (!signal.aborted) $('busy-bar').value = share; } };
}
