// Link teilen: verschickt den Song als Adresse und nimmt Songs an, die jemand geschickt hat.
import { findSongLink, packSong, unpackSong } from '../share.js';
import { Studio } from '../studio.js';
import { $ } from './dom.js';

export function initShare(app) {
  const { studio, engine, beat, toast } = app;
  const dialog = $('share');
  const guest = new Studio(engine, beat); // spielt einen geschickten Song, ohne den eigenen anzurühren; speichert nie

  /** Fenster mit Text und ein bis zwei Knöpfen [Beschriftung, Aktion]. Der Knopf „close“ schließt nur. */
  function show(title, text, main, second, close = 'Schließen') {
    $('share-title').textContent = title;
    say(text);
    for (const [id, action] of [['share-main', main], ['share-second', second]]) {
      $(id).hidden = !action;
      if (!action) continue;
      $(id).textContent = action[0];
      $(id).onclick = action[1];
    }
    $('share-close').textContent = close;
    if (!dialog.open) dialog.showModal();
  }
  const say = (text) => { $('share-text').textContent = text; };
  const closing = ([label, action]) => [label, () => { dialog.close(); action(); }];

  /* ---------- Verschicken ---------- */
  async function send() {
    let packed;
    try {
      packed = await packSong(studio.tracks, app.maqam);
    } catch (error) {
      show('Link teilen', error.message, closing(['Als Tondatei teilen', () => $('song-export').click()]));
      return;
    }
    const { fragment, missing } = packed;
    const lost = missing.length ? ` Nicht dabei sind Stimme und eigene Klänge (${missing.join(', ')}), sie liegen nur auf deinem Handy.` : '';
    const url = `${location.origin}${location.pathname}${fragment}`;
    const copy = ['Link kopieren', async () => {
      dialog.close();
      try {
        await navigator.clipboard.writeText(url);
        toast('Link kopiert. Füge ihn in eine Nachricht ein.');
      } catch {
        prompt('Kopiere diesen Link:', url); // Zwischenablage gesperrt
      }
    }];
    const share = ['Link verschicken', async () => {
      try {
        await navigator.share({ title: 'Mein Tarab-Song', url });
        dialog.close();
      } catch (error) {
        if (error.name !== 'AbortError') say('Teilen ging nicht. Kopiere den Link und verschicke ihn selbst.');
      }
    }];
    show('Link teilen', `Im Link steckt dein Song. Wer ihn öffnet, hört ihn sofort und kann weiterbauen. Nichts wird hochgeladen.${lost}`,
      ...(navigator.share ? [share, copy] : [copy]));
  }

  /* ---------- Annehmen ---------- */
  /** Öffnet den Song aus einem Link. Ein eigener Song wird nur ersetzt, wenn man das ausdrücklich antippt. */
  async function receive(fragment) {
    let song;
    try {
      song = await unpackSong(fragment);
    } catch (error) {
      console.warn('Song-Link nicht lesbar:', error);
      toast(error.message);
      return;
    }
    studio.stop(); // eine laufende Aufnahme wird erst zur Spur
    const lost = song.incomplete ? 'Ein paar Klänge fehlen, deine App kann sie nicht spielen.' : '';
    if (!studio.tracks.length) {
      app.pages.mixer.open(song);
      if (lost) toast(lost);
      return;
    }
    guest.stop(); // ein zweiter Link, während der erste noch vorspielt
    guest.tracks = song.tracks;
    show('Ein Song für dich', `Im Studio liegt schon dein eigener Song. Anhören lässt ihn da, Ersetzen löscht ihn. ${lost}`,
      ['Anhören', () => (guest.playing ? guest.stop() : app.pages.mixer.playWhenLoaded(guest, say))],
      closing(['Meinen ersetzen', () => { dismiss(); app.pages.mixer.open(song); }]),
      'Meinen behalten');
  }
  /** Holt einen kopierten Link. Angetippte Links öffnen sich auf dem iPhone in Safari, nie in der App vom Home-Bildschirm. */
  async function paste() {
    let text;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      text = prompt('Füge hier den Song-Link ein:'); // Zwischenablage gesperrt oder abgelehnt
    }
    if (text === null) return;
    const fragment = findSongLink(text);
    if (fragment) receive(fragment);
    else toast('Hier ist kein Song-Link. Kopiere ihn zuerst und tippe dann nochmal.');
  }
  function dismiss() {
    guest.stop();
    guest.tracks = []; // ein noch wartendes Anhören startet dann nicht mehr
  }
  guest.addEventListener('change', () => { $('share-main').textContent = guest.playing ? 'Anhalten' : 'Anhören'; });
  dialog.addEventListener('close', dismiss);
  document.addEventListener('visibilitychange', () => { if (document.hidden) guest.stop(); });

  $('song-link').addEventListener('click', send);
  $('song-paste').addEventListener('click', paste);
  $('share-close').addEventListener('click', () => dialog.close());
  return { receive };
}
