// Soundboard: Rufe, Melodien und Einzelschläge auf Knopfdruck, dazu eigene Boards mit Klängen vom Handy.
import { OwnBoards } from '../own-boards.js';
import { CLIPS } from '../samples.js';
import { PHRASES } from '../theory.js';
import { $, chips, escape, quickTaps } from './dom.js';
import { initTake, readSound, titleOf } from './sound-input.js';

const WOOL = [['#8f1a26'], ['#22306b'], ['#0c5a5c'], ['#fdf1dc', '#241009'], ['#a8431c'], ['#5b2417']];
const SINGLE_HITS = [['clap', 'Klatschen', 'تصفيق'], ['tabl', 'Tabl', 'طبل'], ['sagatOpen', 'Sagat', 'صاجات'], ['riqJingle', 'Riq', 'رق']];
const FIRST = ['ruf', 'partyLauf', 'zaghrouta', 'wirbel', 'partyAntwort', 'pfiff', 'mijwizTanz', 'jubel', 'partyTriller']; // das Tanzbare vorn
const rank = ({ id }) => (FIRST.includes(id) ? FIRST.indexOf(id) : FIRST.length);
const COMMON = [
  ...Object.entries(CLIPS).map(([id, c]) => ({ type: 'clip', id, name: c.name, ar: c.ar })),
  ...PHRASES.map((p) => ({ type: 'phrase', id: p.id, name: p.name, ar: p.ar })),
  ...SINGLE_HITS.map(([id, name, ar]) => ({ type: 'hit', id, name, ar })),
].sort((a, b) => rank(a) - rank(b));

const ALL = 'alle';
const NEW = 'neu';
const MAX_TAKE = 20; // Sekunden
const LONGEST_CLIP = 10; // Sekunden je Klang
const NAME_LENGTH = 28;

