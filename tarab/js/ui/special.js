// „Manuel Spezial“ auf der Lernseite. Mit seinem Link sind die Lieder fertig da, sonst lädt man sie einmal vom Handy.
import { isPiece } from '../lesson.js';
import { readMp3 } from '../mp3.js';
import { getPrivate, myCode, unlock } from '../private.js';
import { PARTS, SPECIAL, songOf } from '../special.js';
import { openBusy } from './busy.js';
import { $, escape } from './dom.js';

const has = (id) => PARTS.some((part) => part.id === id);
const minutes = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')} Minuten`;

/** row(piece) = Zeile eines Stücks, noted(id) = Stück mit Noten, falls es schon welche gibt, onRemove(ids) = diese Teile sind gelöscht. */
export function initSpecial({ originals, toast }, { row, noted, onRemove }) {
  let stored = new Set(); // Teile, deren Ton auf diesem Handy liegt
  const isStored = ({ parts }) => parts.every(({ id }) => stored.has(id));
  const isLoaded = (song) => Boolean(myCode()) || isStored(song);

  function render() {
    const all = SPECIAL.every(isLoaded);
    for (const id of ['special-hint', 'special-form', 'special-load']) $(id).hidden = all;
    $('special-list').innerHTML = SPECIAL.map((song) => {
      const loaded = isLoaded(song);
      const parts = song.parts.map(({ id, name, from, to }) => row({ ...noted(id), id, name, info: minutes(to - from), imported: false })).join('');
      return `<li class="medley"><div><b>${escape(song.name)}</b>${song.ar ? `<span lang="ar" dir="rtl">${escape(song.ar)}</span>` : ''}<small>${escape([song.by, !loaded && 'noch nicht geladen'].filter(Boolean).join(', '))}</small>${
        isStored(song) ? `<button class="link" data-drop="${song.id}" aria-label="${escape(song.name)} löschen">Löschen</button>` : ''}</div>${loaded ? `<ul>${parts}</ul>` : ''}</li>`;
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

  /** Öffnet die Lieder mit dem Code aus einem Link oder einer Eingabe. */
  async function enter(text) {
    try {
      toast(await unlock(text) ? 'Offen! Tipp auf einen Teil und los.' : 'Dieser Code stimmt nicht. Lass dir den Link nochmal schicken.');
    } catch (error) {
      console.warn('Code nicht geprüft:', error);
      toast('Kein Netz. Versuch es gleich nochmal.');
    }
    render();
  }

  /** Sorgt dafür, dass der Ton eines Teils auf dem Handy liegt. Ergebnis: false, wenn nicht; die Meldung steht dann schon da. */
  async function bring(id) {
    if (stored.has(id)) return true;
    const { signal } = openBusy('Das Lied wird geladen …');
    try {
      await originals.addFile(id, await getPrivate(`${id}.mp3`, { signal }));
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

  /** Fertige Noten eines Teils; undefined ohne Manuels Link. */
  async function notes(id) {
    if (!has(id) || !myCode()) return undefined;
    try {
      const piece = JSON.parse(new TextDecoder().decode(await getPrivate(`${id}.json`)));
      return isPiece(piece) ? piece : undefined;
    } catch (error) {
      console.warn('Keine fertigen Noten:', error);
      return undefined;
    }
  }

  $('special-form').addEventListener('submit', (e) => {
    e.preventDefault();
    enter($('special-code').value);
  });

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

  return { has, render, refresh, enter, bring, notes };
}
