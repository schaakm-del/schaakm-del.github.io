// Trommeln: Der Klang hängt davon ab, wo man das Fell trifft; gehalten wird daraus ein Wirbel. Läuft der Beat, leuchten die Zonen mit.
import { flutter } from '../held.js';
import { HITS } from '../samples.js';
import { $, chips } from './dom.js';
import { rise, still, tilt } from './motion.js';

const C = 200;
const HOLD = 220; // Millisekunden, nach denen aus dem Schlag ein Wirbel wird
const ACCENT = .85; // Stärke der betonten Schläge im Wirbel
const WOOL = ['#fdf1dc', '#eda43a', '#49b3a6', '#7f9be0']; // Farbe der aufsteigenden Knoten je Zone

const at = (r, deg) => {
  const a = (deg - 90) * Math.PI / 180;
  return `${(C + r * Math.cos(a)).toFixed(1)} ${(C + r * Math.sin(a)).toFixed(1)}`;
};
// Ringstück von Winkel a bis b (0 Grad = oben, im Uhrzeigersinn)
const ring = (r0, r1, a, b) => `M${at(r1, a)} A${r1} ${r1} 0 ${b - a > 180 ? 1 : 0} 1 ${at(r1, b)} L${at(r0, b)} A${r0} ${r0} 0 ${b - a > 180 ? 1 : 0} 0 ${at(r0, a)} Z`;
const disc = (r, x = C, y = C, turn = 0) => `M${x - r} ${y} a${r} ${r} 0 1 ${turn} ${2 * r} 0 a${r} ${r} 0 1 ${turn} ${-2 * r} 0`;
const hoop = (r0, r1) => disc(r1) + disc(r0, C, C, 1); // gegenläufig gezeichnet, deshalb bleibt die Mitte frei

// Perlmutt-Einlegearbeit am Rand der Darbuka
const inlay = Array.from({ length: 36 }, (_, i) => `<path d="M${at(172, i * 10)} L${at(194, i * 10 + 5)} L${at(172, i * 10 + 10)} Z" fill="${i % 2 ? '#fdf1dc' : '#eda43a'}"/>`).join('');
// Schellenpaare der Riq
const jingles = Array.from({ length: 5 }, (_, i) => `<g transform="rotate(${i * 72} 200 200)"><rect x="172" y="4" width="56" height="26" rx="4" fill="#2c130f"/><ellipse cx="200" cy="13" rx="23" ry="6" fill="#f6c063"/><ellipse cx="200" cy="22" rx="23" ry="6" fill="#d58a2c"/></g>`).join('');
// Ziernägel, mit denen das Fell am Rahmen der Daf sitzt
const studs = Array.from({ length: 28 }, (_, i) => `<circle cx="200" cy="12" r="4.5" fill="#f6c063" transform="rotate(${i * 360 / 28} 200 200)"/>`).join('');

