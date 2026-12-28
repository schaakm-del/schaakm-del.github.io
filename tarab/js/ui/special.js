// „Manuel Spezial“ auf der Lernseite: fünf Lieder, fertig mit Ton und Noten.
import { isPiece } from '../lesson.js';
import { getPrivate } from '../private.js';
import { PARTS, SPECIAL } from '../special.js';
import { openBusy } from './busy.js';
import { $, escape } from './dom.js';

const has = (id) => PARTS.some((part) => part.id === id);
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`;

/** stars(id) = Sterne eines Stücks als HTML. */
export function initSpecial({ originals, toast }, stars) {
  let stored = new Set(); // Teile, deren Ton auf diesem Handy liegt

  function render() {
    $('special-list').innerHTML = SPECIAL.map(({ name, ar, by, parts }) => `<li class="medley"><b>${escape(name)}</b>${ar ? `<span lang="ar" dir="rtl">${escape(ar)}</span>` : ''}${by ? `<small>${escape(by)}</small>` : ''}<div>${
      parts.map((part) => `<button data-id="${part.id}"><b>${part.name}</b><small>${clock(part.to - part.from)}</small>${stars(part.id)}</button>`).join('')}</div></li>`).join('');
  }

  async function refresh() {
    try {
      stored = new Set(await originals.ids());
    } catch (error) {
      console.warn('Lieder nicht gefunden:', error);
    }
  }

  /** Sorgt dafür, dass der Ton eines Teils auf dem Handy liegt. Ergebnis: false, wenn nicht; die Meldung steht dann schon da. */
  async function bring(id) {
    const { sound } = PARTS.find((part) => part.id === id);
    if (stored.has(sound)) return true;
    const { signal } = openBusy('Das Lied wird geladen …');
    try {
      await originals.addFile(sound, await getPrivate(`${sound}.mp3`, signal));
      stored.add(sound);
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

  return { has, render, refresh, bring, notes };
}
