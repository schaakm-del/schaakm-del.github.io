// Meldet den Service Worker an, damit die App beim nächsten Mal auch ohne Netz startet.

performance.setResourceTimingBufferSize?.(2000); // sonst hört der Browser nach 250 Dateien auf mitzuschreiben

/** later = Bilder, die erst später gebraucht werden. Scheitert etwas, läuft die App wie bisher nur mit Netz. */
export async function keepOffline(later) {
  try {
    await navigator.serviceWorker.register('sw.js');
    const { active } = await navigator.serviceWorker.ready;
    await Promise.allSettled([...document.fonts].map((font) => font.load())); // sonst fehlen Schriften, die noch nicht zu sehen waren
    const loaded = performance.getEntriesByType('resource').map((entry) => entry.name);
    active.postMessage([...loaded, ...later.map((file) => new URL(file, document.baseURI).href)]);
  } catch (error) {
    console.warn('Ohne Netz nicht verfügbar:', error);
  }
}