// depth: Höhe des Kessels in Pixeln, side: seine Farbe
const DRUMS = {
  darbuka: {
    name: 'Darbuka', ar: 'دربوكة', depth: 44, side: '#1d5a74',
    back: `<circle cx="200" cy="200" r="199" fill="#12384a"/>${inlay}<circle cx="200" cy="200" r="170" fill="#c98d3a"/>`,
    zones: [
      ['ka', ring(82, 164, 180, 315), '#f3e3c4', 92, 226], ['snap', ring(82, 164, -45, 45), '#ead4ac', 200, 88],
      ['tek', ring(82, 164, 45, 180), '#f3e3c4', 308, 226], ['dum', disc(78), '#fff6e2', 200, 200],
    ],
  },
  riq: {
    name: 'Riq', ar: 'رق', depth: 24, side: '#a65f28',
    back: `<circle cx="200" cy="200" r="199" fill="#8a4a1c"/>`,
    zones: [
      ['riqJingle', hoop(140, 197), '#c98d3a', 200, 363], ['riqTek', hoop(76, 136), '#f3e3c4', 200, 94],
      ['riqDum', disc(72), '#fff6e2', 200, 200],
    ],
    front: jingles,
  },
  sagat: {
    name: 'Sagat', ar: 'صاجات', depth: 20, side: '#a9641a', body: [disc(96, 100, 200), disc(96, 300, 200)],
    back: '',
    zones: [['sagatOpen', disc(96, 100, 200), '#f6c063', 100, 200], ['sagatClosed', disc(96, 300, 200), '#d58a2c', 300, 200]],
    front: [100, 300].map((x) => `<circle cx="${x}" cy="200" r="82" fill="none" stroke="#a9641a" stroke-width="3" pointer-events="none"/><circle cx="${x}" cy="152" r="9" fill="#2c130f" pointer-events="none"/>`).join(''),
  },
  tabl: {
    name: 'Tabl', ar: 'طبل', depth: 48, side: '#7a3a1c',
    back: '<circle cx="200" cy="200" r="199" fill="#2c130f"/>',
    zones: [['tablTek', hoop(112, 192), '#eda43a', 200, 52], ['tabl', disc(108), '#fff6e2', 200, 200]],
  },
  daf: {
    name: 'Daf', ar: 'دف', depth: 20, side: '#a65f28',
    back: `<circle cx="200" cy="200" r="199" fill="#7a3f1a"/>${studs}`,
    zones: [['dafTek', hoop(100, 180), '#ead4ac', 200, 56], ['dafDum', disc(96), '#fff6e2', 200, 200]],
  },
  kit: {
    name: 'Schlagzeug', ar: 'درامز', depth: 30, side: '#1d5a74',
    back: '<circle cx="200" cy="200" r="199" fill="#12384a"/>',
    zones: [
      ['snare', ring(84, 194, -60, 60), '#f7d678', 200, 60], ['hihat', ring(84, 194, 60, 180), '#b9c8f2', 318, 268],
      ['clap', ring(84, 194, 180, 300), '#f0a9c4', 82, 268], ['kick', disc(80), '#f09a92', 200, 200],
    ],
  },
};

// Licht von links oben auf dem Fell, dunkle Flanken am Kessel
const LIGHT = `<defs><radialGradient id="drum-light" cx=".36" cy=".28" r=".8"><stop stop-color="#fff" stop-opacity=".5"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset=".6" stop-opacity="0"/><stop offset="1" stop-opacity=".3"/></radialGradient>
<linearGradient id="drum-side"><stop stop-opacity=".55"/><stop offset=".38" stop-color="#fff" stop-opacity=".14"/><stop offset="1" stop-opacity=".7"/></linearGradient></defs>`;

