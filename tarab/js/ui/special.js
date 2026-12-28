// „Manuel Spezial“ auf der Lernseite: fünf Lieder, fertig mit Ton und Noten.
import { isPiece } from '../lesson.js';
import { getPrivate } from '../private.js';
import { PARTS, SPECIAL } from '../special.js';
import { openBusy } from './busy.js';
import { $, escape } from './dom.js';

const has = (id) => PARTS.some((part) => part.id === id);
const minutes = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')} Minuten`;

/** row(piece) = Zeile eines Stücks, noted(id) = Stück mit Noten, falls es schon welche gibt, onRemove(ids) = diese Teile sind gelöscht. */
export function initSpecial({ originals, toast }, { row, noted, onRemove }) {
  let stored = new Set(); // Teile, deren Ton auf diesem Handy liegt
  const isStored = ({ parts }) => parts.every(({ id }) => stored.has(id));

  function render() {
    $('special-list').innerHTML = SPECIAL.map((song) => {
      const parts = song.parts.map(({ id, name, from, to }) => row({ ...noted(id), id, name, info: minutes(to - from), imported: false })).join('');
      return `<li class="medley"><div><b>${escape(song.name)}</b>${song.ar ? `<span lang="ar" dir="rtl">${escape(song.ar)}</span>` : ''}<small>${escape(song.by ?? '')}</small>${
        isStored(song) ? `<button class="link" data-drop="${song.id}" aria-label="${escape(song.name)} löschen">Löschen</button>` : ''}</div><ul>${parts}</ul></li>`;
    }).join('');
  }

  async function refresh() {
    try {
      stored = new Set(await originals.ids());
    } catch (error) {
      console.warn('Lieder nicht gefunden:', error);
    }
    render();
  }

  /** Sorgt dafür, dass der Ton eines Teils auf dem Handy liegt. Ergebnis: false, wenn nicht; die Meldung steht dann schon da. */
  async function bring(id) {
    if (stored.has(id)) return true;
    const { signal } = openBusy('Das Lied wird geladen …');
    try {
      await originals.addFile(id, await getPrivate(`${id}.mp3`, signal));
      stored.add(id);
      return true;
    } catch (error) {
      if (signal.aborted) return false;
      console.warn('Lied nicht geladen:', error);
      toast('Das Lied ist nicht angekommen. Versuch es nochmal.');
      return false;
    } finally {
      if (!signal.aborted) $('busy').close();
    }
  }

  /** Fertige Noten eines Teils; undefined, wenn sie nicht zu holen sind. */
  async function notes(id) {
    if (!has(id)) return undefined;
    try {
      const piece = JSON.parse(new TextDecoder().decode(await getPrivate(`${id}.json`)));
      return isPiece(piece) ? piece : undefined;
    } catch (error) {
      console.warn('Keine fertigen Noten:', error);
      return undefined;
    }
  }

  $('special-list').addEventListener('click', async (e) => {
    const song = SPECIAL.find(({ id }) => id === e.target.closest('button')?.dataset.drop);
    if (!song || !confirm(`„${song.name}“ von diesem Handy löschen? Beim nächsten Antippen lädt es neu.`)) return;
    const ids = song.parts.map(({ id }) => id);
    await originals.remove(ids);
    onRemove(ids);
    refresh();
  });

  return { has, render, refresh, bring, notes };
}
