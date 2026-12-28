// Song von YouTube: Das Video läuft im Fenster der App, das Mikrofon hört mit. Heruntergeladen wird nichts, das verbietet
// YouTube, und an den Ton des fremden Fensters lässt der Browser niemanden. Gesteuert wird es über Nachrichten statt über
// das Skript von YouTube: So läuft in der App kein fremder Code. Erst ein eingegebener Link stellt eine Verbindung her.
import { log } from '../online.js';
import { $ } from './dom.js';

const PLAYER = 'https://www.youtube-nocookie.com';
const HOST = /(?:^|[\s/.])(?:youtu\.be|youtube(?:-nocookie)?\.com)\//i;
const ID = /(?:youtu\.be\/|[?&]v=|\/(?:shorts|live|embed)\/)([\w-]{11})(?![\w-])/i;

const TEXTS = {
  empty: 'Kopiere bei YouTube den Link zum Video und füge ihn hier ein.',
  wrong: 'Das ist kein Link zu einem Video. Tippe bei YouTube auf Teilen und dann auf Link kopieren.',
  ready: 'Nimm die Kopfhörer ab und mach den Ton laut, denn die App hört über das Mikrofon mit. Such im Video die Stelle und tippe dann auf Zuhören.',
  running: 'Ich höre zu, höchstens 4 Minuten. Läuft das Video nicht, tippe es an.',
  blocked: 'YouTube spielt dieses Video hier nicht ab. Öffne es auf einem anderen Gerät und tippe in der App auf „App zuhören lassen“.',
};

/** Kennung des Videos aus einem Link, auch mitten in einem Text; sonst undefined. */
export const videoIn = (text) => (HOST.test(text) ? ID.exec(text)?.[1] : undefined);

/** onHear startet und beendet das Zuhören, onClose bricht es ab. */
export function initYoutube({ onHear, onClose }) {
  const dialog = $('tube');
  let frame;
  let title = '';

  const say = (key) => { $('tube-text').textContent = TEXTS[key]; };
  const send = (message) => frame?.contentWindow?.postMessage(JSON.stringify(message), PLAYER);
  const command = (func, ...args) => send({ event: 'command', func, args });

  function clear() {
    frame?.remove();
    frame = undefined;
    title = '';
    $('tube-hear').hidden = true;
    $('tube-form').hidden = false;
  }

  function load(id) {
    clear();
    frame = document.createElement('iframe');
    Object.assign(frame, {
      title: 'Video von YouTube', allow: 'autoplay; encrypted-media',
      referrerPolicy: 'strict-origin', // ohne Herkunft spielt YouTube nichts ab
      src: `${PLAYER}/embed/${id}?enablejsapi=1&playsinline=1&rel=0&origin=${encodeURIComponent(location.origin)}`,
    });
    frame.addEventListener('load', () => {
      send({ event: 'listening' }); // danach meldet das Video Titel und Fehler
      command('addEventListener', 'onError');
    });
    $('tube-video').append(frame);
    $('tube-hear').hidden = false;
    $('tube-form').hidden = true; // macht Platz: Video und Knopf passen dann auch auf kleine Handys
    say('ready');
    log(`YouTube-Link: youtu.be/${id}`);
  }

  addEventListener('message', ({ origin, source, data }) => {
    if (origin !== PLAYER || !frame || source !== frame.contentWindow) return;
    let message;
    try {
      message = JSON.parse(data);
    } catch {
      return; // nicht für uns
    }
    const named = message?.info?.videoData?.title;
    if (typeof named === 'string') title = named;
    if (message?.event !== 'onError') return;
    onClose();
    say('blocked');
  });

  $('tube-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = videoIn($('tube-link').value);
    $('tube-link').blur(); // die Tastatur verdeckt sonst das Video
    if (id) load(id);
    else say('wrong');
  });
  $('tube-hear').addEventListener('click', onHear);
  $('tube-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { clear(); onClose(); });
  $('song-tube').addEventListener('click', () => {
    $('tube-link').value = '';
    say('empty');
    dialog.showModal();
  });

  return {
    /** Titel des offenen Videos, sonst leer. */
    title: () => title,
    close: () => dialog.close(),
    /** Das Mikrofon ist offen: erst jetzt starten, denn beim Öffnen hält das iPhone laufende Videos an. */
    play: () => command('playVideo'),
    show(running) {
      $('tube-hear').textContent = running ? 'Stopp, Noten machen' : 'Zuhören';
      $('tube-hear').setAttribute('aria-pressed', running);
      if (!frame) return;
      if (!running) command('pauseVideo');
      say(running ? 'running' : 'ready');
    },
  };
}