export function initDrums(app) {
  const root = $('skin');
  const stage = $('drums').querySelector('.stage');
  let zones; // Schlagzonen der gezeigten Trommel
  let drum;

  function render(id) {
    const { name, back, front = '', depth, side, body = [disc(199)] } = DRUMS[id];
    zones = DRUMS[id].zones;
    root.innerHTML = `<div class="drum" style="--depth:${depth}px">
      <svg class="body" viewBox="0 0 400 400" aria-hidden="true">${LIGHT}${body.map((d) => `<path d="${d}" fill="${side}"/><path d="${d}" fill="url(#drum-side)"/>`).join('')}</svg>
      <svg viewBox="0 0 400 400" role="group" aria-label="${name}">${back}${zones.map(([hit, d, fill]) => `<path class="zone" data-hit="${hit}" d="${d}" fill="${fill}" stroke="#2c130f33" stroke-width="2" role="button" tabindex="0" aria-label="${HITS[hit].name}"/>`).join('')}
      ${body.map((d) => `<path d="${d}" fill="url(#drum-light)" pointer-events="none"/>`).join('')}
      ${zones.map(([hit, , , x, y]) => `<text x="${x}" y="${y}" font-size="30" fill="#241009">${HITS[hit].name}</text><text x="${x}" y="${y + 24}" font-size="21" fill="#4a0a11" lang="ar">${HITS[hit].ar}</text>`).join('')}${front}</svg></div>`;
    drum = root.firstElementChild;
  }

  function flash(hit) {
    const zone = root.querySelector(`[data-hit="${hit}"]`);
    zone.classList.add('hit');
    setTimeout(() => zone.classList.remove('hit'), 90);
  }

  /** Ein Schlag ohne Finger trifft die Zone dort, wo ihr Name steht. */
  function strike([hit, , , x, y], deg) {
    flash(hit);
    tilt(drum, x / C - 1, y / C - 1, deg);
  }

  function ripple(x, y) {
    const dot = document.createElement('i');
    dot.className = 'ripple';
    dot.style.translate = `${x}px ${y}px`;
    dot.addEventListener('animationend', () => dot.remove());
    root.append(dot);
  }

  /** Ein Fingerschlag dort, wo der Finger gerade ist. when = vorausgeplante Audio-Zeit, sonst sofort. */
  function touch({ x, y }, { vel = .95, deg = 12, when } = {}) {
    const hit = document.elementFromPoint(x, y)?.dataset.hit;
    if (!hit) return false;
    app.studio.capture.hit(hit, vel, when);
    const box = root.getBoundingClientRect();
    const [dx, dy] = [x - box.left - box.width / 2, y - box.top - box.height / 2];
    const radius = Math.min(box.width, box.height) / 2;
    flash(hit);
    tilt(drum, dx / radius, dy / radius, deg);
    if (vel < ACCENT) return true; // die leise Hand im Wirbel bleibt ohne Bild, sonst wird es zu viel
    ripple(dx, dy);
    rise(stage, x - stage.getBoundingClientRect().left, WOOL[zones.findIndex(([id]) => id === hit)]);
    return true;
  }

  // Zwei Hände im Wechsel, im Takt des Beats. Der Wirbel folgt dem Finger von Zone zu Zone
  const roll = (finger) => flutter(app.ctx, app.studio, (when, odd) => touch(finger, { vel: odd ? ACCENT - .15 : ACCENT, deg: 5, when }));

  const fingers = new Map(); // pointerId -> { x, y, timer, stop }
  function lift(id) {
    const finger = fingers.get(id);
    fingers.delete(id);
    clearTimeout(finger?.timer);
    finger?.stop?.();
  }
  root.addEventListener('pointerdown', (e) => {
    still(drum); // schnelle Wirbel treffen die ruhende Trommel, nicht die noch gekippte
    const finger = { x: e.clientX, y: e.clientY };
    if (e.button !== 0 || !touch(finger)) return;
    root.setPointerCapture(e.pointerId);
    finger.timer = setTimeout(() => { finger.stop = roll(finger); }, HOLD);
    fingers.set(e.pointerId, finger);
  });
  root.addEventListener('pointermove', (e) => {
    const finger = fingers.get(e.pointerId);
    if (finger) [finger.x, finger.y] = [e.clientX, e.clientY];
  });
  for (const type of ['pointerup', 'pointercancel']) root.addEventListener(type, (e) => lift(e.pointerId));
  const rest = () => [...fingers.keys()].forEach(lift);
  app.engine.addEventListener('silence', rest); // z. B. Aufnahme gestoppt

  root.addEventListener('keydown', (e) => {
    const { hit } = e.target.dataset;
    if (!hit || e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    app.studio.capture.hit(hit, .95);
    strike(zones.find(([id]) => id === hit), 12);
  });
  app.beat.addEventListener('step', ({ detail }) => {
    if ($('drums').hidden) return;
    for (const zone of zones) if (app.beat.tracks[zone[0]]?.[detail.step]) strike(zone, 5); // nicht jeder Schlag hat hier eine Zone
  });

  chips($('drum-chips'), Object.entries(DRUMS).map(([id, d]) => ({ id, name: d.name, ar: d.ar })), 'darbuka', render);
  render('darbuka');
  return { hide: rest };
}
