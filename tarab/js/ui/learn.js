// Lernen: Songs auswählen, eigene aus Tondatei, Mikrofon oder MIDI dazuholen, beste Ergebnisse merken.
import { SONGS } from '../songs.js';
import { fromSequence, isPiece, isResult, pieceFromMidi, pieceFromTrack } from '../lesson.js';
import { parseMidi } from '../midi.js';
import { getSong, isOnline, listSongs, log, publish, withdraw } from '../online.js';
import { PARTS, soundOf } from '../special.js';
import { loadJson, saveJson } from '../storage.js';
import { $, chips, escape } from './dom.js';
import { initPractice } from './practice.js';
import { initTake, readSound, shorten, titleOf, withMelody } from './sound-input.js';
import { initSpecial } from './special.js';
import { initYoutube } from './youtube.js';

const RESULTS_KEY = 'tarab.lernen.v1'; // { Song-ID: { stars, share } }
const IMPORTS_KEY = 'tarab.lieder.v1'; // dazugeholte Songs als Übungsstücke
const LONGEST_SONG = 240; // Sekunden, in denen die Melodie gesucht wird, auch am Mikrofon
const NAME_LENGTH = 28;
const SEARCH = 5; // Stand der Notensuche: Songs mit älteren Noten bekommen beim Öffnen neue angeboten
const NEWS = 5000; // Millisekunden, nach denen die Liste für alle nach neuen Songs fragt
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
  let shared = []; // Songs von allen: { id, title, name }
  let news;
  // Lieder aus „Manuel Spezial“ bleiben auch ohne Noten liegen
  const tidy = () => app.originals.tidy(new Set([...imports.filter((p) => p.original), ...PARTS].map((p) => soundOf(p.id))));
  tidy();

  const practice = initPractice(app, (piece, result) => {
    log(`Übung fertig: ${piece.name}, ${result.stars} von 3 Sternen, ${Math.round(result.share * 100)} %`);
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

  function stars(id) {
    const got = results[id]?.stars ?? 0;
    return `<i class="stars" role="img" aria-label="${got} von 3 Sternen">${[0, 1, 2].map((i) => `<i${i < got ? ' class="on"' : ''}></i>`).join('')}</i>`;
  }

  const row = (piece) => {
    const about = [LEVELS[piece.level], piece.info].filter(Boolean).join(', ');
    return `<li><button class="song" data-id="${escape(piece.id)}"><b>${escape(piece.name)}</b>${piece.ar ? `<span lang="ar" dir="rtl">${escape(piece.ar)}</span>` : ''}${about ? `<small>${escape(about)}</small>` : ''}${stars(piece.id)}${piece.parts ? melody(piece) : ''}</button>${piece.imported ? `<button class="link" data-remove="${escape(piece.id)}" aria-label="${escape(piece.name)} löschen">Löschen</button>` : ''}</li>`;
  };

  /* ---------- Reiter: immer nur eine Liste ---------- */
  const lists = $('learn').querySelector('.songs');
  let tab = 'special';
  function showTab(id = tab) {
    tab = id;
    const tabs = [{ id: 'special', name: 'Manuel Spezial' }, { id: 'own', name: 'Deine Songs' }, ...(isOnline() ? [{ id: 'shared', name: 'Von allen' }] : []), { id: 'folk', name: 'Volkslieder' }];
    chips($('song-tabs'), tabs, tab, (picked) => {
      if (picked !== 'own') take.cancel(); // der Knopf zum Beenden wäre nicht mehr zu sehen
      showTab(picked);
      lists.scrollTop = 0;
    });
    for (const list of lists.querySelectorAll('[data-list]')) list.hidden = list.dataset.list !== tab;
  }

  function render() {
    recordings = app.studio.tracks.map(pieceFromTrack).filter(Boolean).map((piece) => ({ ...piece, info: 'im Studio aufgenommen' }));
    $('song-list').innerHTML = [...BUILT_IN].sort((a, b) => a.level - b.level).map(row).join('');
    $('import-list').innerHTML = imports.filter((p) => !special.has(p.id)).map(row).join('');
    special.render();
    $('own-list').innerHTML = recordings.map(row).join('');
    renderShared();
  }

  /* ---------- Songs für alle ---------- */
  function renderShared() {
    if (isOnline()) $('song-privacy').textContent = 'Titel, Noten und dein Name erscheinen sofort bei allen, die Aufnahme bleibt auf deinem Handy.';
    const mine = new Set(imports.map((piece) => piece.shared?.id));
    const others = shared.filter(({ id }) => !mine.has(id));
    $('shared-hint').hidden = others.length > 0;
    $('shared-list').innerHTML = others.map(({ id, title, name }) => row({ id: `alle-${id}`, name: title, info: name && `von ${name}` })).join('');
  }

  /** Neue Songs zeigen und eigene nachreichen, die ohne Netz liegen geblieben sind. */
  async function refreshShared() {
    if (!isOnline() || document.hidden) return;
    await Promise.all(imports.filter((piece) => piece.shared === false).map(share));
    try {
      shared = await listSongs();
      renderShared();
    } catch (error) {
      console.warn('Songs von allen nicht geladen:', error); // die alte Liste bleibt stehen
    }
  }

  async function share(piece) {
    piece.shared = undefined; // unterwegs, damit er nicht doppelt losgeht
    try {
      piece.shared = await publish(piece);
    } catch (error) {
      console.warn('Song nicht für alle gespeichert:', error);
      if (error.status === 413) app.toast('Der Song ist zu groß, um ihn allen zu zeigen.');
      else piece.shared = false;
    }
    saveJson(IMPORTS_KEY, imports);
  }

  async function openShared(id) {
    try {
      const piece = await getSong(id);
      if (!isPiece(piece)) throw new Error('Song beschädigt');
      open(piece);
    } catch (error) {
      console.warn('Song nicht geladen:', error);
      app.toast(error.status === 404 ? 'Diesen Song gibt es nicht mehr.' : 'Der Song ist nicht angekommen. Versuch es nochmal.');
      refreshShared();
    }
  }

  function open(piece) {
    log(`Übt: ${piece.name}`);
    practice.open(piece);
    location.hash = 'lesson';
  }

  /**
   * Öffnet ein Stück. Stammen seine Noten aus einer älteren Suche, kann der Nutzer sie vorher aus dem Original neu machen lassen.
   * Fertige Noten aus „Manuel Spezial“ kommen ohne Frage, außer er hat selbst welche verbessert.
   */
  async function renew(piece) {
    if (piece.original && (piece.search ?? 1) < SEARCH) {
      const wanted = (special.has(piece.id) && !piece.edited) || confirm('Tarab erkennt Songs jetzt besser und wählt ein passendes Instrument. Noten neu suchen? Noten, die du selbst verbessert hast, werden dabei ersetzt.');
      const ready = wanted && await special.notes(piece.id);
      const sound = wanted && !ready && await app.originals.whole(soundOf(piece.id));
      const better = ready || sound && await withMelody(app, sound.samples, sound.rate, (found) => pieceFromSound(piece.name, found));
      if (better) Object.assign(piece, better, { id: piece.id, edited: false });
      if (better || !sound) piece.search = SEARCH; // abgebrochen oder gescheitert: beim nächsten Öffnen nochmal fragen
      saveJson(IMPORTS_KEY, imports);
    }
    open(piece);
  }

  lists.addEventListener('click', (e) => {
    const { id, remove } = e.target.closest('button')?.dataset ?? {};
    if (id?.startsWith('alle-')) openShared(id.slice(5));
    else if (special.has(id)) openPart(id);
    else if (id) renew([...BUILT_IN, ...imports, ...recordings].find((p) => p.id === id));
    if (!remove) return;
    const gone = imports.find((p) => p.id === remove);
    if (!confirm(gone.shared ? 'Diesen Song löschen? Er verschwindet dann auch bei allen anderen.' : 'Diesen Song löschen?')) return;
    if (gone.shared) withdraw(gone.shared).catch(() => app.toast('Kein Netz: Bei den anderen bleibt der Song stehen.'));
    imports = imports.filter((p) => p.id !== remove);
    saveJson(IMPORTS_KEY, imports);
    tidy();
    render();
  });

  /** sound = { samples, rate }: die Aufnahme, aus der die Noten stammen */
  async function add(piece, sound) {
    const id = `import-${Date.now()}`;
    const kept = !sound || await app.originals.add(id, sound.samples, sound.rate);
    imports = [{ ...piece, id, imported: true, original: Boolean(sound) || undefined, shared: isOnline() ? false : undefined }, ...imports];
    if (!saveJson(IMPORTS_KEY, imports) || !kept) app.toast('Der Speicher ist voll. Der Song bleibt nur bis zum Schließen.');
    log(`Song hochgeladen: ${piece.name}`);
    if (isOnline()) share(imports[0]);
    tab = 'own'; // dort steht er beim Zurückkommen
    open(imports[0]);
  }

  /** Melodie aus einem Ausschnitt suchen und als Übung öffnen. */
  const learnSound = (name, samples, rate) => withMelody(app, samples, rate, async (found) => {
    const piece = pieceFromSound(name, found);
    if (piece) await add(piece, { samples, rate });
    else app.toast('Hier war keine klare Melodie zu hören. Nimm eine Stelle, an der ein Instrument oder eine Stimme vorn liegt.');
  });

  const special = initSpecial(app, stars);

  function openNew(piece) {
    imports = [...imports, { ...piece, imported: true, original: true }];
    if (!saveJson(IMPORTS_KEY, imports)) app.toast('Der Speicher ist voll. Die Noten bleiben nur bis zum Schließen.');
    open(imports.at(-1));
  }

  /** Ein Teil aus „Manuel Spezial“. Ohne fertige Noten entstehen sie beim ersten Öffnen. Er geht nicht an alle. */
  async function openPart(id) {
    if (!await special.bring(id)) return;
    const known = imports.find((piece) => piece.id === id);
    if (known) { renew(known); return; }
    const ready = await special.notes(id);
    if (ready) { openNew({ ...ready, id }); return; }
    const { title, sound: file } = PARTS.find((part) => part.id === id);
    const slow = setTimeout(app.toast, 300, 'Einen Moment, das Lied wird geöffnet …');
    const sound = await app.originals.whole(file);
    clearTimeout(slow);
    if (!sound) { app.toast('Das Lied ist nicht mehr da. Tipp es nochmal an.'); special.refresh(); return; }
    await withMelody(app, sound.samples, sound.rate, (found) => {
      const piece = pieceFromSound(title, found);
      if (piece) openNew({ ...piece, id });
      else app.toast('Hier war keine klare Melodie zu hören.');
    });
  }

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
  return {
    learn: {
      show() {
        showTab();
        render();
        special.refresh();
        refreshShared();
        news = setInterval(refreshShared, NEWS);
      },
      hide() {
        clearInterval(news);
        take.cancel();
      },
      busy: take.running,
    },
    lesson: practice,
  };
}
