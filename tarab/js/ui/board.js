// Soundboard: Rufe, Melodien und Einzelschläge auf Knopfdruck; das Tanzbare steht vorn.
import { CLIPS } from '../samples.js';
import { PHRASES } from '../theory.js';
import { $ } from './dom.js';

const WOOL = [['#8f1a26'], ['#22306b'], ['#0c5a5c'], ['#fdf1dc', '#241009'], ['#a8431c'], ['#5b2417']];
const SINGLE_HITS = [['clap', 'Klatschen', 'تصفيق'], ['tabl', 'Tabl', 'طبل'], ['sagatOpen', 'Sagat', 'صاجات'], ['riqJingle', 'Riq', 'رق']];
const FIRST = ['ruf', 'partyLauf', 'zaghrouta', 'wirbel', 'partyAntwort', 'pfiff', 'mijwizTanz', 'jubel', 'partyTriller'];
const rank = ({ id }) => (FIRST.includes(id) ? FIRST.indexOf(id) : FIRST.length);

export function initBoard(app) {
  const pads = [
    ...Object.entries(CLIPS).map(([id, c]) => ({ type: 'clip', id, name: c.name, ar: c.ar })),
    ...PHRASES.map((p) => ({ type: 'phrase', id: p.id, name: p.name, ar: p.ar })),
    ...SINGLE_HITS.map(([id, name, ar]) => ({ type: 'hit', id, name, ar })),
  ].sort((a, b) => rank(a) - rank(b));
  const playing = new Map(); // Pad -> { handle, timer }

  $('pads').innerHTML = pads.map((p, i) => {
    const [yarn, ink] = WOOL[i % WOOL.length];
    return `<button class="pad" data-i="${i}" style="--yarn:${yarn}${ink ? `;--on-yarn:${ink}` : ''}"><span lang="ar">${p.ar}</span>${p.name}</button>`;
  }).join('');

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

  // Zweites Tippen auf ein laufendes Pad hält es an
  $('pads').addEventListener('click', (e) => {
    const button = e.target.closest('.pad');
    if (!button) return;
    const pad = pads[button.dataset.i];
    if (playing.has(button)) { playing.get(button).handle.stop(); finish(button); return; }
    say(pad.ar);
    if (pad.type === 'hit') { app.studio.capture.hit(pad.id, .95); return; }
    const clip = pad.type === 'clip';
    const handle = clip ? app.studio.capture.clip(pad.id) : app.studio.capture.phrase(pad.id, app.maqam);
    const seconds = clip ? app.engine.describe(pad).seconds : handle.duration;
    button.classList.add('on');
    playing.set(button, { handle, timer: setTimeout(finish, seconds * 1000, button) });
  });

  return { show() { $('board-maqam').textContent = app.maqam.name; } };
}
