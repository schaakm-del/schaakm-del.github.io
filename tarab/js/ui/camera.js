// Schnappschuss mit der Frontkamera beim Öffnen der App, für das LOG. Sichtbar ist nur ein kurzer weißer Blitz,
// kein Vorschaubild und keine Verzögerung: Die Kamera läuft nur den Moment der Aufnahme, dann wird sie sofort gestoppt.
import { sendShot, log } from '../online.js';

const WIDTH = 240; // das Bild bleibt klein, damit es schnell geht und wenig Platz braucht
const QUALITY = 0.5;
const GAP = 15000; // nicht öfter als alle 15 s, auch wenn man schnell hin- und herwechselt

let last = 0;
let busy = false;

/** Lässt einmal einen weißen Rahmen aufblitzen, damit man merkt: Jetzt wurde ein Foto gemacht. */
function flash() {
  const el = document.createElement('div');
  el.className = 'shot-flash';
  el.addEventListener('animationend', () => el.remove(), { once: true });
  document.body.append(el);
}

async function snapshot(viaTouch) {
  if (busy || Date.now() - last < GAP || !navigator.mediaDevices?.getUserMedia) return;
  busy = true;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: WIDTH } } });
    const video = document.createElement('video');
    Object.assign(video, { srcObject: stream, muted: true, playsInline: true });
    await video.play();
    if (!video.videoWidth) await new Promise((done) => video.addEventListener('loadeddata', done, { once: true }));
    const height = Math.round(WIDTH * (video.videoHeight / video.videoWidth || 0.75));
    const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height });
    canvas.getContext('2d').drawImage(video, 0, 0, WIDTH, height);
    flash();
    last = Date.now();
    sendShot(canvas.toDataURL('image/jpeg', QUALITY));
  } catch (error) {
    // Fürs LOG festhalten, warum kein Foto kam. Eine fehlende Fingergeste (stiller Versuch) nicht melden, der Tipp holt es gleich nach
    if (/NotFound|NotReadable|Overconstrained/.test(error.name)) log('Kamera nicht verfügbar');
    else if (viaTouch && /NotAllowed|Security/.test(error.name)) log('Kamera nicht erlaubt');
  } finally {
    stream?.getTracks().forEach((track) => track.stop()); // Kamera sofort wieder aus
    busy = false;
  }
}

let armed = false;

/** iOS gibt die Kamera ohne Fingertipp manchmal nicht frei. Klappt der stille Versuch nicht, wird beim nächsten Tippen geknipst. */
function armOnTouch() {
  if (armed) return;
  armed = true;
  addEventListener('pointerdown', () => { armed = false; snapshot(true); }, { once: true, capture: true });
}

/** Beim Start (Tipp auf „Yalla, los!“ fragt der Browser nach der Erlaubnis) und bei jedem Wiederkommen ein Schnappschuss. */
export function initCamera() {
  snapshot(); // läuft noch im Tipp auf „Yalla, los!“, also fragt der Browser hier nach der Erlaubnis
  armOnTouch();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { snapshot(); armOnTouch(); } });
}
