// Lernen: Songs auswählen, eigene aus Tondatei, Mikrofon oder MIDI dazuholen, beste Ergebnisse merken.
import { SONGS } from '../songs.js';
import { fromSequence, pieceFromMidi, pieceFromTrack } from '../lesson.js';
import { findMelody } from '../melody.js';
import { parseMidi } from '../midi.js';
import { loadJson, saveJson } from '../storage.js';
import { $, escape } from './dom.js';
import { initPractice } from './practice.js';
import { initTake, readSound, titleOf } from './sound-input.js';

const RESULTS_KEY = 'tarab.lernen.v1'; // { Song-ID: { stars, share } }
const IMPORTS_KEY = 'tarab.lieder.v1'; // dazugeholte Songs als Übungsstücke
const LONGEST_SONG = 240; // Sekunden, in denen die Melodie gesucht wird
const LONGEST_TAKE = 120; // Sekunden am Mikrofon
const NAME_LENGTH = 28;
const LEVELS = ['', 'leicht', 'mittel', 'schwer'];

const BUILT_IN = SONGS.map((song) => ({ ...song, parts: [{ name: song.name, notes: fromSequence(song.notes, song.upbeat) }], part: 0 }));

const isNote = (n) => n && [n.beat, n.midi, n.beats].every(Number.isFinite) && n.beats > 0;
const isPiece = (p) => p && typeof p.id === 'string' && typeof p.name === 'string' && p.bpm > 0
  && Array.isArray(p.parts) && p.parts.every((part) => typeof part?.name === 'string' && part.notes?.length && part.notes.every(isNote))
  && Boolean(p.parts[p.part]);

export function initLearn(app) {
  const results = loadJson(RESULTS_KEY, {}, (data) => data && typeof data === 'object');
  let imports = loadJson(IMPORTS_KEY, [], Array.isArray).filter(isPiece);
  let recordings = [];

  const practice = initPractice(app, (piece, result) => {
    const best = results[piece.id];
    if (best && best.share >= result.share) return false;
    results[piece.id] = result;
    saveJson(RESULTS_KEY, results);
    return Boolean(best);
  });

  const row = (piece) => {
    const stars = results[piece.id]?.stars ?? 0;
    const about = [LEVELS[piece.level], piece.info].filter(Boolean).join(', ');
    return `<li><button class="song" data-id="${escape(piece.id)}"><b>${escape(piece.name)}</b>${piece.ar ? `<span lang="ar" dir="rtl">${escape(piece.ar)}</span>` : ''}${about ? `<small>${escape(about)}</small>` : ''}<i class="stars" aria-label="${stars} von 3 Sternen">${[0, 1, 2].map((i) => `<i${i < stars ? ' class="on"' : ''}></i>`).join('')}</i></button>${piece.imported ? `<button class="link" data-remove="${escape(piece.id)}" aria-label="${escape(piece.name)} löschen">Löschen</button>` : ''}</li>`;
  };

  function render() {
    recordings = app.studio.tracks.map(pieceFromTrack).filter(Boolean);
    $('song-list').innerHTML = [...BUILT_IN].sort((a, b) => a.level - b.level).map(row).join('');
    $('import-list').innerHTML = imports.map(row).join('');
    $('own-list').innerHTML = recordings.map(row).join('');
    $('own-hint').hidden = recordings.length > 0;
  }

  function open(piece) {
    practice.open(piece);
    location.hash = 'lesson';
  }

  $('learn').addEventListener('click', (e) => {
    const { id, remove } = e.target.closest('button')?.dataset ?? {};
    if (id) open([...BUILT_IN, ...imports, ...recordings].find((p) => p.id === id));
    if (!remove || !confirm('Diesen Song löschen?')) return;
    imports = imports.filter((p) => p.id !== remove);
    saveJson(IMPORTS_KEY, imports);
    render();
  });

  function add(piece) {
    imports = [{ ...piece, id: `import-${Date.now()}`, imported: true }, ...imports];
    if (!saveJson(IMPORTS_KEY, imports)) app.toast('Der Speicher ist voll. Der Song bleibt nur bis zum Schließen.');
    open(imports[0]);
  }

  /** Melodie aus einem Ausschnitt suchen und als Übung öffnen. */
  async function learnSound(name, samples, rate) {
    for (const id of ['busy-share', 'busy-save', 'busy-close']) $(id).hidden = true;
    $('busy-text').textContent = 'Die Melodie wird gesucht …';
    $('busy-bar').value = 0;
    $('busy').showModal();
    try {
      const notes = await findMelody(samples, rate, (share) => { $('busy-bar').value = share; });
      const piece = pieceFromTrack({ name, inst: 'org', events: notes.map((note) => ({ type: 'note', ...note })) });
      if (piece) add(piece);
      else app.toast('Hier war keine klare Melodie zu hören. Nimm eine Stelle, an der ein Instrument oder eine Stimme vorn liegt.');
    } finally {
      $('busy').close();
    }
  }
  const choose = (name, samples, rate) => app.cut(name, samples, rate, { longest: LONGEST_SONG, action: 'Noten machen', onSave: learnSound });

  const take = initTake(app, {
    longest: LONGEST_TAKE,
    headphones: true, // die Echounterdrückung würde Musik für Störgeräusch halten
    onChange: showTake,
    onSound: (samples, rate) => choose('Mein Song', samples, rate),
  });
  function showTake() {
    $('song-hear').textContent = take.running() ? 'Ich höre zu … Stopp' : 'App zuhören lassen';
    $('song-hear').setAttribute('aria-pressed', take.running());
  }
  $('song-hear').addEventListener('click', take.toggle);

  $('song-file').addEventListener('change', async (e) => {
    const [file] = e.target.files;
    e.target.value = ''; // dieselbe Datei darf nochmal gewählt werden
    if (!file) return;
    const name = titleOf(file, NAME_LENGTH) || 'Mein Song';
    try {
      if (/\.(midi?|kar)$/i.test(file.name)) add(pieceFromMidi(parseMidi(await file.arrayBuffer()), name));
      else {
        const { samples, rate } = await readSound(app.ctx, file);
        choose(name, samples, rate);
      }
    } catch (error) {
      console.warn('Song nicht lesbar:', error);
      app.toast(error.message);
    }
  });

  showTake();
  return { learn: { show: render, hide: take.cancel, busy: take.running }, lesson: practice };
}
