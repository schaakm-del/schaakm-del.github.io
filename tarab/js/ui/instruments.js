// Instrument wählen: Leiste für den schnellen Wechsel und ein Fenster mit allen, nach Familien sortiert, zum Probehören.
import { FAMILIES, INSTRUMENTS } from '../samples.js';
import { $, chips } from './dom.js';

const items = (family) => Object.entries(INSTRUMENTS).filter(([, i]) => !family || i.family === family).map(([id, i]) => ({ id, name: i.name, ar: i.ar }));

/** onPick(id) wechselt das Instrument, sample() liefert dafür Kostprobe-Ereignisse mit Zeit t. */
export function initInstruments({ ctx, engine }, selected, onPick, sample) {
  const dialog = $('instruments');
  let notes = []; // Töne der laufenden Kostprobe
  let picked = selected;

  const hush = () => { for (const note of notes) note.cut(); notes = []; };

  async function listen(id) {
    hush();
    const events = sample();
    try {
      await engine.prefer(events);
    } catch { return; } // gemeldet beim Laden
    if (picked !== id || !dialog.open) return; // inzwischen weitergetippt
    hush();
    notes = events.map((event) => engine.play(event, ctx.currentTime + event.t));
  }

  function pick(id) {
    picked = id;
    for (const select of rows) select(id);
    onPick(id);
  }

  $('inst-families').innerHTML = Object.values(FAMILIES).map((name) => `<h3>${name}</h3><div class="chips" role="radiogroup" aria-label="${name}"></div>`).join('');
  const groups = [...$('inst-families').querySelectorAll('.chips')];
  const rows = [
    chips($('inst-chips'), items(), selected, pick),
    ...Object.keys(FAMILIES).map((family, i) => chips(groups[i], items(family), selected, (id) => { pick(id); listen(id); })),
  ];

  $('inst-all').addEventListener('click', () => dialog.showModal());
  $('inst-done').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); }); // neben das Fenster getippt
  dialog.addEventListener('close', hush);
}
