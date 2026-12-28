// Singen: über Beat und Spuren singen. Die Stimme wird trocken aufgenommen, Echo und Hall kommen beim Abspielen dazu.
import { openMic, micProblem } from '../recorder.js';
import { INSTRUMENTS } from '../samples.js';
import { LEAD, phrases, played } from '../lesson.js';
import { isName, loadJson, saveJson, within } from '../storage.js';
import { VOICE_FX, measureTake, placeVoice, voiceShape } from '../voice.js';
import { VoiceLibrary } from '../voice-store.js';
import { $, chips } from './dom.js';
import { octaveShift } from './keys.js';
import { rise } from './motion.js';
import { withMelody } from './sound-input.js';

const SETTINGS_KEY = 'tarab.stimme.v1';
const MONITOR_GAIN = 4; // solange noch keine Aufnahme die Lautstärke verraten hat
const TOO_LOUD = 0.97;
const STRONG = 0.6; // ab diesem Anteil des Pegels steigen Knoten auf
const WOOL = ['#fdf1dc', '#eda43a', '#49b3a6', '#7f9be0'];
const TASTE = 8; // Sekunden Kostprobe je Instrument
const SINGING = 'Sing! Zum Beenden nochmal tippen.';
const isSettings = (s) => Boolean(s) && isName(s.fx) && Boolean(VOICE_FX[s.fx]) && within(s.echo, 0, 1) && within(s.shift, -1, 1) && typeof s.headphones === 'boolean' && within(s.gain, 0, 99);
const percent = (v) => `${Math.round(v * 100)} %`;

