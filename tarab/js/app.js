// Einstieg: laden, starten, Seiten wechseln, Beat- und Aufnahmeleiste, Bühne.
import { loadSounds, Engine } from './engine.js';
import { Beat } from './beat.js';
import { Originals } from './originals.js';
import { Studio } from './studio.js';
import { RHYTHMS } from './theory.js';
import { CREDITS } from './samples.js';
import { NET } from './melody.js';
import { keepOffline } from './offline.js';
import { connect, log, myName, setMyName, startLog } from './online.js';
import { $ } from './ui/dom.js';
import { calm, danceSteps, pose, still, tilt } from './ui/motion.js';
import { initInstruments } from './ui/instruments.js';
import { initKeyboard } from './ui/keyboard.js';
import { initDrums } from './ui/drums.js';
import { initRug } from './ui/rug.js';
import { initBoard } from './ui/board.js';
import { initCutter } from './ui/cutter.js';
import { initMixer } from './ui/mixer.js';
import { initLearn } from './ui/learn.js';
import { initSing } from './ui/sing.js';
import { initShare } from './ui/share.js';
import { apple, initInstall } from './ui/install.js';
import { isSongLink } from './share.js';

const SCREENS = ['menu', 'keyboard', 'learn', 'lesson', 'drums', 'rug', 'board', 'sing', 'mixer'];
const STREET = 'bilder/strasse.webp'; // Zwischenbild für Seiten ohne eigene Figur
const SLEEPERS = [['sofa', 'Ein Freund schläft auf dem Sofa'], ['bett', 'Ein Freund ist mit dem Handy in der Hand eingeschlafen']];
const SLEEP_AFTER = 45000;

const LICENSE_URL = {
  CC0: 'https://creativecommons.org/publicdomain/zero/1.0/deed.de',
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/deed.de',
};

const LOAD_STEPS = [
  [0, 'Tee wird aufgesetzt'], [.2, 'Oud wird gestimmt'], [.45, 'Darbuka wird angewärmt'],
  [.7, 'Geige sucht ihren Bogen'], [.9, 'Gleich geht’s los'],
];

// iPhone: Ton auch bei stummgeschaltetem Klingelschalter
if (navigator.audioSession) navigator.audioSession.type = 'playback';

const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
let app;
let started = false;
let screen = 'start';

/* ---------- Kleine Helfer ---------- */
let toastTimer;
function toast(text) {
  const el = $('toast');
  (document.querySelector('dialog[open]') ?? $('app')).append(el); // hinter einem offenen Fenster wäre er nicht zu lesen
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}
addEventListener('close', () => $('app').append($('toast')), true); // schließt das Fenster, bleibt der Hinweis stehen

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Über das Foto legt sich, sobald es läuft, der passende Film. Ohne Film bleibt das Foto.
function playFilm(photo) {
  if (calm || navigator.connection?.saveData) return;
  let video = photo.querySelector('video');
  if (video && !video.src.endsWith(`/${photo.dataset.film}.mp4`)) { video.remove(); video = null; }
  if (!video) {
    video = document.createElement('video');
    Object.assign(video, { muted: true, loop: true, playsInline: true, src: `bilder/${photo.dataset.film}.mp4` });
    video.setAttribute('aria-hidden', 'true');
    video.addEventListener('playing', () => video.classList.add('on'));
    photo.append(video);
  }
  video.play().catch(() => { /* Stromsparmodus: das Foto bleibt stehen */ });
}
// Filme laufen nur, solange ihr Foto zu sehen ist
const films = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) playFilm(target);
    else target.querySelector('video')?.pause();
  }
});
function watchFilms() {
  films.disconnect(); // danach meldet der Beobachter jedes Foto neu
  document.querySelectorAll('[data-film]').forEach((photo) => films.observe(photo));
}

/* ---------- Kein Zoom beim Spielen ---------- */
// Das iPhone zoomt beim schnellen Doppeltippen und mit zwei Fingern, auch wenn die Seite es per CSS und Viewport abstellt.
function stopZoom() {
  const still = { passive: false };
  // Spielflächen reagieren auf pointerdown, dort darf der Browser gar nichts Eigenes mehr tun
  for (const surface of document.querySelectorAll('.touch')) surface.addEventListener('touchstart', (e) => e.preventDefault(), still);
  // Überall sonst bleibt das Antippen erhalten, nur die Zoom-Gesten entfallen
  for (const type of ['dblclick', 'gesturestart']) document.addEventListener(type, (e) => e.preventDefault(), still);
}

