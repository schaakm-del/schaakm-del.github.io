// Falls die App selbst nicht startet (Datei nicht angekommen, Browser zu alt): Meldung statt ewigem Warten.
addEventListener('error', (e) => {
  const go = document.getElementById('go');
  if (!go || !go.disabled || (e.target !== window && e.target.type !== 'module')) return;
  document.getElementById('load-text').textContent = e.target === window
    ? 'Dein Browser ist für die App zu alt. Aktualisiere ihn oder nimm einen anderen.'
    : 'Die App ist nicht ganz angekommen. Prüfe dein Internet und versuch es nochmal.';
  go.textContent = 'Nochmal laden';
  go.disabled = false;
  go.addEventListener('click', () => location.reload(), { once: true });
}, true);