export function initSing(app) {
  const { engine, studio, beat, toast } = app;
  const library = new VoiceLibrary(engine, studio);
  const settings = loadJson(SETTINGS_KEY, { fx: 'stage', echo: VOICE_FX.stage.echo, shift: 0, headphones: false, gain: MONITOR_GAIN }, isSettings);
  const remember = () => saveJson(SETTINGS_KEY, settings); // gesperrter Speicher: gilt bis zum Schließen
  const stage = $('sing').querySelector('.stage');
  let state = 'idle'; // idle -> asking -> recording -> saving -> idle
  let session = null; // laufende Aufnahme: { mic, origin, lost }
  let left = false; // Seite verlassen, während noch nach dem Mikrofon gefragt wurde
  let monitor = null; // Kanalzug zum Mithören
  let listening = false; // Mithören gewünscht; nie gespeichert, weil es ohne Kopfhörer pfeift
  let editing = null; // Spur, deren Klang gerade eingestellt wird
  let player = Object.keys(INSTRUMENTS)[0]; // spielt die gesungene Melodie nach
  let risen = 0; // Zeitpunkt des letzten aufgestiegenen Knotens
  let warned = 0; // Zeitpunkt des letzten zu lauten Tons, solange die Warnung steht

  /* ---------- Anzeige ---------- */
  function say(text, problem = false) {
    $('sing-status').textContent = text;
    $('sing-status').classList.toggle('problem', problem);
  }
  // Ergebnis einer Aufnahme: auch sichtbar, wenn man inzwischen auf einer anderen Seite ist
  function report(text, problem) {
    say(text, problem);
    if ($('sing').hidden) toast(text);
  }
  function idleHint() {
    if (!settings.headphones) return 'Mit Kopfhörern klingt es am besten. Trägst du welche? Dann tippe auf „Kopfhörer“.';
    return beat.playing || studio.tracks.length ? 'Bereit. Tippe auf das Mikrofon und sing los.' : 'Bereit. Starte unten den Beat oder sing einfach los.';
  }
  function setState(next) {
    state = next;
    $('sing').dataset.state = next;
    $('mic').setAttribute('aria-pressed', next === 'recording');
    $('mic').setAttribute('aria-label', next === 'recording' ? 'Aufnahme beenden' : 'Singen und aufnehmen');
    if (next !== 'recording') showLevel(0);
    render();
  }
  // Pegel in Dezibel, damit auch leise Handymikrofone sichtbar ausschlagen
  function showLevel(peak) {
    const share = peak > 0 ? Math.min(1, Math.max(0, 1 + 20 * Math.log10(peak) / 54)) : 0;
    $('mic-level').style.transform = `scaleX(${share})`;
    $('mic-level').classList.toggle('loud', peak > TOO_LOUD);
    Object.assign($('mic-ring').style, { transform: `scale(${1 + share * .7})`, opacity: share * .5 });
    const now = performance.now();
    if (share > STRONG && now - risen > 180) {
      risen = now;
      rise(stage, stage.clientWidth * (.15 + .7 * Math.random()), WOOL[Math.floor(Math.random() * WOOL.length)]);
    }
    if (peak > TOO_LOUD) {
      if (!warned) say('Zu laut! Geh ein Stück weg vom Mikrofon.');
      warned = now;
    } else if (warned && now - warned > 2000) {
      if (state === 'recording') say(SINGING);
      warned = 0;
    }
  }
  function option(id, on, note, enabled = true) {
    $(id).setAttribute('aria-pressed', on);
    $(id).setAttribute('aria-disabled', !enabled);
    $(id).querySelector('small').textContent = note;
  }
  function render() {
    const sound = editing?.events[0] ?? settings;
    selectFx(sound.fx, false);
    $('echo').value = sound.echo;
    $('echo-out').textContent = percent(sound.echo);
    option('sing-phones', settings.headphones, settings.headphones ? 'trage ich' : 'keine', state === 'idle');
    option('sing-monitor', listening, listening ? 'an' : 'aus', settings.headphones);
    $('take').hidden = !editing;
    if (!editing) return;
    $('take-name').textContent = editing.name;
    $('take-play').textContent = studio.playing ? 'Anhalten' : 'Anhören';
    $('take-shift').value = sound.shift;
  }

  /* ---------- Aufnahme ---------- */
  function secondsPerBeat() {
    const grid = studio.tracks.find((t) => t.grid)?.grid;
    if (grid) return 60 / grid.bpm;
    return beat.playing ? 60 / beat.bpm : 0;
  }

  function updateMonitor() {
    const wanted = session && listening && settings.headphones;
    const sound = { ...settings, beat: secondsPerBeat() };
    if (wanted && monitor) monitor.channel.change(sound);
    if (wanted && !monitor) {
      const channel = engine.voiceChannel(sound);
      const gain = new GainNode(app.ctx, { gain: Math.min(settings.gain, 8) });
      session.mic.source.connect(gain).connect(channel.input);
      monitor = { channel, gain };
    }
    if (!wanted && monitor) {
      monitor.gain.disconnect();
      monitor.channel.close();
      monitor = null;
    }
  }

  async function start() {
    studio.stop();
    editing = null;
    left = false;
    setState('asking');
    say('Erlaube jetzt das Mikrofon …');
    let mic;
    try {
      mic = await openMic(app.ctx, {
        headphones: settings.headphones,
        onLevel: (peak) => { if (state === 'recording') showLevel(peak); },
        onLost: () => { if (session) { session.lost = true; studio.stop(); } },
      });
    } catch (error) {
      console.warn('Mikrofon:', error);
      setState('idle');
      say(micProblem(error), true);
      return;
    }
    if (left) { // inzwischen woanders: nichts heimlich aufnehmen
      mic.release();
      setState('idle');
      say(idleHint());
      return;
    }
    studio.record({ withVoice: true });
    session = { mic, origin: studio.origin, lost: false };
    updateMonitor();
    setState('recording');
    warned = 0;
    say(SINGING);
  }

  async function finish() {
    const { mic, origin, lost } = session;
    const alone = !studio.tracks.length;
    const tempo = secondsPerBeat();
    session = null;
    updateMonitor();
    setState('saving');
    say('Deine Stimme wird gespeichert …');
    try {
      const { samples, rate, start: heardAt, latency } = await mic.stop();
      const offset = heardAt - origin - latency; // Songzeit der ersten Probe, so wie der Beat beim Singen zu hören war
      const measured = measureTake(samples, rate, Math.max(0, Math.round(-offset * rate)));
      if (!measured) {
        setState('idle');
        report(lost ? 'Das Mikrofon wurde unterbrochen, zum Beispiel durch einen Anruf. Tippe danach nochmal.' : 'Das Mikrofon hat nichts gehört. Halte es frei, geh näher ran und versuch es nochmal.', true);
        return;
      }
      const voice = samples.slice(measured.start, measured.end);
      const place = { at: alone ? 0 : Math.max(0, offset + measured.start / rate), shift: alone ? 0 : settings.shift, length: voice.length / rate };
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      settings.gain = measured.gain;
      remember();
      const saving = library.add(id, voice, rate);
      editing = studio.add('Stimme', [{
        type: 'voice', id, ...place, ...placeVoice(place), fx: settings.fx, echo: settings.echo, beat: tempo, gain: measured.gain, shape: voiceShape(voice),
      }]);
      const saved = await saving && studio.saved;
      setState('idle');
      if (!saved) report('Der Speicher ist voll oder gesperrt. Teile den Song im Studio, bevor du die App schließt.', true);
      else if (lost) report('Ein Anruf oder eine andere App hat das Mikrofon übernommen. Alles bis dahin ist gespeichert.', true);
      else if ($('sing').hidden) toast('Stimme gespeichert. Du findest sie im Studio.');
      else say('Gespeichert! Hör rein. Sitzt sie nicht im Takt, schieb sie früher oder später.');
    } catch (error) {
      console.error('Aufnahme fehlgeschlagen:', error);
      mic.release();
      setState('idle');
      report('Die Aufnahme ging verloren. Schließ andere Apps und versuch es nochmal.', true);
    }
  }

  function toggle() {
    if (state === 'recording') studio.stop(); // weiter in finish(), genau wie beim Zeitlimit oder einem Anruf
    else if (state === 'idle') start();
  }

  /* ---------- Melodie nachspielen lassen ---------- */
  /** Sucht die Töne der offenen Aufnahme und lässt sie auf Wunsch von einem Instrument mitspielen. */
  async function doublePlay() {
    studio.stop();
    const { id, t, skip, dur } = editing.events[0];
    const { buffer } = engine.sounds.get(id);
    const notes = await withMelody(app, buffer.getChannelData(0), buffer.sampleRate, (found) => found.notes.filter((n) => n.t >= skip && n.t < skip + dur));
    if (!notes) return;
    if (!notes.length) { say('Hier war keine klare Melodie zu hören. Sing ein paar Töne länger und versuch es nochmal.', true); return; }

    const center = notes.map((n) => n.midi).sort((a, b) => a - b)[notes.length >> 1];
    const line = notes.map((n) => ({ beat: n.t, midi: n.midi, beats: n.dur, vel: n.vel, bend: n.bend })); // ein Schlag je Sekunde
    const play = (inst, from) => phrases(line, inst).map((p) => ({ ...played(p, inst, octaveShift(inst, center), 1), t: Math.max(0, Math.round((p.beat - from - LEAD) * 1e3) / 1e3) }));
    app.pickInstrument({
      selected: player, text: 'Wer soll deine Melodie spielen? Tippe eins an und hör rein.', action: 'Dazunehmen',
      sample: (inst) => play(inst, notes[0].t).filter((e) => e.t < TASTE),
      onDone(inst) {
        player = inst;
        studio.add(INSTRUMENTS[inst].name, play(inst, skip - t));
        studio.play();
        say(`${INSTRUMENTS[inst].name} spielt mit. Im Studio stellst du die Lautstärke ein oder schaltest deine Stimme stumm.`);
      },
    });
  }

  /* ---------- Bedienung ---------- */
  // Gilt für die offene Aufnahme und für die nächste
  function setSound(changes) {
    if (editing) studio.changeVoice(editing.id, changes);
    Object.assign(settings, changes);
    remember();
    updateMonitor();
    render();
  }

  const selectFx = chips($('fx-chips'), Object.entries(VOICE_FX).map(([id, f]) => ({ id, name: f.name, ar: f.ar })), settings.fx, (fx) => setSound({ fx, echo: VOICE_FX[fx].echo }));
  $('echo').addEventListener('input', () => { $('echo-out').textContent = percent($('echo').value); });
  $('echo').addEventListener('change', () => setSound({ echo: +$('echo').value }));
  $('mic').addEventListener('click', toggle);
  $('sing-phones').addEventListener('click', () => {
    if (state !== 'idle') { say('Das geht erst nach der Aufnahme.'); return; }
    settings.headphones = !settings.headphones;
    if (!settings.headphones) listening = false;
    remember();
    render();
    say(settings.headphones ? 'Gut. Mit Kabel sitzt es am genauesten, Bluetooth hinkt etwas hinterher.' : idleHint());
  });
  $('sing-monitor').addEventListener('click', () => {
    if (!settings.headphones) { say('Dich selbst hören geht nur mit Kopfhörern, sonst pfeift es.'); return; }
    listening = !listening;
    updateMonitor();
    render();
  });
  $('take-play').addEventListener('click', () => (studio.playing ? studio.stop() : studio.play()));
  $('take-double').addEventListener('click', doublePlay);
  $('take-remove').addEventListener('click', () => { studio.remove(editing.id); say('Gelöscht. Auf ein Neues!'); });
  $('take-done').addEventListener('click', () => { editing = null; studio.stop(); render(); say(idleHint()); });
  $('take-shift').addEventListener('change', () => {
    const shift = +$('take-shift').value;
    const { at, length } = editing.events[0];
    settings.shift = shift; // gleiches Handy, gleiche Verzögerung: gilt auch für die nächste Aufnahme
    remember();
    studio.changeVoice(editing.id, { shift, ...placeVoice({ at, shift, length }) });
    if (studio.playing) studio.play();
  });

  studio.addEventListener('change', () => {
    if (session && !studio.recording) finish();
    if (editing && !studio.tracks.includes(editing)) editing = null;
    if (!$('sing').hidden) render();
  });
  beat.addEventListener('change', () => { if (state === 'idle' && !editing && !$('sing-status').classList.contains('problem')) say(idleHint()); });

  library.restore().then(({ lost, locked }) => {
    if (lost) toast(lost === 1 ? 'Eine Gesangsspur war auf diesem Gerät nicht mehr da und wurde entfernt.' : `${lost} Gesangsspuren waren auf diesem Gerät nicht mehr da und wurden entfernt.`);
    if (locked) toast('Deine Stimme lässt sich gerade nicht laden. Schließ die App und öffne sie neu.');
  });
  render();
  say(idleHint());

  return {
    toggle,
    busy: () => state !== 'idle',
    show() { render(); if (state === 'idle' && !editing) say(idleHint()); },
    /** Seite verlassen: Aufnahme beenden und behalten, Mikrofon freigeben. */
    hide() {
      left = true;
      if (session) studio.stop();
    },
  };
}