/* ---------- Seitenwechsel ---------- */
function swap(id) {
  app.pages[screen]?.hide?.();
  $(screen).hidden = true;
  $(id).hidden = false;
  $('app').classList.remove('dance'); // auf der neuen Seite mit der nächsten Eins neu einsetzen
  $('app').dataset.screen = id;
  $('transport').hidden = id === 'lesson'; // die Übung hat ihren eigenen Beat
  screen = id;
  app.pages[id]?.show?.();
  const title = $(id).querySelector('h2');
  if (id !== 'lesson') log(`Öffnet: ${id === 'menu' ? 'Menü' : title.firstChild.textContent.trim()}`); // die Übung meldet ihren Song selbst
  title.tabIndex = -1;
  title.focus({ preventScroll: true }); // Vorlesehilfen und Tastatur machen auf der neuen Seite weiter
  runStage();
}

let wiping = false;
async function show(id) {
  if (id === screen || wiping) return;
  const inside = [id, screen].every((s) => s === 'learn' || s === 'lesson');
  if (calm || id === 'menu' || inside) { swap(id); return; }

  wiping = true;
  try {
    await wipeTo(id);
  } finally { // auch wenn eine Seite nicht aufgeht, darf der Vorhang nicht zubleiben
    $('wipe').hidden = true;
    wiping = false;
  }
  route(); // falls währenddessen weitergetippt wurde
}

async function wipeTo(id) {
  const wipe = $('wipe');
  const [left, figure, right] = wipe.children;
  const style = getComputedStyle($(id));
  wipe.style.setProperty('--ground', style.getPropertyValue('--ground'));
  wipe.style.setProperty('--on', style.getPropertyValue('--on') || 'var(--cloth)');
  const puppet = $(id).querySelector('.puppet');
  wipe.classList.toggle('full', !puppet);
  figure.children[0].src = puppet?.src ?? STREET;
  figure.children[1].textContent = $(id === 'lesson' ? 'learn' : id).querySelector('h2 span').textContent; // die Übung gehört zu Lernen
  wipe.inert = false;
  wipe.hidden = false;

  const ease = 'cubic-bezier(.6, 0, .2, 1)';
  // Die Hälften schwingen wie Zelttüren um ihre äußere Kante; 90 Grad: offen und unsichtbar
  const swing = (el, from, to, ms) => el.animate({ transform: [from, to].map((deg) => `perspective(1100px) rotateY(${deg}deg)`) }, { duration: ms, easing: ease, fill: 'both' });
  const front = 'translateZ(500px) perspective(900px)'; // wie bei pose: Safari stellt sonst die Hälften vor die Figur
  const pop = figure.animate({ transform: [`${front} translateZ(-900px) rotateY(-70deg)`, `${front} translateZ(50px) rotateY(12deg)`, front], opacity: [0, 1, 1] }, { duration: 340, delay: 90, easing: 'ease-out', fill: 'both' });
  swing(left, 90, 0, 240);
  await swing(right, -90, 0, 240).finished;
  swap(id);
  await pop.finished;
  figure.animate({ opacity: [1, 0], transform: [front, `${front} translateZ(300px)`] }, { duration: 180, delay: 130, fill: 'both' });
  await new Promise((done) => setTimeout(done, 150));
  wipe.inert = true; // sobald die Seite zu sehen ist, kommen Tipps schon bei ihr an
  swing(left, 0, 90, 260);
  await swing(right, 0, -90, 260).finished;
  for (const el of [left, figure, right]) el.getAnimations().forEach((a) => a.cancel());
}

// Jeder Verlaufseintrag merkt sich, von welcher Seite er kam. Nur wenn das die höhere Ebene ist, darf der Zurück-Pfeil
// im Verlauf zurückgehen, sonst führte er nach einem direkten Link wie #drums aus der App hinaus.
function markEntry(from) {
  if (!history.state) history.replaceState({ from }, '');
}

