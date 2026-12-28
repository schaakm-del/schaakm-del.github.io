// Noten einer geholten Aufnahme verbessern: Note für Note anhören und die richtige Taste antippen.
import { insertAfter, struck } from '../lesson.js';
import { noteName } from '../theory.js';
import { $ } from './dom.js';

/** show(index, quiet) zeigt die gewählte Note und spielt sie, außer quiet ist wahr; change(notes) übernimmt neue Noten, done() schließt. */
export function initNoteFix({ show, change, done }) {
  let notes = [];
  let index = 0;
  let past = []; // frühere Stände zum Zurücknehmen

  function select(i, quiet = false) {
    index = Math.min(notes.length - 1, Math.max(0, i));
    $('fix-note').innerHTML = `Note ${index + 1} von ${notes.length}: <b>${noteName(notes[index].midi)}</b>`;
    $('fix-back').disabled = index === 0;
    $('fix-next').disabled = index === notes.length - 1;
    $('fix-remove').disabled = notes.length === 1;
    $('fix-undo').disabled = !past.length;
    show(index, quiet);
  }

  function use(next, i, quiet) {
    notes = next;
    change(notes);
    select(i, quiet);
  }
  function edit(next, i, quiet) {
    past.push({ notes, index });
    use(next, i, quiet);
  }

  const buttons = {
    back: () => select(index - 1),
    hear: () => select(index),
    next: () => select(index + 1),
    remove: () => edit(notes.filter((_, i) => i !== index), index),
    add: () => edit(insertAfter(notes, index), index + 1),
    undo() { const { notes: before, index: i } = past.pop(); use(before, i); },
    done,
  };
  for (const [id, act] of Object.entries(buttons)) $(`fix-${id}`).addEventListener('click', act);

  return {
    open(list, i) {
      notes = list;
      past = [];
      select(i);
    },
    select,
    /** Setzt die gewählte Note auf die gedrückte Taste. shown = ihre gezeigte Tonhöhe; dieselbe Taste nochmal senkt um einen Viertelton. */
    press(key, shown) {
      const midi = notes[index].midi + (key === shown ? key - .5 : key) - shown;
      edit(notes.map((note, i) => (i === index ? { ...struck(note), midi } : note)), index, true); // die Taste klingt schon
    },
  };
}
