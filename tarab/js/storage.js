// Kleine Daten im Browser-Speicher; gesperrter oder voller Speicher darf die App nicht aufhalten.

/* Bausteine zum Prüfen gespeicherter Daten. */
export const within = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
/** Nachschlagename. Was jedes Objekt von Haus aus kennt (constructor, toString), fände im Klangverzeichnis falsche Einträge. */
export const isName = (s) => typeof s === 'string' && !(s in {});
/** Kennung eigener Töne. Dateinamen passen nicht, sonst könnte ein Eintrag mitgelieferte Klänge überschreiben. */
export const isOwnId = (s) => isName(s) && /^[\w-]+$/.test(s);

/** valid prüft gelesene Daten: Sie können beschädigt, von einer älteren Fassung oder von einer anderen Seite derselben Adresse sein. */
export function loadJson(key, fallback, valid) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return valid(data) ? data : fallback;
  } catch {
    return fallback;
  }
}

/** Ergebnis: false, wenn der Browser das Speichern verweigert. */
export function saveJson(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

let asked = false;

/** Bittet den Browser einmal, Aufnahmen und eigene Klänge auch bei knappem Speicher zu behalten. Ein Nein ändert nichts. */
export function keepData() {
  if (asked) return;
  asked = true;
  navigator.storage?.persist?.().catch((error) => console.warn('Speicher nicht dauerhaft:', error));
}
