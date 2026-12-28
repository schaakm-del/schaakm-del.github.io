// Übung: Noten fallen von oben auf die Tasten. Vorspielen, Üben (die Noten warten) oder im Takt spielen.
import { Beat } from '../beat.js';
import { SILENT_NOTE } from '../engine.js';
import { LEAD, Lesson, fit, phrases, placeIn, playable, played } from '../lesson.js';
import { INSTRUMENTS } from '../samples.js';
import { soundOf } from '../special.js';
import { MAQAMAT, RHYTHMS, isBlack, noteName, pianoNote } from '../theory.js';
import { openBusy } from './busy.js';
import { $, chips } from './dom.js';
import { octaveShift, pianoRow, touchKeys } from './keys.js';
import { calm, celebrate } from './motion.js';
import { initNoteFix } from './notefix.js';
import { initSongMap } from './songmap.js';

const SPEEDS = [1, .75, .5];
const RUN_UP = 2; // Schläge Anlauf vor dem ersten Ton
const LOOKAHEAD = .25; // Sekunden, die beim Vorspielen vorausgeplant wird
const KEY_WIDTH = 36; // schmalste gut treffbare Taste in Pixeln
const SHARPNESS = 2; // Bildpunkte je Pixel; die dreifache Auflösung mancher Handys kostet doppelt so viel und fällt nicht auf
// Die Bahn ist ein flach liegender Teppich, der auf einen zurollt. Drehachse ist die Unterkante: dort trifft jede Note genau ihre Taste.
const LEAN = calm ? 0 : 20 * Math.PI / 180;
const EYE = 490; // Abstand des Auges in Pixeln, bei hohen Bahnen mehr
const BRAID = 16; // Breite der Borte, unten liegt sie außerhalb des Bilds
const HINTS = {
  listen: 'Hör dir den Song an und schau, welche Tasten leuchten.',
  wait: 'Die Noten warten auf dich. Drück die Taste, auf die sie fallen.',
  tempo: 'Drück die Taste, wenn die Note unten ankommt.',
};
// Was man bei einem Song mit Aufnahme hört. Beim Original antwortet auf jeden Treffer das Lied selbst: So klingt es immer wie das Lied.
const SOUNDS = { original: 'Original', both: 'Mit Instrument', notes: 'Nur Instrument' };
const BESIDE = .4; // Lautstärke eines Instruments neben dem Original
// Schwierigkeit: Sekunden, die zwischen zwei Anschlägen mindestens liegen
const NOTES = { all: 'Alle', few: 'Weniger' };
const APART = { all: .12, few: .3 };
const TASTE = 6; // Sekunden Kostprobe bei der Wahl des Instruments
const OFF = .09; // Sekunden, die das Original beim Üben neben den Noten liegen darf: So knapp zu spät gedrückt läuft es ohne Lücke weiter
const SECTION = 12; // so viele Noten hat eine Stelle, die wiederholt wird
const EXACT = .07; // Sekunden, um die ein Ton im Takt noch genau sitzt
const SHOWN = 5; // ab so vielen richtigen Tönen in Folge läuft der Zähler mit
const CHEERS = new Map([[10, ['bilder/muetze.webp', 'Läuft!']], [25, ['bilder/lachend.webp', 'Stark!']], [50, ['bilder/trio.webp', 'Wahnsinn!']]]);
const GLOW = 620; // Millisekunden, die ein Treffer nachleuchtet
const PRAISE = [
  ['bilder/ernst.webp', 'Nochmal!'], ['bilder/muetze.webp', 'Wird schon!'], ['bilder/lachend.webp', 'Stark!'], ['bilder/trio.webp', 'Perfekt!'],
];

