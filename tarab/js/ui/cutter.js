// Schnittfenster: aus einer Aufnahme oder Tondatei den gewünschten Ausschnitt wählen und benennen.
import { cutClip } from '../own-boards.js';
import { voiceShape } from '../voice.js';
import { $ } from './dom.js';

const SHORTEST = 0.2;
const BARS = 120;

const seconds = (n) => `${n.toFixed(1).replace('.', ',')} s`;

/**
 * Ergebnis: Funktion zum Öffnen des Fensters. longest = größte Länge in Sekunden, action = Beschriftung des Knopfs,
 * onSave(name, samples, rate) bekommt den fertigen Ausschnitt.
 */
export function initCutter(app) {
  let onSave;
  let samples;
  let rate;
  let total;
  let preview;
  const from = $('cut-from');
  const length = $('cut-length');

  const range = () => ({ start: +from.value, end: Math.min(total, +from.value + +length.value) });

  function draw() {
    const { start, end } = range();
    $('cut-from-out').textContent = seconds(start);
    $('cut-length-out').textContent = seconds(end - start);
    [...$('cut-wave').children].forEach((bar, i) => {
      const at = ((i + 0.5) / BARS) * total;
      bar.classList.toggle('on', at >= start && at <= end);
    });
    $('cut-wave').style.setProperty('--at', `${(start / total) * 100}%`);
  }

  function hush() {
    preview?.stop();
    preview = undefined;
    $('cut-play').textContent = 'Anhören';
  }

  function play() {
    if (preview) { hush(); return; }
    const { start, end } = range();
    const clip = cutClip(samples, rate, start, end);
    if (!clip) { app.toast('An dieser Stelle ist nichts zu hören.'); return; }
    const { ctx } = app;
    const buffer = ctx.createBuffer(1, clip.length, rate);
    buffer.copyToChannel(clip, 0);
    preview = ctx.createBufferSource();
    preview.buffer = buffer;
    preview.connect(ctx.destination);
    const mine = preview;
    preview.onended = () => { if (preview === mine) hush(); };
    preview.start();
    $('cut-play').textContent = 'Stopp';
  }

  for (const slider of [from, length]) slider.addEventListener('input', () => { hush(); draw(); });
  $('cut').addEventListener('click', (e) => {
    const step = +e.target.dataset.step;
    if (!step) return;
    from.value = +from.value + step;
    hush();
    draw();
  });
  $('cut-play').addEventListener('click', play);
  $('cut').addEventListener('close', () => { hush(); samples = undefined; }); // eine ganze Songdatei belegt viel Speicher
  $('cut-cancel').addEventListener('click', () => $('cut').close());
  $('cut-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const { start, end } = range();
    const clip = cutClip(samples, rate, start, end);
    if (!clip) { app.toast('An dieser Stelle ist nichts zu hören.'); return; }
    onSave($('cut-name').value.trim() || 'Klang', clip, rate);
    $('cut').close();
  });

  return function open(name, newSamples, newRate, { longest, action = 'Speichern', onSave: save }) {
    onSave = save;
    $('cut-save').textContent = action;
    samples = newSamples;
    rate = newRate;
    total = samples.length / rate;
    from.max = Math.max(0, total - SHORTEST);
    from.value = 0;
    length.max = Math.min(longest, total);
    length.value = length.max;
    $('cut-name').value = name;
    $('cut-wave').innerHTML = [...voiceShape(samples, BARS)].map((v) => `<i style="--v:${v}"></i>`).join('');
    draw();
    $('cut').showModal();
  };
}