export function initBoard(app) {
  const own = new OwnBoards(app.engine);
  const playing = new Map(); // Pad -> { handle, timer }
  let board; // geöffnetes eigenes Board, sonst das allgemeine
  let pads = [];
  let editing = false;

  const padHtml = (pad, i) => {
    const [yarn, ink] = WOOL[i % WOOL.length];
    return `<button class="pad" data-i="${i}" style="--yarn:${yarn}${ink ? `;--on-yarn:${ink}` : ''}">${pad.ar ? `<span lang="ar">${escape(pad.ar)}</span>` : ''}${escape(pad.name)}</button>`;
  };

  function render() {
    for (const button of [...playing.keys()]) { playing.get(button).handle.stop(); finish(button); }
    pads = board ? board.clips.map((c) => ({ ...c, type: 'clip' })) : COMMON;
    $('board').classList.toggle('editing', editing);
    $('pads').innerHTML = pads.map(padHtml).join('');
    $('pads').scrollTop = 0;
    $('board-tools').hidden = !board;
    $('board-edit').hidden = !board;
    $('board-edit').textContent = editing ? 'Fertig' : 'Ändern';
    $('board-add').hidden = editing;
    $('board-manage').hidden = !editing;
    $('board-hint').innerHTML = !board ? `Melodien folgen der Tonleiter vom Keyboard: <b>${app.maqam.name}</b>`
      : editing ? (pads.length ? 'Tippe auf einen Klang, um ihn zu löschen.' : '')
        : 'Nimm dich selbst auf oder öffne eine Tondatei. Alles bleibt nur auf deinem Handy.';
    $('board-record').textContent = take.running() ? 'Stopp' : 'Aufnehmen';
    $('board-record').setAttribute('aria-pressed', take.running());
  }

  function showChips() {
    const items = [{ id: ALL, name: 'Allgemein', ar: 'عام' }, ...own.list, { id: NEW, name: '+ Eigenes Board' }];
    chips($('board-chips'), items, board?.id ?? ALL, (id) => {
      take.cancel();
      editing = false;
      if (id === NEW) {
        const name = ask('Wie soll dein Board heißen?', '');
        if (name) board = own.add(name);
        showChips();
      } else board = own.find(id);
      render();
    });
  }

  const ask = (question, value) => prompt(question, value)?.trim().slice(0, NAME_LENGTH);

  // ---------- Klänge hinzufügen ----------

  // Das Lesen einer Datei dauert, inzwischen kann ein anderes Board offen sein: target ist das, für das sie gewählt wurde
  const cut = (target, name, samples, rate) => app.cut(name, samples, rate, { longest: LONGEST_CLIP, onSave: (...clip) => save(target, ...clip) });

  async function save(target, name, samples, rate) {
    const saving = own.addClip(target, name, samples, rate);
    render();
    if (!await saving) app.toast('Der Speicher ist voll oder gesperrt. Der Klang bleibt nur bis zum Schließen.');
  }

  const take = initTake(app, {
    longest: MAX_TAKE,
    headphones: false,
    onChange: render,
    onSound: (samples, rate) => cut(board, `Klang ${board.clips.length + 1}`, samples, rate),
  });

  $('board-file').addEventListener('change', async (e) => {
    const [file] = e.target.files;
    e.target.value = ''; // dieselbe Datei darf nochmal gewählt werden
    if (!file) return;
    const target = board;
    try {
      const { samples, rate } = await readSound(app.ctx, file);
      cut(target, titleOf(file, NAME_LENGTH), samples, rate);
    } catch (error) {
      console.warn('Tondatei nicht lesbar:', error);
      app.toast(error.message);
    }
  });

  $('board-record').addEventListener('click', take.toggle);
  $('board-edit').addEventListener('click', () => {
    editing = !editing;
    take.cancel();
    render();
  });
  $('board-rename').addEventListener('click', () => {
    const name = ask('Neuer Name für dein Board', board.name);
    if (name) { own.rename(board, name); showChips(); }
  });
  $('board-remove').addEventListener('click', () => {
    if (!confirm(`„${board.name}“ mit allen Klängen löschen?`)) return;
    own.remove(board);
    board = undefined;
    showChips();
    render();
  });

  // ---------- Spielen ----------

  let bubbleTimer;
  function say(text) {
    const bubble = $('bubble');
    bubble.hidden = true;
    void bubble.offsetWidth; // Animation neu starten
    bubble.textContent = text;
    bubble.hidden = false;
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => { bubble.hidden = true; }, 1600);
  }

  function finish(button) {
    clearTimeout(playing.get(button)?.timer);
    playing.delete(button);
    button.classList.remove('on');
  }

  app.engine.addEventListener('silence', () => [...playing.keys()].forEach(finish)); // z. B. Aufnahme gestoppt

  // Zweites Tippen auf ein laufendes Pad hält es an
  quickTaps($('pads'), '.pad', (button) => {
    if (editing) return;
    const pad = pads[button.dataset.i];
    if (playing.has(button)) { playing.get(button).handle.stop(); finish(button); return; }
    say(pad.ar ?? pad.name);
    if (pad.type === 'hit') { app.studio.capture.hit(pad.id, .95); return; }
    const clip = pad.type === 'clip';
    const handle = clip ? app.studio.capture.clip(pad.id) : app.studio.capture.phrase(pad.id, app.maqam);
    const seconds = clip ? app.engine.describe(pad).seconds : handle.duration;
    button.classList.add('on');
    playing.set(button, { handle, timer: setTimeout(finish, seconds * 1000, button) });
  });

  $('pads').addEventListener('click', (e) => {
    const pad = editing && pads[e.target.closest('.pad')?.dataset.i];
    if (!pad || !confirm(`„${pad.name}“ löschen? In deinen Songs bleibt die Stelle dann still.`)) return;
    own.removeClip(board, pad.id);
    render();
  });

  showChips();
  own.restore();
  return { show: render, hide: take.cancel, busy: take.running };
}