function route() {
  if (!started) return;
  const { hash } = location;
  if (isSongLink(hash)) {
    history.replaceState(history.state, '', '#mixer'); // Neuladen soll den Song nicht nochmal öffnen
    app.share.receive(hash);
  }
  if (hash.startsWith('#spezial=')) {
    history.replaceState(history.state, '', '#learn'); // der Code soll nicht in der Adresse stehen bleiben
    app.unlock(hash);
  }
  const id = location.hash.slice(1);
  show(SCREENS.includes(id) ? id : 'menu');
}

/* ---------- Bühne: Freunde tanzen im Takt ---------- */
const stage = { running: false, energy: 0, angle: 0, beat: 0, dancer: null };
const wave = new Float32Array(1024);
const puppetNow = () => (calm ? null : $(screen).querySelector('.puppet'));

// Läuft nur, solange es etwas zu zeigen gibt, das vom Klang oder von der Aufnahme abhängt
function runStage() {
  if (stage.running) return;
  stage.running = true;
  requestAnimationFrame(animateStage);
}
function animateStage(now) {
  const { beat, studio } = app;
  const puppet = !beat.playing && !stage.dancer && puppetNow(); // ohne Beat wippt die Figur leicht und hüpft bei jedem Ton
  if (puppet && $('sleep').hidden) {
    app.engine.analyser.getFloatTimeDomainData(wave);
    let sum = 0;
    for (const v of wave) sum += v * v;
    const level = Math.min(1, Math.sqrt(sum / wave.length) * 5);
    stage.energy = Math.max(level, stage.energy * .88);
    stage.angle += (Math.sin(now / 900) * 2 - stage.angle) * .16;
    puppet.style.transform = pose({ y: -10 * stage.energy, lean: stage.angle, grow: .05 * stage.energy });
  }
  if (studio.recording || studio.playing) {
    const s = studio.position();
    if (studio.recording) $('record-time').textContent = clock(s);
    app.pages.mixer.progress(s);
  }
  stage.running = Boolean(puppet || studio.recording || studio.playing);
  if (stage.running) requestAnimationFrame(animateStage);
}

// Je Schlag eine fertige Bewegung: Sie läuft auf der Grafikkarte und stockt auch dann nicht, wenn gerade viel zu tun ist
function danceBeat(ms) {
  leaveStage();
  stage.dancer = puppetNow();
  stage.dancer?.animate({ transform: danceSteps(stage.beat++) }, { duration: ms, fill: 'forwards' });
}
function leaveStage() {
  still(stage.dancer);
  stage.dancer = null;
  runStage();
}
function endDance() {
  Object.assign(stage, { beat: 0, angle: 0 });
  const rest = stage.dancer?.animate({ transform: pose({}) }, { duration: 300, easing: 'ease-out' }); // aus der jetzigen Haltung
  if (rest) rest.onfinish = leaveStage;
}

/* ---------- Leiste unten ---------- */
function initTransport() {
  const { beat, studio } = app;
  const sync = () => {
    $('beat-toggle').setAttribute('aria-pressed', beat.playing);
    $('beat-name').textContent = RHYTHMS.find((r) => r.id === beat.rhythmId)?.name ?? 'Eigener';
    $('record').setAttribute('aria-pressed', studio.recording);
    $('record-label').textContent = studio.recording ? 'Stopp' : 'Aufnahme';
    $('record-time').textContent = clock(studio.recording ? studio.position() : 0);
    const n = studio.tracks.length;
    $('track-count').textContent = n === 1 ? '1 Spur' : `${n} Spuren`;
  };
  $('beat-toggle').addEventListener('click', () => (beat.playing ? beat.stop() : beat.start()));
  $('record').addEventListener('click', () => {
    if (screen === 'sing') { app.pages.sing.toggle(); return; } // dort nimmt derselbe Knopf die Stimme auf
    if (!studio.recording) { studio.record(); return; }
    const before = studio.tracks.length;
    studio.stop();
    if (studio.tracks.length === before) toast('Nichts gespielt, nichts gespeichert.');
    else if (studio.saved) toast('Spur gespeichert. Du findest sie im Studio.');
    else toast('Der Speicher ist voll oder gesperrt. Teile den Song, bevor du die App schließt.');
  });
  studio.addEventListener('limit', () => toast('Drei Minuten sind voll, die Aufnahme ist beendet.'));
  beat.addEventListener('change', sync);
  studio.addEventListener('change', sync);
  beat.addEventListener('step', ({ detail: { step } }) => {
    if (step % beat.perBeat) return;
    danceBeat(beat.stepDuration * beat.perBeat * 1000);
    if (!step) $('app').classList.add('dance'); // setzt genau auf der Eins ein
  });
  beat.addEventListener('change', () => {
    $('app').classList.remove('dance');
    $('app').style.setProperty('--beat', `${beat.stepDuration * beat.perBeat}s`);
    if (!beat.playing) endDance();
    runStage();
  });
  studio.addEventListener('change', runStage);
  sync();
}

