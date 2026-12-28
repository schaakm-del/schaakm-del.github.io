// Keyboard: „Leicht“ zeigt nur die Töne der Tonleiter, „Klavier“ alle Tasten mit umgestimmten Vierteltönen.
import { INSTRUMENTS } from '../samples.js';
import { MAQAMAT, scaleNote, pianoNote, nextTone } from '../theory.js';
import { HeldNotes } from '../held.js';
import { loadJson, saveJson } from '../storage.js';
import { $, chips } from './dom.js';
import { instrumentItems } from './instruments.js';
import { keyHtml, octaveShift, pianoRow, touchKeys } from './keys.js';
import { rise } from './motion.js';

const TAP = 220; // Millisekunden: kürzer gedrückt rastet der Triller ein
const HINT_KEY = 'tarab.beugen.v1';
const SAMPLE = [[7, 0, .3], [8, .3, .15], [9, .45, .15], [8, .6, .15], [7, .75, .8]]; // Kostprobe: Stufe, Beginn und Dauer in Sekunden

export function initKeyboard(app) {
  const root = $('keys');
  let inst = Object.keys(INSTRUMENTS)[0];
  let mode = 'easy';
  let octave = 0;

  // Die zwei sichtbaren Oktaven liegen mitten im aufgenommenen Bereich des Instruments
  const shift = () => octaveShift(inst, app.maqam.tonic + 12) + 12 * octave;

  const isTonic = (midi) => Math.abs((midi - app.maqam.tonic) % 12) < .01;

  function easyRow(from) {
    const notes = Array.from({ length: 8 }, (_, i) => scaleNote(app.maqam, from + i) + shift());
    return `<div class="row">${notes.map((midi) => keyHtml(midi, { tonic: isTonic(midi) })).join('')}</div>`;
  }

  const octaveRow = (c) => pianoRow(c, c + 12, (key) => {
    const note = pianoNote(app.maqam, key);
    return { ...note, tonic: isTonic(note.midi) };
  });

  function render() {
    fingers.releaseAll();
    const c = Math.floor(app.maqam.tonic / 12) * 12 + shift();
    root.innerHTML = mode === 'easy'
      ? easyRow(7) + easyRow(0)
      : octaveRow(c + 12) + octaveRow(c);
    $('oct').textContent = `Oktave ${octave > 0 ? '+' : ''}${octave}`;
    $('oct-up').disabled = octave === 2;
    $('oct-down').disabled = octave === -2;
    $('maqam-mood').textContent = app.maqam.mood;
    $('mode-easy').setAttribute('aria-checked', mode === 'easy');
    $('mode-piano').setAttribute('aria-checked', mode === 'piano');
  }

  /* Spielen: Wischen gleitet von Ton zu Ton, gezupfte Saiten werden neu angeschlagen; hoch und runter ziehen beugt */
  const held = new HeldNotes(app.ctx, app.studio, (midi) => nextTone(app.maqam, midi));
  const stage = $('keyboard').querySelector('.stage');
  function show(key) {
    const { left, width } = key.getBoundingClientRect();
    const { classList } = key;
    rise(stage, left + width / 2 - stage.getBoundingClientRect().left, classList.contains('tonic') ? '#d2404c' : classList.contains('quarter') ? '#f6c063' : '#fdf1dc');
  }
  function press(key, vel) {
    show(key);
    return held.press(inst, +key.dataset.midi, vel);
  }
  const fingers = touchKeys(root, {
    press,
    slide(voice, key, vel) {
      if (INSTRUMENTS[inst].kind === 'sustain') { show(key); voice.glide(+key.dataset.midi); return voice; }
      voice.stop();
      return press(key, vel * .85);
    },
    bend: (voice, semitones) => voice.bend(semitones),
  });
  app.engine.addEventListener('silence', () => fingers.releaseAll()); // sonst trillerte ein angehaltener Ton weiter

  /* Triller: gilt, solange der Knopf gehalten wird; kurz angetippt rastet er ein */
  const trill = $('trill');
  let latched = false;
  let since = 0;
  function setTrill(on) {
    held.trill = on;
    trill.setAttribute('aria-pressed', on);
  }
  trill.addEventListener('pointerdown', (e) => {
    trill.setPointerCapture(e.pointerId);
    since = e.timeStamp;
    setTrill(true);
  });
  for (const type of ['pointerup', 'pointercancel']) {
    trill.addEventListener(type, (e) => {
      latched = !latched && type === 'pointerup' && e.timeStamp - since < TAP;
      setTrill(latched);
    });
  }
  trill.addEventListener('click', (e) => { // detail 0: per Tastatur oder Vorlesehilfe ausgelöst
    if (e.detail === 0) setTrill(latched = !latched);
  });

  $('backing').addEventListener('click', () => {
    app.beat.backing = !app.beat.backing;
    $('backing').setAttribute('aria-pressed', app.beat.backing);
    if (app.beat.backing && !app.beat.playing) app.toast('Die Streicher setzen mit dem Beat ein.');
  });

  /* Auswahl */
  function pickInst(id) {
    inst = id;
    octave = 0;
    render();
    app.engine.prefer([{ type: 'note', inst }])?.catch(() => { /* gemeldet beim Laden */ });
  }
  const selectInst = chips($('inst-chips'), instrumentItems(), inst, pickInst);
  $('inst-all').addEventListener('click', () => app.pickInstrument({
    selected: inst, text: 'Tippe eins an und hör rein.', action: 'Damit spielen',
    sample: () => SAMPLE.map(([step, t, dur]) => ({ type: 'note', inst, midi: scaleNote(app.maqam, step) + shift(), t, dur, vel: .8 })),
    onPick(id) { selectInst(id); pickInst(id); },
  }));
  const selectMaqam = chips($('maqam-chips'), MAQAMAT, app.maqam.id, (id) => { app.maqam = MAQAMAT.find((m) => m.id === id); render(); });
  $('mode-easy').addEventListener('click', () => { mode = 'easy'; render(); });
  $('mode-piano').addEventListener('click', () => { mode = 'piano'; render(); });
  $('oct-up').addEventListener('click', () => { octave += 1; render(); });
  $('oct-down').addEventListener('click', () => { octave -= 1; render(); });

  render();
  return {
    show() {
      selectMaqam(app.maqam.id); // eine Vorlage kann die Tonleiter gewechselt haben
      render();
      if (loadJson(HINT_KEY, false, Boolean)) return;
      saveJson(HINT_KEY, true);
      app.toast('Zieh eine gedrückte Taste hoch oder runter, dann beugt sich der Ton.');
    },
    hide() {
      fingers.releaseAll();
      setTrill(latched);
    },
  };
}
