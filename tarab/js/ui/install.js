// Home-Bildschirm: Nur von dort aus bleiben Songs auf dem iPhone sicher. Safari löscht, was eine Seite gespeichert hat,
// wenn man sie sieben Tage nicht benutzt (webkit.org/tracking-prevention).
import { $ } from './dom.js';

export const apple = /iPhone|iPad|iPod/.test(navigator.userAgent);
const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;

let offer; // Android bietet das Einrichten selbst an; das Angebot kommt oft schon, während die Klänge laden
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // kein Balken mitten im Spiel, sondern ein Knopf im Menü
  offer = e;
  $('keep-app').hidden = false;
});
addEventListener('appinstalled', () => { $('keep-app').hidden = true; });

export function initInstall({ studio }) {
  const explain = () => $('keep').showModal();
  $('keep-app').addEventListener('click', async () => {
    if (!offer) { explain(); return; }
    offer.prompt();
    await offer.userChoice;
    offer = undefined; // gilt nur einmal, der Browser schickt bei Bedarf ein neues
    $('keep-app').hidden = true;
  });
  $('keep-close').addEventListener('click', () => $('keep').close());
  if (!apple || installed) return;
  $('keep-app').hidden = false;
  $('keep-song').addEventListener('click', explain);
  const hint = () => { $('keep-song').hidden = !studio.tracks.length; };
  studio.addEventListener('change', hint);
  hint();
}