/* ---------- Eingeschlafen ---------- */
let sleepTimer;
let sleeper = 0;
function stayAwake() {
  clearTimeout(sleepTimer);
  sleepTimer = setTimeout(() => {
    if (app.beat.playing || app.studio.playing || app.studio.recording || app.pages[screen]?.busy?.() || document.querySelector('dialog[open]')) { stayAwake(); return; }
    const [name, alt] = SLEEPERS[sleeper++ % SLEEPERS.length];
    const photo = $('sleep').querySelector('.photo');
    photo.dataset.film = name;
    Object.assign(photo.querySelector('img'), { src: `bilder/${name}.webp`, alt });
    $('sleep').hidden = false;
    $('sleep').focus(); // auch mit Tastatur und Vorlesehilfe weckbar
  }, SLEEP_AFTER);
}

/* ---------- Start ---------- */
/** Nach Anruf, Siri oder Tab-Wechsel steht der Ton still; iPhones melden dann auch „interrupted“. */
function wake() {
  if (started && ctx.state !== 'running') ctx.resume().catch(() => { /* noch gesperrt: die nächste Berührung versucht es wieder */ });
}

/* Ein zweites Fenster hat gespeichert: Mit dem alten Stand hier ginge das beim nächsten Speichern verloren, also neu laden. */
const SAVED = ['tarab.song.v1', 'tarab.boards.v1', 'tarab.lieder.v1', 'tarab.lernen.v1'];
let outdated = false;
function catchUp() {
  if (outdated && !document.hidden && document.hasFocus()) location.reload();
}
addEventListener('storage', ({ key }) => {
  outdated ||= SAVED.includes(key);
  catchUp();
});
addEventListener('focus', catchUp);
document.addEventListener('visibilitychange', catchUp);

function start() {
  started = true;
  setMyName($('who').value);
  if (!$('notice').hidden) startLog('.touch, #rug-grid'); // nur wer den Hinweis gesehen hat, steht im LOG
  wake();
  if (!location.hash) history.replaceState(null, '', '#menu');
  markEntry();
  route();
  stayAwake();
  new Image().src = STREET; // vorladen
  if (apple && !navigator.audioSession) toast('Kein Ton? Schau nach dem Stummschalter am iPhone.');
}

function showProgress(share) {
  const step = LOAD_STEPS.filter(([from]) => share >= from).pop();
  if ($('load-text').textContent !== `${step[1]} …`) $('load-text').textContent = `${step[1]} …`;
  $('tea-level').style.transform = `translateY(${(1 - share) * 112}px)`;
}

