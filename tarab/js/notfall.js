// Falls die App selbst nicht startet: erst einmal alle Dateien frisch holen, denn nach einem Update kann der Browser noch
// alte und neue mischen. Hilft das nicht, kommt eine Meldung statt ewigem Warten.
(() => {
  const KEY = 'tarab.frisch'; // wann zuletzt frisch geladen wurde
  const PAUSE = 60000;

  async function refresh() {
    try {
      const files = [...document.querySelectorAll('link[rel=modulepreload], link[rel=stylesheet]')].map((link) => link.href);
      await Promise.all(files.map((file) => fetch(file, { cache: 'reload' })));
      const worker = await navigator.serviceWorker?.getRegistration();
      await worker?.unregister(); // falls er schuld ist; erst jetzt, denn ohne Netz startet die App nur mit ihm
    } catch { /* ohne Netz hilft nur die Meldung nach dem Neuladen */ }
    location.reload();
  }

  function firstTime() {
    try {
      if (Date.now() - sessionStorage.getItem(KEY) < PAUSE) return false;
      sessionStorage.setItem(KEY, Date.now());
      return true;
    } catch {
      return false; // gesperrter Speicher: lieber die Meldung als endloses Neuladen
    }
  }

  let handled = false;
  function rescue(missing) {
    const go = document.getElementById('go');
    if (handled || !go || !go.disabled) return;
    handled = true;
    if (firstTime()) { refresh(); return; }
    document.getElementById('load-text').textContent = missing
      ? 'Die App ist nicht ganz angekommen. Prüfe dein Internet und versuch es nochmal.'
      : 'Die App startet in diesem Browser nicht. Aktualisiere ihn oder nimm einen anderen.';
    go.textContent = 'Nochmal laden';
    go.disabled = false;
    go.addEventListener('click', refresh, { once: true });
  }

  addEventListener('error', (e) => { if (e.target === window || e.target.type === 'module') rescue(e.target !== window); }, true);
  addEventListener('unhandledrejection', () => rescue(false));
})();