/** onResult(piece, result) meldet einen ganzen Durchgang und liefert, ob er der beste ist; onChange kommt nach jeder Änderung an einem geholten Song. */
export function initPractice(app, onResult, onChange) {
  const { ctx, engine } = app;
  const beat = new Beat(engine); // eigener Beat, damit der gewebte im Teppich unverändert bleibt
  const root = $('lesson-keys');
  const canvas = $('lane');
  const paint = canvas.getContext('2d');
  let piece = null;
  let mode = 'wait';
  let speed = 1;
  let board = null; // Noten und Tasten passend zur Bildschirmbreite
  let lesson = null; // laufende Übung
  let frame = 0;
  let effects = []; // Funken, Licht und Worte getroffener Noten
  let first = 0; // Note, bei der es losgeht
  let looping = false; // nur die Stelle ab first üben, immer wieder
  let drawn = NaN; // Songposition des gezeichneten Bildes
  let sound = 'original'; // Schlüssel aus SOUNDS
  let amount = 'all'; // Schlüssel aus NOTES
  let original; // Aufnahme des Songs im gewählten Tempo
  let tape; // laufendes Original
  let fixing = false; // die Noten werden gerade verbessert

  /* Uhr: was gerade zu hören ist. Zwischen den groben Sprüngen der Audio-Uhr (Android) läuft die Bilduhr weiter. */
  const heard = { time: 0, at: 0 };
  function now() {
    const at = performance.now() / 1000;
    const audio = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
    const guess = heard.time + at - heard.at;
    heard.time = Math.abs(audio - guess) > .06 ? audio : guess + (audio - guess) * .08;
    heard.at = at;
    return heard.time;
  }

  /* ---------- Aufbau ---------- */
  function layout() {
    fingers.releaseAll();
    const { clientWidth: width, clientHeight: seen } = canvas.parentElement;
    const eye = Math.max(EYE, seen * 1.1);
    const height = Math.round(seen * eye / (eye * Math.cos(LEAN) - seen * Math.sin(LEAN))); // so lang, dass er schräg gelegt bis oben reicht
    const scale = Math.min(SHARPNESS, devicePixelRatio || 1);
    canvas.width = (width + 2 * BRAID) * scale;
    canvas.height = seen * scale; // schräg gesehen ist die Bahn so viel kürzer, mehr Bildpunkte sähe man nicht
    Object.assign(canvas.style, { width: `${width + 2 * BRAID}px`, height: `${height}px`, transform: `perspective(${eye}px) rotateX(${LEAN}rad)` });
    paint.setTransform(scale, 0, 0, canvas.height / height, BRAID * scale, 0);
    paint.imageSmoothingEnabled = false; // die Borte hat harte Stufen
    weave(height);

    const room = Math.min(22, Math.max(8, Math.floor(width / KEY_WIDTH)));
    const all = piece.parts[piece.part].notes;
    const { notes, from, to } = fit(fixing ? all : playable(all, APART[amount] * piece.bpm / 60), room, fixing ? room : undefined);
    const maqam = MAQAMAT.find((m) => m.id === piece.maqam);
    const tuning = new Map(notes.map((n) => [n.key, n.midi]).reverse()); // gestimmt wie beim ersten Vorkommen
    root.innerHTML = pianoRow(from, to, (key) => {
      const midi = tuning.get(key) ?? (maqam ? pianoNote(maqam, key).midi : key);
      return { midi, inScale: tuning.has(key), tonic: Boolean(maqam) && Math.abs((midi - maqam.tonic) % 12) < .01 };
    });

    const columns = new Map();
    let whites = 0;
    for (let key = from; key <= to; key++) if (!isBlack(key)) whites++;
    const w = width / whites;
    let at = 0;
    const stripes = []; // dunkle Streifen unter den schwarzen Tasten: sie stehen still, deshalb zeichnet sie das CSS
    for (let key = from; key <= to; key++) {
      columns.set(key, isBlack(key) ? { x: (at - .345) * w, w: .69 * w } : { x: at++ * w, w });
      if (!isBlack(key)) continue;
      const left = columns.get(key).x + BRAID;
      stripes.push(`#0000 ${left}px, #0003 ${left}px ${left + .69 * w}px, #0000 ${left + .69 * w}px`);
    }
    canvas.style.backgroundImage = `linear-gradient(90deg, ${stripes})`;
    const rhythm = RHYTHMS.find((r) => r.id === piece.rhythm);
    const shortest = Math.min(...notes.map((n) => n.beats));
    const cycle = rhythm ? rhythm.steps / rhythm.perBeat : 4;
    board = {
      notes, from, to, columns, width, height, rhythm, cycle,
      shift: shiftFor(piece.inst, notes),
      perBeat: height / Math.max(2, Math.min(4, height * shortest / 26)), // Pixel pro Schlag: auch kurze Noten bleiben lesbar
    };
    map.draw(notes);
  }

  /** Halbtöne, um die ein Instrument neben den Tasten klingt: in seiner Lage und so gestimmt wie das Original. */
  const shiftFor = (inst, notes) => octaveShift(inst, notes.reduce((sum, n) => sum + n.pitch, 0) / notes.length) + (piece.tune ?? 0);

  /* ---------- Stelle im Song ---------- */
  const chosen = () => board.notes.slice(first, looping ? first + SECTION : undefined);
  /** Schlag, bei dem die Übung anläuft. Mit Rhythmus ist das eine Eins, damit der Beat richtig einsetzt. */
  function runUp() {
    const start = board.notes[first].beat - RUN_UP;
    return mode === 'wait' ? start : board.cycle * Math.floor(start / board.cycle);
  }
  /** Zeigt Bahn und Songleiste an der Stelle, an der es losgeht. */
  function showPlace() {
    if (fixing) { fixer.select(first); return; }
    draw(runUp(), chosen());
    map.place(board.notes[first].beat);
    map.announce();
    markLoop();
  }
  function markLoop() {
    if (!looping) { map.mark(); return; }
    const last = chosen().at(-1);
    map.mark(board.notes[first].beat, last.beat + last.beats);
  }
  function clock(beats) {
    const seconds = Math.max(0, Math.round(beats * 60 / (piece.bpm * speed)));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }
  /** Merkt sich die erste Note ab hier. Ergebnis: Überschrift für die Karte. */
  function goTo(position) {
    const index = board.notes.findIndex((n) => n.beat >= position - .01);
    first = index < 0 ? board.notes.length - 1 : index;
    return place();
  }
  const place = () => (first ? `Ab ${clock(board.notes[first].beat)}` : '');
  let resume = false;
  const map = initSongMap({
    label: clock,
    drag(position) {
      resume ||= Boolean(lesson);
      halt();
      $('lesson-card').hidden = true;
      draw(position, board.notes);
    },
    drop(position) {
      const title = goTo(position);
      if (fixing) { fixer.select(first); return; }
      ready(title);
      if (resume) start();
      resume = false;
    },
  });

  /* ---------- Serie ---------- */
  let counted = 0;
  function showStreak() {
    const streak = lesson?.streak ?? 0;
    if (streak === counted) return;
    counted = streak;
    const el = $('lesson-streak');
    el.hidden = streak < SHOWN;
    if (el.hidden) return;
    el.firstElementChild.textContent = streak;
    if (!calm) el.animate({ transform: ['scale(1.3)', 'none'] }, { duration: 180, easing: 'ease-out' });
  }
  /** Eine Figur schaut kurz herein. */
  function cheer(image, word) {
    const el = $('lesson-cheer');
    el.querySelector('img').src = image;
    el.querySelector('b').textContent = word;
    el.getAnimations().forEach((move) => move.cancel());
    el.animate([
      { transform: 'translateX(130%) rotate(24deg)', opacity: 1, easing: 'cubic-bezier(.2, 1.3, .5, 1)' },
      { transform: 'rotate(4deg)', opacity: 1, offset: .25 },
      { transform: 'rotate(4deg)', opacity: 1, offset: .75, easing: 'ease-in' },
      { transform: 'translateX(130%) rotate(24deg)', opacity: 1 },
    ], { duration: 1700 });
  }

  /* ---------- Bild ---------- */
  const INK = '#241009';
  const THICK = 5; // sichtbare Vorderkante einer Note
  const wool = (note) => { // Farbe oben, vorn und der Schrift
    if (note.state === 'hit') return ['#49b3a6', '#23776d', INK];
    if (note.state === 'chosen') return ['#eda43a', '#a9641a', INK];
    if (noteName(note.midi).endsWith('↓')) return ['#f6c063', '#a9641a', INK];
    return isBlack(note.key) ? ['#b02a35', '#5d0f19', '#fdf1dc'] : ['#fdf1dc', '#c9ab7c', INK];
  };

  // Teppichknoten mit gestuften Ecken
  function knot(x, y, w, h) {
    const s = Math.min(4, h / 3);
    paint.fillRect(x + s, y, w - 2 * s, h);
    paint.fillRect(x, y + s, w, h - 2 * s);
  }

  // Kelim-Borte: gestufte Dreiecke, ihre breite Seite liegt außen. Ein Rapport länger als die Bahn, damit sie endlos rollen kann.
  const REPEAT = 2 * BRAID;
  // Lichtstrahl über einer Taste, einmal gemalt und dann nur noch gestreckt
  const beam = document.createElement('canvas');
  [beam.width, beam.height] = [1, 128];
  {
    const light = beam.getContext('2d');
    const fade = light.createLinearGradient(0, 0, 0, 128);
    fade.addColorStop(0, '#f6c06300');
    fade.addColorStop(1, '#f6c063');
    light.fillStyle = fade;
    light.fillRect(0, 0, 1, 128);
  }
  const braid = document.createElement('canvas');
  function weave(height) {
    [braid.width, braid.height] = [BRAID, height + REPEAT];
    const stitch = braid.getContext('2d');
    for (const [color, steps] of [['#fdf1dc', [32, 24, 16, 8]], ['#8f1a26', [16, 8]], ['#eda43a', [4]]]) {
      stitch.fillStyle = color;
      for (let y = BRAID; y < height + REPEAT; y += REPEAT) steps.forEach((size, i) => stitch.fillRect(i * 4, y - size / 2, 4, size));
    }
  }

  function draw(position, notes) {
    const { width, height, perBeat, columns, cycle } = board;
    drawn = position;
    paint.clearRect(-BRAID, 0, width + 2 * BRAID, height);
    const rolled = (position * perBeat % REPEAT + REPEAT) % REPEAT - REPEAT;
    paint.drawImage(braid, -BRAID, rolled);
    paint.save();
    paint.scale(-1, 1);
    paint.drawImage(braid, -width - BRAID, rolled);
    paint.restore();
    for (let b = Math.ceil(position); b < position + height / perBeat; b++) {
      paint.fillStyle = b % cycle ? '#ffffff14' : '#ffffff40';
      paint.fillRect(0, height - (b - position) * perBeat, width, b % cycle ? 1 : 2);
    }
    const shine = (key, strength, share = .6) => {
      const { x, w } = columns.get(key);
      paint.globalAlpha = strength;
      paint.drawImage(beam, x, height * (1 - share), w, height * share);
    };
    const time = performance.now();
    effects = effects.filter((e) => time - e.at < GLOW);
    for (const { key, at } of effects) shine(key, .75 * (1 - (time - at) / GLOW));
    for (const note of notes) {
      if (note.beat > position) break;
      // Was gerade klingt, leuchtet; beim Üben zeigt das Licht, auf welche Taste die Note wartet
      if (position < note.beat + note.beats && (mode === 'listen' || note.state === 'hit')) shine(note.key, .4);
      else if (note.state === 'chosen' || (lesson && mode === 'wait' && note.state === 'open')) shine(note.key, .55, .35);
    }
    paint.globalAlpha = 1;
    paint.textAlign = 'center';
    for (const note of notes) {
      const bottom = height - (note.beat - position) * perBeat;
      if (bottom < 0) break;
      const h = Math.max(24, note.beats * perBeat - 4);
      if (bottom - h > height) continue;
      const { x, w } = columns.get(note.key);
      const [fill, side, ink] = wool(note);
      paint.globalAlpha = note.state === 'missed' ? .3 : 1;
      paint.fillStyle = side;
      knot(x + 2, bottom - h, w - 4, h);
      paint.fillStyle = fill;
      knot(x + 2, bottom - h, w - 4, h - THICK);
      paint.fillStyle = ink;
      paint.font = `400 ${w < 30 ? 15 : 20}px Lalezar, sans-serif`;
      paint.fillText(noteName(note.midi), x + w / 2, bottom - THICK - 4);
    }
    paint.globalAlpha = 1;
    // Funken und, im Takt, wie genau es war
    for (const { key, at, word } of effects) {
      const { x: left, w } = columns.get(key);
      const x = left + w / 2;
      if (word) {
        const t = (time - at) / GLOW;
        paint.globalAlpha = Math.min(1, 2 * (1 - t));
        paint.font = '400 24px Lalezar, sans-serif';
        paint.lineWidth = 5;
        paint.strokeStyle = '#2a0f2d';
        paint.fillStyle = word === 'Genau!' ? '#f6c063' : '#fdf1dc';
        const inside = Math.min(width - 38, Math.max(38, x));
        paint.strokeText(word, inside, height - 60 - 50 * t);
        paint.fillText(word, inside, height - 60 - 50 * t);
        paint.globalAlpha = 1;
      }
      const t = (time - at) / 380;
      if (t >= 1) continue;
      const size = 9 * (1 - t);
      paint.fillStyle = '#f6c063';
      for (let i = 0; i < 7; i++) {
        const angle = Math.PI * (1 + i / 6);
        paint.save();
        paint.translate(x + Math.cos(angle) * 60 * t, height - 6 + Math.sin(angle) * 70 * t);
        paint.rotate(Math.PI / 4);
        paint.fillRect(-size / 2, -size / 2, size, size);
        paint.restore();
      }
    }
  }

  // Tasten hervorheben; das DOM wird nur bei Änderungen angefasst
  const lit = { next: '', down: '' };
  function light(kind, keys) {
    const wanted = keys.join();
    if (lit[kind] === wanted) return;
    lit[kind] = wanted;
    for (const el of root.querySelectorAll(`.${kind}`)) el.classList.remove(kind);
    for (const key of keys) keyElement(key)?.classList.add(kind);
  }
  const keyElement = (key) => root.querySelector(`[data-key="${key}"]`);

  /* ---------- Ablauf ---------- */
  function loop() {
    frame = requestAnimationFrame(loop);
    lesson.advance(now());
    const { position, notes } = lesson;
    if (mode === 'listen') {
      for (const phrase of lesson.upcoming(ctx.currentTime + LOOKAHEAD)) {
        if (original && sound === 'original') continue;
        engine.play(played(phrase, piece.inst, board.shift, lesson.rate), phrase.when - (original ? LEAD : 0), original ? BESIDE : 1);
      }
      light('down', notes.filter((n) => n.beat <= position && position < n.beat + n.beats - .06).map((n) => n.key));
    } else {
      light('next', lesson.next ? [lesson.next.key] : []);
      if (mode === 'wait' && original) follow(position);
      tape?.sing(lesson.sings);
    }
    showStreak();
    if (position !== drawn || effects.length) { // wartet die Übung auf eine Taste, steht das Bild
      draw(position, notes);
      map.place(position);
    }
    if (!lesson.done) return;
    if (looping) start();
    else finish();
  }

  /** Beim Üben läuft das Original nur, solange die Noten laufen, und wartet mit ihnen auf die richtige Taste. */
  function follow(position) {
    const from = position / lesson.rate;
    const ahead = tape ? tape.at(ctx.currentTime) - from : Infinity;
    const waits = lesson.next && position >= lesson.next.beat;
    if (from < 0 || (waits && ahead > OFF)) silence(.05);
    if (from < 0 || waits || Math.abs(ahead) < OFF) return;
    silence(.03);
    tape = engine.tape(original, { from, ...voicing() });
  }

  /** Wie das Original klingt: Beim Keyboard eines Lieds mit eigener Keyboard-Spur schweigt nach einem Fehler nur sie. */
  const voicing = () => ({ level: app.originals.level, solo: original.numberOfChannels > 1 && !piece.part, sings: lesson.sings });

  function silence(fade) {
    tape?.stop(fade);
    tape = undefined;
  }

  /** Holt das Original im gewählten Tempo. Ergebnis: false, wenn der Nutzer das Warten abbricht oder schon weiter ist. */
  async function fetchOriginal() {
    original = undefined;
    if (!piece.original || sound === 'notes') return true;
    const mine = piece;
    const { signal, progress } = openBusy('Das Original wird vorbereitet …');
    try {
      original = await app.originals.get(soundOf(piece.id), beat.bpm / piece.bpm, (share) => { signal.throwIfAborted(); progress(share); });
      if (!original) app.toast('Die Aufnahme zu diesem Song ist nicht mehr da. Du hörst nur die Noten.');
    } catch (error) {
      if (!signal.aborted) throw error;
    } finally {
      if (!signal.aborted) $('busy').close();
    }
    return !signal.aborted && visible() && piece === mine;
  }

  async function start() {
    halt();
    beat.setBpm(piece.bpm * speed);
    if (!await fetchOriginal()) return;
    $('lesson-card').hidden = true;
    if (board.rhythm) beat.setRhythm(board.rhythm.id);
    const when = ctx.currentTime + .15;
    const waits = mode === 'wait';
    lesson = new Lesson(chosen(), { mode, bpm: beat.bpm, start: runUp(), inst: piece.inst });
    lesson.begin(when);
    if (original && !waits) {
      const from = lesson.start / lesson.rate;
      tape = engine.tape(original, { from: Math.max(0, from), when: when + Math.max(0, -from), ...voicing() });
    }
    if (board.rhythm && !waits) beat.start(when);
    loop();
  }

  function halt() {
    cancelAnimationFrame(frame);
    beat.stop();
    silence();
    if (lesson && mode === 'listen') engine.stopAll();
    light('next', []);
    light('down', []);
    effects = [];
    lesson = null;
    showStreak();
  }

  function card({ image, title, stars, text, button, done = false }) {
    $('lesson-card').hidden = false;
    $('lesson-image').hidden = !image;
    if (image) $('lesson-image').src = image;
    $('lesson-verdict').textContent = title;
    $('lesson-stars').hidden = stars === undefined;
    $('lesson-stars').setAttribute('aria-label', `${stars} von 3 Sternen`);
    [...$('lesson-stars').children].forEach((star, i) => star.classList.toggle('on', i < stars));
    $('lesson-hint').textContent = text;
    $('lesson-sound').querySelector('b').textContent = soundName();
    $('lesson-sound').hidden = done;
    $('lesson-start').textContent = button;
    $('lesson-other').hidden = !done;
    $('lesson-restart').hidden = !first;
  }

  /** Womit der Song klingt, in Worten */
  function soundName() {
    const { name } = INSTRUMENTS[piece.inst];
    if (!piece.original || sound === 'notes') return name;
    const own = piece.parts.length > 1 && !piece.part ? 'Keyboard aus dem Lied' : 'Original-Aufnahme';
    return sound === 'both' ? `${own} und ${name}` : own;
  }

  function ready(title = '') {
    halt();
    showPlace();
    card({ title, text: looping ? `Diese ${chosen().length} Noten kommen immer wieder, bis sie sitzen. Eine andere Stelle wählst du oben im Notenbild.` : HINTS[mode], button: 'Start' });
  }

  function finish() {
    const heardOnly = mode === 'listen';
    const result = lesson.result();
    const { longest } = lesson;
    silence(1.5); // ausklingen lassen statt abreißen
    halt();
    if (heardOnly) { pick('wait'); ready('Jetzt du!'); return; }
    const best = first ? false : onResult(piece, result); // nur ganze Durchgänge zählen
    const [image, title] = PRAISE[result.stars];
    const percent = Math.round(result.share * 100);
    card({ image, title, stars: result.stars, text: `${percent} % getroffen${best ? ', dein bestes Ergebnis' : ''}.${longest > 1 ? ` Längste Serie: ${longest}.` : ''}`, button: 'Nochmal', done: true });
    if (result.stars === 3) celebrate($('lesson-card'));
  }

  /* ---------- Noten verbessern ---------- */
  let sample; // Aufnahme in normalem Tempo zum Nachhören
  let hearing; // Zeitgeber, der sie nach einer Note wieder anhält
  const fixer = initNoteFix({
    show(index, quiet) {
      first = index;
      for (const note of board.notes) note.state = undefined;
      const note = board.notes[index];
      note.state = 'chosen';
      draw(note.beat, board.notes);
      map.place(note.beat);
      map.announce();
      light('next', [note.key]);
      if (!quiet) hear(note);
    },
    change(notes) {
      piece.parts[piece.part].notes = notes;
      piece.edited = true;
      board.notes = placeIn(notes, board.from, board.to);
      map.draw(board.notes);
      onChange();
    },
    done() {
      const { beat } = board.notes[first];
      closeFix();
      layout();
      ready(goTo(beat));
      $('lesson-start').focus();
    },
  });
  /** Spielt die Stelle der Aufnahme, an der die Note liegt; ohne Aufnahme die Note selbst. */
  function hear({ beat: at, beats, midi }) {
    const rate = piece.bpm / 60;
    clearTimeout(hearing);
    silence(.03);
    if (!sample) { engine.play({ type: 'note', inst: piece.inst, midi: midi + board.shift, dur: beats / rate, vel: .8 }); return; }
    tape = engine.tape(sample, { from: Math.max(0, at / rate), level: app.originals.level });
    hearing = setTimeout(silence, Math.max(.35, beats / rate) * 1000, .08);
  }
  async function openFix() {
    halt();
    sample = piece.original && await app.originals.get(soundOf(piece.id), 1);
    if (!visible()) return; // inzwischen woanders
    const { beat } = board.notes[first];
    fixing = true;
    $('lesson').classList.add('fixing');
    $('lesson-card').hidden = true;
    markLoop();
    layout();
    goTo(beat); // jetzt sind alle Noten zu sehen
    fixer.open(piece.parts[piece.part].notes, first);
    $('fix-hear').focus(); // der Knopf davor ist mit dem Fenster verschwunden
  }
  function closeFix() {
    fixing = false;
    sample = undefined;
    clearTimeout(hearing);
    $('lesson').classList.remove('fixing');
  }

  /* ---------- Bedienung ---------- */
  const fingers = touchKeys(root, {
    press(el, vel) {
      const key = +el.dataset.key;
      let midi = +el.dataset.midi;
      if (fixing) {
        fixer.press(key, board.notes[first].midi);
        ({ midi } = board.notes[first]);
      }
      if (lesson) {
        lesson.advance(now());
        const note = lesson.press(key);
        // Kommt eine Taste im Song in zwei Stimmungen vor (E und E↓), gilt die der nächsten Note
        // und die Note klingt in ihrer wahren Lage, auch wenn sie auf den wenigen Tasten um eine Oktave verrückt liegt
        midi = (note ?? lesson.notes.find((n) => n.state === 'open' && n.key === key))?.pitch ?? midi;
        if (note) {
          const off = (lesson.position - note.beat) / lesson.rate;
          const word = mode === 'tempo' ? (Math.abs(off) < EXACT ? 'Genau!' : off < 0 ? 'zu früh' : 'zu spät') : undefined;
          for (const effect of effects) effect.word = undefined; // nur das neueste Wort, sonst stehen sie übereinander
          effects.push({ key, word, at: performance.now() });
          if (CHEERS.has(lesson.streak)) cheer(...CHEERS.get(lesson.streak));
          if (original && sound === 'original') return SILENT_NOTE; // die Antwort kommt aus der Aufnahme
        } else if (mode !== 'listen') {
          el.classList.add('wrong');
          setTimeout(() => el.classList.remove('wrong'), 260);
        }
      }
      return engine.noteOn(piece.inst, midi + board.shift, undefined, vel, lesson && original ? BESIDE : 1);
    },
  });

  function pick(id) {
    mode = id;
    for (const button of $('lesson-modes').children) button.setAttribute('aria-checked', button.dataset.mode === id);
  }
  $('lesson-modes').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    halt(); // vor dem Umschalten, damit ein Vorspiel verstummt
    pick(button.dataset.mode);
    ready();
  });

  /* ---------- Einstellungen ---------- */
  const list = (names) => Object.entries(names).map(([id, name]) => ({ id, name }));
  const options = $('options');
  $('lesson-options').addEventListener('click', () => {
    if (lesson) ready(goTo(lesson.position)); // die Übung wartet so lange
    chips($('opt-speed'), SPEEDS.map((share) => ({ id: String(share), name: `${share * 100} %` })), String(speed), (id) => { speed = +id; ready(place()); });
    const showPlayer = () => { $('opt-player').hidden = Boolean(piece.original) && sound === 'original'; };
    chips($('opt-sound'), list(SOUNDS), sound, (id) => { sound = id; showPlayer(); ready(place()); });
    chips($('opt-notes'), list(NOTES), amount, (id) => {
      const { beat } = board.notes[first];
      amount = id;
      layout();
      ready(goTo(beat));
    });
    showPlayer();
    chips($('opt-loop'), list({ all: 'Ganzer Song', section: 'Eine Stelle' }), looping ? 'section' : 'all', (id) => { looping = id === 'section'; ready(place()); });
    $('opt-original').hidden = !piece.original;
    $('opt-inst').textContent = INSTRUMENTS[piece.inst].name;
    $('opt-fix').hidden = !piece.imported;
    options.showModal();
  });
  $('opt-done').addEventListener('click', () => options.close());
  options.addEventListener('click', (e) => { if (e.target === options) options.close(); }); // neben das Fenster getippt
  $('opt-fix').addEventListener('click', () => { options.close(); openFix(); });
  $('opt-inst').addEventListener('click', () => {
    options.close();
    app.pickInstrument({
      selected: piece.inst, text: 'Wer soll die Melodie spielen? Tippe eins an und hör rein.', action: 'Nehmen',
      sample(inst) {
        const rate = piece.bpm / 60;
        const [shift, notes] = [shiftFor(inst, board.notes), board.notes.slice(first)];
        return phrases(notes, inst).map((phrase) => ({ ...played(phrase, inst, shift, rate), t: (phrase.beat - notes[0].beat) / rate })).filter(({ t }) => t < TASTE);
      },
      onDone(inst) {
        piece.inst = inst;
        if (piece.imported) onChange();
        board.shift = shiftFor(inst, board.notes);
        ready(place());
      },
    });
  });
  $('lesson-start').addEventListener('click', start);
  $('lesson-restart').addEventListener('click', () => { first = 0; ready(); });
  $('lesson-other').addEventListener('click', () => history.back());

  const visible = () => piece && !$('lesson').hidden;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || !lesson) return;
    if (mode === 'wait') silence(); // wartende Noten warten auch hier
    else ready(goTo(lesson.position));
  });
  addEventListener('resize', () => {
    if (!visible() || canvas.parentElement.clientWidth === board.width) return;
    light('next', []);
    light('down', []);
    layout();
    if (!lesson) { showPlace(); return; } // Start oder Ergebnis bleiben stehen
    const moved = chosen();
    lesson.notes.forEach((note, i) => Object.assign(note, moved[i])); // andere Tasten, Gespieltes bleibt gespielt
    markLoop();
    drawn = NaN; // auch zeichnen, wenn die Übung gerade wartet
  });

  return {
    /** Stück auswählen; die Seite selbst öffnet sich über #lesson. */
    open(next) {
      piece = next;
      first = 0;
    },
    show() {
      if (!piece) { location.replace('#learn'); return; }
      app.beat.stop();
      app.studio.stop();
      $('lesson-title').textContent = piece.name;
      const parts = $('lesson-parts');
      parts.hidden = piece.parts.length < 2;
      chips(parts, piece.parts.map((part, i) => ({ id: String(i), name: part.name })), String(piece.part), (i) => {
        halt();
        piece.part = +i;
        first = 0;
        layout();
        ready();
      });
      layout();
      ready();
    },
    hide: () => { if (piece) { halt(); closeFix(); fingers.releaseAll(); } },
    busy: () => Boolean(lesson),
  };
}
