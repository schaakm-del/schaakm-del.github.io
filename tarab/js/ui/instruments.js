// Instrument wählen: ein Fenster mit allen, nach Familien sortiert, zum Probehören.
import { FAMILIES, INSTRUMENTS } from '../samples.js';
import { $, chips } from './dom.js';

/** Instrumente als Einträge einer Auswahlleiste, wahlweise nur einer Familie. */
export const instrumentItems = (family) => Object.entries(INSTRUMENTS).filter(([, i]) => !family || i.family === family).map(([id, i]) => ({ id, name: i.name, ar: i.ar }));

/**
 * Ergebnis: open(choice) öffnet das Fenster. choice = { selected, text, action, sample, onPick, onDone }: sample(id) liefert
 * die Kostprobe als Ereignisse mit Zeit t, onPick(id) meldet jedes Antippen, onDone(id) den Knopf mit der Aufschrift action.
 */
export function initInstruments({ ctx, engine }) {
  const dialog = $('instruments');
  let notes = []; // Töne der laufenden Kostprobe
  let choice = {};

  const hush = () => { for (const note of notes) note.cut(); notes = []; };

  async function listen(id) {
    hush();
    const events = choice.sample(id);
    try {
      await engine.prefer(events);
    } catch { return; } // gemeldet beim Laden
    if (choice.selected !== id || !dialog.open) return; // inzwischen weitergetippt
    hush();
    notes = events.map((event) => engine.play(event, ctx.currentTime + event.t));
  }

  function pick(id) {
    choice.selected = id;
    for (const select of rows) select(id);
    choice.onPick?.(id);
    listen(id);
  }

  $('inst-families').innerHTML = Object.values(FAMILIES).map((name) => `<h3>${name}</h3><div class="chips" role="radiogroup" aria-label="${name}"></div>`).join('');
  const groups = [...$('inst-families').querySelectorAll('.chips')];
  const rows = Object.keys(FAMILIES).map((family, i) => chips(groups[i], instrumentItems(family), undefined, pick));

  $('inst-done').addEventListener('click', () => {
    dialog.close();
    choice.onDone?.(choice.selected);
  });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); }); // neben das Fenster getippt
  dialog.addEventListener('close', hush);

  return (options) => {
    choice = { ...options };
    for (const select of rows) select(choice.selected);
    $('inst-text').textContent = choice.text;
    $('inst-done').textContent = choice.action;
    dialog.showModal();
    dialog.querySelector('[aria-checked=true]')?.scrollIntoView({ block: 'center' }); // sonst liegt es auf kleinen Handys unter dem Rand
  };
}