async function boot() {
  $('who').value = myName();
  $('who').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  connect().then((online) => {
    $('notice').hidden = !online || started;
    $('start').classList.toggle('asks', !$('notice').hidden); // macht Platz für den Hinweis
  });
  let sounds;
  try {
    sounds = await loadSounds(ctx, showProgress);
  } catch (error) {
    console.error('Klänge konnten nicht geladen werden:', error);
    $('load-text').textContent = 'Die Klänge sind nicht angekommen. Prüfe dein Internet und versuch es nochmal.';
    $('go').textContent = 'Nochmal laden';
    $('go').disabled = false;
    $('go').addEventListener('click', () => location.reload(), { once: true });
    return;
  }
  const engine = new Engine(ctx, sounds);
  engine.addEventListener('missing', ({ detail }) => toast(`${detail} lädt noch, gleich geht’s.`));
  const beat = new Beat(engine);
  app = {
    ctx, engine, beat, studio: new Studio(engine, beat), originals: new Originals(ctx), pages: {}, toast, clock,
    // Eine Tonleiter für alles: Keyboard, Läufe und den Bass im Beat
    get maqam() { return beat.maqam; },
    set maqam(maqam) { beat.maqam = maqam; },
  };
  app.cut = initCutter(app);
  app.pickInstrument = initInstruments(app);
  app.pages = {
    keyboard: initKeyboard(app), drums: initDrums(app), rug: initRug(app), board: initBoard(app), mixer: initMixer(app),
    ...initLearn(app), sing: initSing(app),
  };
  app.share = initShare(app);
  initInstall(app);
  initTransport();

  $('credit-list').innerHTML = CREDITS.map((c) => `<li><a href="${c.url}" target="_blank" rel="noopener">${c.title}</a> von ${c.author}, <a href="${LICENSE_URL[c.license]}" target="_blank" rel="noopener">${c.license}</a></li>`).join('');
  $('show-credits').addEventListener('click', () => $('credits').showModal());
  $('sleep').addEventListener('click', () => { $('sleep').hidden = true; });

  // Zurück-Pfeil und Zurück-Taste des Handys führen beide eine Ebene höher
  let leaving = false; // ein Doppeltipp auf den Pfeil darf nicht zwei Schritte zurückgehen
  for (const back of document.querySelectorAll('.back')) {
    back.addEventListener('click', (e) => {
      e.preventDefault();
      if (leaving) return;
      if (history.state?.from === back.hash) { leaving = true; history.back(); }
      else location.replace(back.hash);
    });
  }
  addEventListener('hashchange', (e) => {
    leaving = false;
    markEntry(new URL(e.oldURL).hash);
    route();
  });
  // Bei Berührung zählt für iPhones erst das Loslassen als Erlaubnis für Ton, deshalb auch pointerup
  for (const type of ['pointerdown', 'pointerup', 'keydown']) {
    addEventListener(type, () => { wake(); if (started) stayAwake(); }, { capture: true });
  }
  let cutOff = false; // Aufnahme endete, weil die App in den Hintergrund ging
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      wake();
      watchFilms();
      if (cutOff) toast('Die Aufnahme wurde beim Verlassen der App beendet.');
      cutOff = false;
      return;
    }
    cutOff = app.studio.recording;
    app.studio.stop(); // vor dem Beat, dessen Raster die neue Spur noch braucht
    app.beat.stop();
    engine.stopAll();
    setTimeout(() => { if (document.hidden) ctx.suspend(); }, 2500); // Nachhall verklingen lassen, dann Akku sparen
  });
  stopZoom();
  $('menu').addEventListener('pointerdown', (e) => { // die Kachel gibt unter dem Finger nach
    const tile = e.target.closest('.tile');
    if (!tile) return;
    const box = tile.getBoundingClientRect();
    tilt(tile, (e.clientX - box.left) / box.width * 2 - 1, (e.clientY - box.top) / box.height * 2 - 1, 10);
  });
  document.addEventListener('contextmenu', (e) => { if (!e.target.closest('a')) e.preventDefault(); });

  // Filme erst danach, damit sie den Klängen beim Laden nicht die Leitung nehmen
  sounds.complete.then(() => {
    watchFilms();
    keepOffline([STREET, ...NET, ...SLEEPERS.map(([name]) => `bilder/${name}.webp`)]);
  }, (error) => {
    console.error('Einige Klänge fehlen:', error);
    toast('Einige Klänge sind nicht angekommen. Lade die Seite nochmal.');
  });
  showProgress(1);
  $('load-text').textContent = isSongLink(location.hash) ? 'Da wartet ein Song auf dich. Mach laut!' : 'Mach laut!';
  $('start').classList.add('ready');
  $('go').disabled = false;
  $('go').addEventListener('click', start, { once: true });
}

boot();
