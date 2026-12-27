// Kleine Daten im Browser-Speicher; gesperrter oder voller Speicher darf die App nicht aufhalten.

/** valid prüft gelesene Daten, denn sie können beschädigt oder von einer älteren Fassung sein. */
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
