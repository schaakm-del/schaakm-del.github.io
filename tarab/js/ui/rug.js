// Beat-Teppich: Jede Spalte ist ein Klang, jede Reihe ein Schritt. Jeder Knoten im Teppich ist ein Schlag.
import { HITS } from '../samples.js';
import { RHYTHMS, TRACKS } from '../theory.js';
import { $, chips } from './dom.js';

const YARN = { dum: '#fdf1dc', tek: '#eda43a', ka: '#e8763a', riqJingle: '#49b3a6', sagatClosed: '#f7d678', clap: '#f09a92', tabl: '#7f9be0' };
// Kurze Spaltenköpfe, wo der volle Name nicht in die Spalte passt
const SHORT = { riqJingle: ['Riq', 'رق'], sagatClosed: ['Sagat', 'صاجات'], clap: ['Klatsch', 'تصفيق'] };
const LOUDNESS = { 0: 'aus', .5: 'leise', 1: 'laut' };

export function initRug(app) {
  const { beat } = app;
  const grid = $('rug-grid');
  let layout = '';
  let shown = null; // Rhythmus, der in der Auswahl markiert ist

  $('rug-head').innerHTML = TRACKS.map((id) => {
    const [name, ar] = SHORT[id] ?? [HITS[id].name, HITS[id].ar];
    return `<button data-hit="${id}" aria-label="${HITS[id].name} anhören">${name}<small lang="ar">${ar}</small></button>`;
  }).join('');

  function render() {
    const { steps, perBeat } = beat;
    if (layout !== `${steps}/${perBeat}`) {
      layout = `${steps}/${perBeat}`;
      grid.innerHTML = Array.from({ length: steps }, (_, step) => TRACKS.map((id) => `<button class="knot${Math.floor(step / perBeat) % 2 ? '' : ' beat'}" data-track="${id}" data-step="${step}" style="--yarn:${YARN[id]}"></button>`).join('')).join('');
    }
    for (const knot of grid.children) {
      const { track, step } = knot.dataset;
      const value = beat.tracks[track][step];
      if (knot.dataset.v === String(value)) continue;
      knot.dataset.v = value;
      knot.setAttribute('aria-label', `${HITS[track].name}, Schritt ${+step + 1}, ${LOUDNESS[value]}`);
    }
    const rhythm = RHYTHMS.find((r) => r.id === beat.rhythmId);
    $('rhythm-info').textContent = `${rhythm ? rhythm.info : 'Dein eigener Beat'}. Tippen: laut, leise, aus.`;
    $('bpm').value = beat.bpm;
    $('bpm-out').textContent = `${beat.bpm} bpm`;
    if (shown !== beat.rhythmId) select(shown = beat.rhythmId);
  }

  function mark(step) {
    grid.querySelectorAll('.now').forEach((knot) => knot.classList.remove('now'));
    if (step == null) return;
    for (let i = 0; i < TRACKS.length; i++) grid.children[step * TRACKS.length + i]?.classList.add('now');
  }

  $('rug-head').addEventListener('pointerdown', (e) => {
    const button = e.target.closest('button');
    if (button) app.studio.capture.hit(button.dataset.hit, .9);
  });
  $('rug-head').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (button && !e.detail) app.studio.capture.hit(button.dataset.hit, .9); // detail 0: per Tastatur ausgelöst
  });
  grid.addEventListener('click', (e) => {
    const knot = e.target.closest('.knot');
    if (!knot) return;
    beat.toggle(knot.dataset.track, +knot.dataset.step);
    if (!beat.playing && +knot.dataset.v) app.engine.hit(knot.dataset.track, undefined, +knot.dataset.v * .9);
  });
  $('bpm').addEventListener('input', (e) => beat.setBpm(+e.target.value));
  $('rug-clear').addEventListener('click', () => beat.clear());

  const select = chips($('rhythm-chips'), RHYTHMS, beat.rhythmId, (id) => {
    beat.setRhythm(id);
    if (!beat.playing) beat.start();
  });
  beat.addEventListener('change', () => { render(); if (!beat.playing) mark(null); });
  beat.addEventListener('step', (e) => { if (!$('rug').hidden) mark(e.detail.step); });
  render();
  return {};
}
