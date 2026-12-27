// Trommeln: Der Klang hängt davon ab, wo man das Fell trifft. Läuft der Beat, leuchten die Zonen mit.
import { HITS } from '../samples.js';
import { TRACKS } from '../theory.js';
import { $, chips } from './dom.js';

const C = 200;

const at = (r, deg) => {
  const a = (deg - 90) * Math.PI / 180;
  return `${(C + r * Math.cos(a)).toFixed(1)} ${(C + r * Math.sin(a)).toFixed(1)}`;
};
// Ringstück von Winkel a bis b (0 Grad = oben, im Uhrzeigersinn)
const ring = (r0, r1, a, b) => `M${at(r1, a)} A${r1} ${r1} 0 ${b - a > 180 ? 1 : 0} 1 ${at(r1, b)} L${at(r0, b)} A${r0} ${r0} 0 ${b - a > 180 ? 1 : 0} 0 ${at(r0, a)} Z`;
const disc = (r, x = C, y = C) => `M${x - r} ${y} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;

// Perlmutt-Einlegearbeit am Rand der Darbuka
const inlay = Array.from({ length: 36 }, (_, i) => `<path d="M${at(172, i * 10)} L${at(194, i * 10 + 5)} L${at(172, i * 10 + 10)} Z" fill="${i % 2 ? '#fdf1dc' : '#eda43a'}"/>`).join('');
// Schellenpaare der Riq
const jingles = Array.from({ length: 5 }, (_, i) => `<g transform="rotate(${i * 72} 200 200)"><rect x="172" y="4" width="56" height="26" rx="4" fill="#2c130f"/><ellipse cx="200" cy="13" rx="23" ry="6" fill="#f6c063"/><ellipse cx="200" cy="22" rx="23" ry="6" fill="#d58a2c"/></g>`).join('');
// Ziernägel, mit denen das Fell am Rahmen der Daf sitzt
const studs = Array.from({ length: 28 }, (_, i) => `<circle cx="200" cy="12" r="4.5" fill="#f6c063" transform="rotate(${i * 360 / 28} 200 200)"/>`).join('');

const DRUMS = {
  darbuka: {
    name: 'Darbuka', ar: 'دربوكة',
    back: `<circle cx="200" cy="200" r="199" fill="#12384a"/>${inlay}<circle cx="200" cy="200" r="170" fill="#c98d3a"/>`,
    zones: [
      ['ka', ring(82, 164, 180, 315), '#f3e3c4', 92, 226], ['snap', ring(82, 164, -45, 45), '#ead4ac', 200, 88],
      ['tek', ring(82, 164, 45, 180), '#f3e3c4', 308, 226], ['dum', disc(78), '#fff6e2', 200, 200],
    ],
  },
  riq: {
    name: 'Riq', ar: 'رق',
    back: `<circle cx="200" cy="200" r="199" fill="#8a4a1c"/>`,
    zones: [
      ['riqJingle', ring(150, 197, 0, 359.9), '#a65f28', 200, 376], ['riqTek', ring(76, 146, 0, 359.9), '#f3e3c4', 200, 92],
      ['riqDum', disc(72), '#fff6e2', 200, 200],
    ],
    front: jingles,
  },
  sagat: {
    name: 'Sagat', ar: 'صاجات',
    back: '',
    zones: [['sagatOpen', disc(96, 100, 200), '#f6c063', 100, 200], ['sagatClosed', disc(96, 300, 200), '#d58a2c', 300, 200]],
    front: [100, 300].map((x) => `<circle cx="${x}" cy="200" r="82" fill="none" stroke="#a9641a" stroke-width="3" pointer-events="none"/><circle cx="${x}" cy="152" r="9" fill="#2c130f" pointer-events="none"/>`).join(''),
  },
  tabl: {
    name: 'Tabl', ar: 'طبل',
    back: '<circle cx="200" cy="200" r="199" fill="#2c130f"/>',
    zones: [['tablTek', ring(112, 192, 0, 359.9), '#eda43a', 200, 52], ['tabl', disc(108), '#fff6e2', 200, 200]],
  },
  daf: {
    name: 'Daf', ar: 'دف',
    back: `<circle cx="200" cy="200" r="199" fill="#7a3f1a"/>${studs}`,
    zones: [['dafTek', ring(100, 180, 180, 539.9), '#ead4ac', 200, 56], ['dafDum', disc(96), '#fff6e2', 200, 200]],
  },
  kit: {
    name: 'Schlagzeug', ar: 'درامز',
    back: '<circle cx="200" cy="200" r="199" fill="#12384a"/>',
    zones: [
      ['snare', ring(84, 194, -60, 60), '#f7d678', 200, 60], ['hihat', ring(84, 194, 60, 180), '#b9c8f2', 318, 268],
      ['clap', ring(84, 194, 180, 300), '#f0a9c4', 82, 268], ['kick', disc(80), '#f09a92', 200, 200],
    ],
  },
};

export function initDrums(app) {
  const root = $('skin');

  function render(id) {
    const { back, zones, front = '' } = DRUMS[id];
    root.innerHTML = `<svg viewBox="0 0 400 400" role="group" aria-label="${DRUMS[id].name}"><g class="shell">${back}${zones.map(([hit, d, fill, x, y]) => `<path class="zone" data-hit="${hit}" d="${d}" fill="${fill}" stroke="#2c130f33" stroke-width="2" role="button" tabindex="0" aria-label="${HITS[hit].name}"/><text x="${x}" y="${y}" font-size="30" fill="#241009">${HITS[hit].name}</text><text x="${x}" y="${y + 24}" font-size="21" fill="#8f1a26" lang="ar">${HITS[hit].ar}</text>`).join('')}${front}</g><g class="ripples"></g></svg>`;
  }

  function flash(hit) {
    const zone = root.querySelector(`[data-hit="${hit}"]`);
    if (!zone) return;
    zone.classList.add('hit');
    setTimeout(() => zone.classList.remove('hit'), 90);
  }

  function ripple(svg, e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    for (const [k, v] of Object.entries({ class: 'ripple', cx: p.x, cy: p.y, r: 34 })) dot.setAttribute(k, v);
    dot.addEventListener('animationend', () => dot.remove());
    svg.querySelector('.ripples').append(dot);
    svg.querySelector('.shell').animate({ transform: [`translate(${(200 - p.x) / 40}px, ${(200 - p.y) / 40}px) scale(.985)`, 'none'] }, { duration: 140, easing: 'ease-out' });
  }

  root.addEventListener('pointerdown', (e) => {
    const zone = e.target.closest('[data-hit]');
    if (!zone) return;
    app.studio.capture.hit(zone.dataset.hit, .95);
    flash(zone.dataset.hit);
    ripple(zone.ownerSVGElement, e);
  });
  root.addEventListener('keydown', (e) => {
    const { hit } = e.target.dataset;
    if (!hit || e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    app.studio.capture.hit(hit, .95);
    flash(hit);
  });
  app.beat.addEventListener('step', ({ detail }) => {
    if ($('drums').hidden) return;
    for (const id of TRACKS) if (app.beat.tracks[id][detail.step]) flash(id); // der Bass hat keine Zone
  });

  chips($('drum-chips'), Object.entries(DRUMS).map(([id, d]) => ({ id, name: d.name, ar: d.ar })), 'darbuka', render);
  render('darbuka');
  return {};
}
