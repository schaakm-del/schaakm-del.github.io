// Lernen: Songs auswählen, MIDI-Dateien vom Handy dazuladen, beste Ergebnisse merken.
import { SONGS } from '../songs.js';
import { fromSequence, pieceFromMidi, pieceFromTrack } from '../lesson.js';
import { parseMidi } from '../midi.js';
import { $, escape } from './dom.js';
import { initPractice } from './practice.js';

const RESULTS_KEY = 'tarab.lernen.v1'; // { Song-ID: { stars, share } }
const IMPORTS_KEY = 'tarab.lieder.v1'; // geladene MIDI-Dateien als Übungsstücke
const LEVELS = ['', 'leicht', 'mittel', 'schwer'];

const BUILT_IN = SONGS.map((song) => ({ ...song, parts: [{ name: song.name, notes: fromSequence(song.notes, song.upbeat) }], part: 0 }));

function load(key, fallback, valid) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return valid(data) ? data : fallback;
  } catch {
    return fallback; // kein Zugriff oder beschädigte Daten
  }
}
function save(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false; // Speicher voll oder gesperrt
  }
}

const isNote = (n) => n && [n.beat, n.midi, n.beats].every(Number.isFinite) && n.beats > 0;
const isPiece = (p) => p && typeof p.id === 'string' && typeof p.name === 'string' && p.bpm > 0
  && Array.isArray(p.parts) && p.parts.every((part) => typeof part?.name === 'string' && part.notes?.length && part.notes.every(isNote))
  && Boolean(p.parts[p.part]);

export function initLearn(app) {
  const results = load(RESULTS_KEY, {}, (data) => data && typeof data === 'object');
  let imports = load(IMPORTS_KEY, [], Array.isArray).filter(isPiece);
  let recordings = [];

  const practice = initPractice(app, (piece, result) => {
    const best = results[piece.id];
    if (best && best.share >= result.share) return false;
    results[piece.id] = result;
    save(RESULTS_KEY, results);
    return Boolean(best);
  });

  const row = (piece) => {
    const stars = results[piece.id]?.stars ?? 0;
    const about = [LEVELS[piece.level], piece.info].filter(Boolean).join(', ');
    return `<li><button class="song" data-id="${piece.id}"><b>${escape(piece.name)}</b>${piece.ar ? `<span lang="ar" dir="rtl">${piece.ar}</span>` : ''}${about ? `<small>${about}</small>` : ''}<i class="stars" aria-label="${stars} von 3 Sternen">${[0, 1, 2].map((i) => `<i${i < stars ? ' class="on"' : ''}></i>`).join('')}</i></button>${piece.imported ? `<button class="link" data-remove="${piece.id}" aria-label="${escape(piece.name)} löschen">Löschen</button>` : ''}</li>`;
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
    save(IMPORTS_KEY, imports);
    render();
  });

  $('midi-file').addEventListener('change', async (e) => {
    const [file] = e.target.files;
    e.target.value = ''; // dieselbe Datei darf nochmal gewählt werden
    if (!file) return;
    try {
      const name = file.name.replace(/\.(midi?|kar)$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 60);
      const piece = { ...pieceFromMidi(parseMidi(await file.arrayBuffer()), name || 'Mein Song'), id: `midi-${Date.now()}`, imported: true };
      imports = [piece, ...imports];
      if (!save(IMPORTS_KEY, imports)) app.toast('Der Speicher ist voll. Der Song bleibt nur bis zum Schließen.');
      open(piece);
    } catch (error) {
      console.error('MIDI-Datei nicht lesbar:', error);
      app.toast(error.message);
    }
  });

  return { learn: { show: render }, lesson: practice };
}
