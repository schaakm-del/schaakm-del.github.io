// „Manuel Spezial“ auf der Lernseite: Lieder einmal vom Handy laden, danach liegen sie in Teilen bereit.
import { readMp3 } from '../mp3.js';
import { PARTS, SPECIAL, songOf } from '../special.js';
import { $, escape } from './dom.js';

const minutes = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')} Minuten`;

/** row(piece) = Zeile eines Stücks, noted(id) = Stück mit Noten, falls es schon welche gibt, onRemove(ids) = diese Teile sind gelöscht. */
export function initSpecial({ originals, toast }, { row, noted, onRemove }) {
  let stored = new Set(); // Teile, deren Ton auf diesem Handy liegt
  const isLoaded = ({ parts }) => parts.every(({ id }) => stored.has(id));

  function render() {
    const all = SPECIAL.every(isLoaded);
    $('special-hint').hidden = $('special-load').hidden = all;
    $('special-list').innerHTML = SPECIAL.map((song) => {
      const loaded = isLoaded(song);
      const parts = song.parts.map(({ id, name, from, to }) => row({ ...noted(id), id, name, info: minutes(to - from), imported: false })).join('');
      return `<li class="medley"><div><b>${escape(song.name)}</b>${song.ar ? `<span lang="ar" dir="rtl">${escape(song.ar)}</span>` : ''}<small>${escape([song.by, !loaded && 'noch nicht geladen'].filter(Boolean).join(', '))}</small>${
        loaded ? `<button class="link" data-drop="${song.id}" aria-label="${escape(song.name)} löschen">Löschen</button>` : ''}</div>${loaded ? `<ul>${parts}</ul>` : ''}</li>`;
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

  /** Legt eine Datei in Teilen ab. Ergebnis: false, wenn sie keins der Lieder ist. */
  async function load(file) {
    const mp3 = readMp3(new Uint8Array(await file.arrayBuffer()));
    const song = mp3 && songOf(mp3.seconds);
    if (!song) return false;
    for (const { id, from, to } of song.parts) await originals.addFile(id, mp3.cut(from, to));
    return true;
  }

  $('special-file').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    toast('Einen Moment, die Lieder werden geladen …');
    let strange = 0;
    try {
      for (const file of files) if (!await load(file)) strange += 1; // nacheinander: jede Datei belegt viel Speicher
      toast(strange ? `${strange} von ${files.length} Dateien gehören nicht zu diesen Liedern. Öffne sie oben mit „Song öffnen“.` : 'Geladen! Tipp auf einen Teil, dann entstehen die Noten.');
    } catch (error) {
      console.warn('Lied nicht geladen:', error);
      toast('Das Laden hat nicht geklappt. Vielleicht ist der Speicher deines Handys voll.');
    }
    refresh();
  });

  $('special-list').addEventListener('click', async (e) => {
    const song = SPECIAL.find(({ id }) => id === e.target.closest('button')?.dataset.drop);
    if (!song || !confirm(`„${song.name}“ von diesem Handy löschen?`)) return;
    const ids = song.parts.map(({ id }) => id);
    await originals.remove(ids);
    onRemove(ids);
    refresh();
  });

  return { has: (id) => PARTS.some((part) => part.id === id), render, refresh };
}
