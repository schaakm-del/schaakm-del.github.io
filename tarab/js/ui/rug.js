// Beat-Teppich: Jede Spalte ist ein Klang, jede Reihe ein Schritt. Jeder Knoten im Teppich ist ein Schlag.
import { HITS, INSTRUMENTS } from '../samples.js';
import { RHYTHMS, TRACKS } from '../theory.js';
import { $, chips } from './dom.js';

const YARN = { dum: '#fdf1dc', tek: '#eda43a', ka: '#e8763a', tabl: '#7f9be0', kick: '#f09a92', snare: '#f7d678', hihat: '#b9c8f2', clap: '#e58fb1', riqJingle: '#49b3a6', bass: '#a8cf7a' };
// Kurze Spaltenköpfe, wo der volle Name nicht in die Spalte passt
const SHORT = { hihat: ['Hat', 'هات'], riqJingle: ['Riq', 'رق'], clap: ['Clap', 'صفق'] };
const LOUDNESS = { 0: 'aus', .5: 'leise', 1: 'laut' };
const nameOf = (id) => (id === 'bass' ? INSTRUMENTS.bass : HITS[id]);

export function initRug(app) {
  const { beat } = app;
  const grid = $('rug-grid');
  let layout = '';
  let shown = null; // Rhythmus, der in der Auswahl markiert ist

  document.querySelector('.carpet').style.setProperty('--tracks', TRACKS.length);

  $('rug-head').innerHTML = TRACKS.map((id) => {
    const [name, ar] = SHORT[id] ?? [nameOf(id).name, nameOf(id).ar];
    return `<button data-hit="${id}" aria-label="${nameOf(id).name} anhören">${name}<small lang="ar">${ar}</small></button>`;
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
      knot.setAttribute('aria-label', `${nameOf(track).name}, Schritt ${+step + 1}, ${LOUDNESS[value]}`);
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

  const sound = (id, level) => app.engine.play(beat.event(id, level, level * .9));

  $('rug-head').addEventListener('pointerdown', (e) => {
    const button = e.target.closest('button');
    if (button) sound(button.dataset.hit, 1);
  });
  $('rug-head').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (button && !e.detail) sound(button.dataset.hit, 1); // detail 0: per Tastatur ausgelöst
  });
  grid.addEventListener('click', (e) => {
    const knot = e.target.closest('.knot');
    if (!knot) return;
    beat.toggle(knot.dataset.track, +knot.dataset.step);
    if (!beat.playing && +knot.dataset.v) sound(knot.dataset.track, +knot.dataset.v);
  });
  $('bpm').addEventListener('input', (e) => beat.setBpm(+e.target.value));
  $('rug-clear').addEventListener('click', () => {
    if (beat.rhythmId || confirm('Deinen eigenen Beat löschen?')) beat.clear(); // einen fertigen Rhythmus holt man mit einem Tipp zurück
  });

  const select = chips($('rhythm-chips'), RHYTHMS, beat.rhythmId, (id) => {
    beat.setRhythm(id);
    if (!beat.playing) beat.start();
  });
  beat.addEventListener('change', () => { render(); if (!beat.playing) mark(null); });
  beat.addEventListener('step', (e) => { if (!$('rug').hidden) mark(e.detail.step); });
  render();
  return {};
}
