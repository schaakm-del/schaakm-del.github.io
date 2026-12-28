// Soundboard: Rufe, Melodien und Einzelschläge auf Knopfdruck, dazu eigene Boards mit Klängen vom Handy.
import { OwnBoards } from '../own-boards.js';
import { CLIPS } from '../samples.js';
import { PHRASES } from '../theory.js';
import { $, chips, escape, quickTaps } from './dom.js';
import { calm, rise } from './motion.js';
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
const EARLY = .06; // Sekunden vor dem Ende eines Klangs, in denen seine Wiederholung geplant wird
const OVERLAP = .02; // Sekunden, die ein Klang in den nächsten Schlag ragen darf

export function initBoard(app) {
  const own = new OwnBoards(app.engine);
  const playing = new Map(); // Pad -> { handle, timer, fill, loop }
  const stage = $('board').querySelector('.stage');
  let board; // geöffnetes eigenes Board, sonst das allgemeine
  let pads = [];
  let editing = false;

  const padHtml = (pad, i) => {
    const [yarn, ink] = WOOL[i % WOOL.length];
    return `<button class="pad" data-i="${i}" style="--yarn:${yarn}${ink ? `;--on-yarn:${ink}` : ''}">${pad.ar ? `<span lang="ar">${escape(pad.ar)}</span>` : ''}${escape(pad.name)}</button>`;
  };

  function render() {
    [...playing.keys()].forEach(halt);
    pads = board ? board.clips.map((c) => ({ ...c, type: 'clip' })) : COMMON;
    $('board').classList.toggle('editing', editing);
    $('pads').innerHTML = pads.map(padHtml).join('');
    $('pads').scrollTop = 0;
    $('board-tools').hidden = !board;
    $('board-edit').hidden = !board;
    $('board-edit').textContent = editing ? 'Fertig' : 'Ändern';
    $('board-add').hidden = editing;
    $('board-manage').hidden = !editing;
    $('board-hint').innerHTML = !board ? `Halten wiederholt den Klang. Tonleiter: <b>${app.maqam.name}</b>`
      : editing ? (pads.length ? 'Tippe auf einen Klang, um ihn zu löschen.' : '')
        : `${pads.length ? 'Halten wiederholt den Klang.' : 'Nimm dich selbst auf oder öffne eine Tondatei.'} Alles bleibt nur auf deinem Handy.`;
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
      const { samples, rate } = await readSound(app, file);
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
    const { timer, fill } = playing.get(button) ?? {};
    clearTimeout(timer);
    fill?.cancel();
    playing.delete(button);
    button.classList.remove('on', 'loop');
  }

  function halt(button) {
    playing.get(button).handle?.stop();
    finish(button);
  }

  /** Spielt ein Pad sofort oder, mit after, ab dieser Audio-Zeit: dann auf dem nächsten Schlag, wenn ein Beat läuft. */
  function play(button, after) {
    const { ctx, engine, maqam, studio } = app;
    const pad = pads[button.dataset.i];
    const entry = playing.get(button);
    let start = after === undefined ? undefined : studio.grid(after).when;
    if (pad.type === 'hit') studio.capture.hit(pad.id, .95, start);
    else entry.handle = pad.type === 'clip' ? studio.capture.clip(pad.id, start) : studio.capture.phrase(pad.id, maqam, after);
    start ??= ctx.currentTime;
    const end = entry.handle?.end ?? start + engine.describe(pad).seconds;

    entry.timer = setTimeout(() => (entry.loop ? play(button, end - OVERLAP) : finish(button)), (end - ctx.currentTime - EARLY) * 1000);
    const { left, width } = button.getBoundingClientRect();
    rise(stage, left + width / 2 - stage.getBoundingClientRect().left, WOOL[button.dataset.i % WOOL.length][0]);
    if (calm) return;
    entry.fill?.cancel();
    entry.fill = button.animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], {
      delay: (start - ctx.currentTime) * 1000, duration: (end - start) * 1000, pseudoElement: '::before',
    });
  }

  app.engine.addEventListener('silence', () => [...playing.keys()].forEach(finish)); // z. B. Aufnahme gestoppt

  /** Startet das Pad und meldet es; ein laufendes hält an. Einzelne Schläge lassen sich beliebig schnell wiederholen. */
  function tap(button) {
    if (editing) return false;
    const pad = pads[button.dataset.i];
    const before = playing.get(button);
    if (before) halt(button);
    if (before && (before.loop || pad.type !== 'hit')) return false;
    button.classList.add('on');
    playing.set(button, {});
    say(pad.ar ?? pad.name);
    play(button);
    return true;
  }

  /** Gehalten wiederholt sich das Pad, bis man es antippt oder die Seite verlässt. */
  function repeat(button) {
    if (!playing.has(button)) tap(button); // war kürzer als das Halten
    playing.get(button).loop = true;
    button.classList.add('loop');
    say('Wiederholt sich');
  }

  quickTaps($('pads'), '.pad', tap, repeat);

  $('pads').addEventListener('click', (e) => {
    const pad = editing && pads[e.target.closest('.pad')?.dataset.i];
    if (!pad || !confirm(`„${pad.name}“ löschen? In deinen Songs bleibt die Stelle dann still.`)) return;
    own.removeClip(board, pad.id);
    render();
  });

  showChips();
  own.restore();
  return {
    show: render,
    hide() {
      take.cancel();
      for (const entry of playing.values()) entry.loop = false; // der letzte Durchgang klingt aus
    },
    busy: take.running,
  };
}
