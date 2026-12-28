// Lernen: Songs auswählen, eigene aus Tondatei, Mikrofon oder MIDI dazuholen, beste Ergebnisse merken.
import { SONGS } from '../songs.js';
import { fromSequence, isPiece, isResult, pieceFromMidi, pieceFromTrack } from '../lesson.js';
import { parseMidi } from '../midi.js';
import { loadJson, saveJson } from '../storage.js';
import { $, escape } from './dom.js';
import { initPractice } from './practice.js';
import { initTake, readSound, shorten, titleOf, withMelody } from './sound-input.js';
import { initYoutube } from './youtube.js';

const RESULTS_KEY = 'tarab.lernen.v1'; // { Song-ID: { stars, share } }
const IMPORTS_KEY = 'tarab.lieder.v1'; // dazugeholte Songs als Übungsstücke
const LONGEST_SONG = 240; // Sekunden, in denen die Melodie gesucht wird, auch am Mikrofon
const NAME_LENGTH = 28;
const SEARCH = 3; // Stand der Notensuche: Songs mit älteren Noten bekommen beim Öffnen neue angeboten
const LEVELS = ['', 'leicht', 'mittel', 'schwer'];

const BUILT_IN = SONGS.map((song) => ({ ...song, parts: [{ name: song.name, notes: fromSequence(song.notes, song.upbeat) }], part: 0 }));

/** found = Ergebnis der Melodiesuche; undefined, wenn sie zu wenig gefunden hat. */
function pieceFromSound(name, { notes, tune, inst }) {
  const piece = pieceFromTrack({ name, inst, events: notes.map((note) => ({ type: 'note', ...note })) });
  return piece && { ...piece, tune, search: SEARCH };
}

export function initLearn(app) {
  const results = Object.fromEntries(Object.entries(loadJson(RESULTS_KEY, {}, Boolean)).filter(([, result]) => isResult(result)));
  let imports = loadJson(IMPORTS_KEY, [], Array.isArray).filter(isPiece)
    .map((piece) => ({ ...piece, rhythm: null })); // früher bekamen MIDI-Songs einen Beat, der nicht zu ihnen gehört
  let recordings = [];
  app.originals.tidy(new Set(imports.filter((p) => p.original).map((p) => p.id)));

  const practice = initPractice(app, (piece, result) => {
    const best = results[piece.id];
    if (best && best.share >= result.share) return false;
    results[piece.id] = result;
    saveJson(RESULTS_KEY, results);
    return Boolean(best);
  }, () => saveJson(IMPORTS_KEY, imports)); // das geänderte Stück ist eins davon

  // Die Melodie als kleines Notenbild
  function melody({ parts, part }) {
    const { notes } = parts[part];
    const start = notes[0].beat;
    const end = Math.max(...notes.map((n) => n.beat + n.beats));
    const pitches = notes.map((n) => n.midi);
    const top = Math.max(...pitches);
    const step = 20 / Math.max(5, top - Math.min(...pitches));
    const x = (beat) => ((beat - start) / (end - start) * 1000).toFixed(1);
    return `<svg class="melody" viewBox="0 0 1000 24" preserveAspectRatio="none" aria-hidden="true"><path d="${notes.map((n) => `M${x(n.beat)} ${(2 + (top - n.midi) * step).toFixed(1)}H${x(n.beat + n.beats * .85)}`).join('')}"/></svg>`;
  }

  const row = (piece) => {
    const stars = results[piece.id]?.stars ?? 0;
    const about = [LEVELS[piece.level], piece.info].filter(Boolean).join(', ');
    return `<li><button class="song" data-id="${escape(piece.id)}"><b>${escape(piece.name)}</b>${piece.ar ? `<span lang="ar" dir="rtl">${escape(piece.ar)}</span>` : ''}${about ? `<small>${escape(about)}</small>` : ''}<i class="stars" aria-label="${stars} von 3 Sternen">${[0, 1, 2].map((i) => `<i${i < stars ? ' class="on"' : ''}></i>`).join('')}</i>${melody(piece)}</button>${piece.imported ? `<button class="link" data-remove="${escape(piece.id)}" aria-label="${escape(piece.name)} löschen">Löschen</button>` : ''}</li>`;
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

  /** Öffnet ein Stück. Stammen seine Noten aus einer älteren Suche, kann der Nutzer sie vorher aus dem Original neu machen lassen. */
  async function renew(piece) {
    if (piece.original && (piece.search ?? 1) < SEARCH) {
      const wanted = confirm('Tarab erkennt Songs jetzt besser und wählt ein passendes Instrument. Noten neu suchen? Noten, die du selbst verbessert hast, werden dabei ersetzt.');
      const sound = wanted && await app.originals.get(piece.id, 1);
      const better = sound && await withMelody(app, sound.getChannelData(0), sound.sampleRate, (found) => pieceFromSound(piece.name, found));
      if (better) Object.assign(piece, better, { id: piece.id });
      if (better || !sound) piece.search = SEARCH; // abgebrochen oder gescheitert: beim nächsten Öffnen nochmal fragen
      saveJson(IMPORTS_KEY, imports);
    }
    open(piece);
  }

  $('learn').addEventListener('click', (e) => {
    const { id, remove } = e.target.closest('button')?.dataset ?? {};
    if (id) renew([...BUILT_IN, ...imports, ...recordings].find((p) => p.id === id));
    if (!remove || !confirm('Diesen Song löschen?')) return;
    imports = imports.filter((p) => p.id !== remove);
    saveJson(IMPORTS_KEY, imports);
    app.originals.tidy(new Set(imports.map((p) => p.id)));
    render();
  });

  /** sound = { samples, rate }: die Aufnahme, aus der die Noten stammen */
  async function add(piece, sound) {
    const id = `import-${Date.now()}`;
    const kept = !sound || await app.originals.add(id, sound.samples, sound.rate);
    imports = [{ ...piece, id, imported: true, original: Boolean(sound) || undefined }, ...imports];
    if (!saveJson(IMPORTS_KEY, imports) || !kept) app.toast('Der Speicher ist voll. Der Song bleibt nur bis zum Schließen.');
    open(imports[0]);
  }

  /** Melodie aus einem Ausschnitt suchen und als Übung öffnen. */
  const learnSound = (name, samples, rate) => withMelody(app, samples, rate, async (found) => {
    const piece = pieceFromSound(name, found);
    if (piece) await add(piece, { samples, rate });
    else app.toast('Hier war keine klare Melodie zu hören. Nimm eine Stelle, an der ein Instrument oder eine Stimme vorn liegt.');
  });
  const choose = (name, samples, rate) => app.cut(name, samples, rate, { longest: LONGEST_SONG, action: 'Noten machen', onSave: learnSound });

  const take = initTake(app, {
    longest: LONGEST_SONG,
    headphones: true, // die Echounterdrückung würde Musik für Störgeräusch halten
    onChange: showTake,
    onOpen: () => youtube.play(),
    onSound(samples, rate) {
      const name = shorten(youtube.title(), NAME_LENGTH) || 'Mein Song';
      youtube.close();
      choose(name, samples, rate);
    },
  });
  const youtube = initYoutube({ onHear: take.toggle, onClose: take.cancel });
  function showTake() {
    $('song-hear').textContent = take.running() ? 'Ich höre zu … Stopp' : 'App zuhören lassen';
    $('song-hear').setAttribute('aria-pressed', take.running());
    youtube.show(take.running());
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
        const { samples, rate } = await readSound(app, file);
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
