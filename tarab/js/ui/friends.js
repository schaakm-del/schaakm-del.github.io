// Freunde: ein Ring aus Fotokarten, den man mit dem Finger dreht. Vorn läuft der Film; wer vorn steht, tanzt zum Beat und ruft beim Antippen.
import { $ } from './dom.js';
import { calm } from './motion.js';
import { FRIENDS, pictureOf, playFilm, setFilm } from './photos.js';

const STEP = 360 / FRIENDS.length; // Grad von Karte zu Karte
const GAP = 1.1; // Kartenbreiten von Mitte zu Mitte
const TILT = 17; // Grad, um die man von oben auf den Ring schaut, damit hinten der Rest der Runde zu sehen ist
const GLIDE = 190; // Millisekunden, nach denen noch gut ein Drittel des Weges fehlt
const SWING = 130; // so viele Millisekunden läuft der Ring beim Loslassen mit dem Tempo des Fingers weiter
const SLIP = 8; // so viele Pixel darf ein Finger beim Tippen verrutschen
const ENTRY = 150; // Grad, die der Ring beim Öffnen hereindreht

export function initFriends(app) {
  const ring = $('ring');
  ring.innerHTML = FRIENDS.map(({ alt }) => `<button class="friend" aria-label="${alt}"><span class="photo"><img alt=""></span></button>`).join('');
  const cards = [...ring.children];
  let angle = 0; // Drehung des Rings; bei 0 steht die erste Karte vorn, bei -STEP die zweite
  let target = 0;
  let width = 0;
  let front; // Karte, die gerade vorn steht
  let frame;
  let last;
  let finger;
  let sound;

  const photoOf = (card) => card.firstElementChild;
  /** Winkel der Karte zum Betrachter, von -180 bis 180. */
  const facing = (card) => ((cards.indexOf(card) * STEP + angle) % 360 + 540) % 360 - 180;

  function rest(card) {
    const photo = photoOf(card);
    photo.classList.remove('dancer');
    photo.style.transform = '';
    setFilm(photo);
    playFilm(photo); // nimmt den Film weg
  }

  function draw() {
    const radius = width * GAP / 2 / Math.tan(STEP / 2 * Math.PI / 180);
    const lift = radius * Math.sin(TILT * Math.PI / 180); // die Neigung schiebt die vordere Karte nach unten, hier kommt sie zurück in die Mitte
    let nearest = cards[0];
    for (const [i, card] of cards.entries()) {
      const at = facing(card);
      const depth = Math.cos(at * Math.PI / 180); // 1 vorn, -1 hinten
      card.style.transform = `perspective(${width * 6}px) translate3d(0, ${-lift}px, ${-radius}px) rotateX(${-TILT}deg) rotateY(${at}deg) translateZ(${radius}px) rotateX(${TILT * depth}deg)`; // zuletzt aufgerichtet
      card.style.zIndex = Math.round(depth * 100);
      card.style.opacity = .72 + .28 * depth;
      card.classList.toggle('away', depth < 0); // von hinten ist jede Karte ein Teppich
      const image = photoOf(card).firstElementChild;
      if (depth > .2 && !image.src) image.src = pictureOf(FRIENDS[i]);
      if (Math.abs(at) < Math.abs(facing(nearest))) nearest = card;
    }
    if (nearest === front) return;
    if (front) rest(front);
    front = nearest;
    photoOf(front).classList.add('dancer');
  }

  function settle() {
    setFilm(photoOf(front), FRIENDS[cards.indexOf(front)]);
    playFilm(photoOf(front));
  }

  function turn(now) {
    const passed = Math.min(50, now - (last ?? now));
    last = now;
    angle += (target - angle) * (1 - Math.exp(-passed / GLIDE));
    const there = Math.abs(target - angle) < .05;
    if (there) angle = target;
    draw();
    frame = there ? undefined : requestAnimationFrame(turn);
    if (there) settle();
  }
  function spinTo(goal) {
    target = Math.round(goal / STEP) * STEP;
    if (calm) angle = target;
    last = undefined;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(turn);
  }
  const stopTurning = () => { cancelAnimationFrame(frame); frame = undefined; };

  function pick(card) {
    if (card !== front) { spinTo(angle - facing(card)); return; }
    sound?.stop();
    sound = app.studio.capture.clip(FRIENDS[cards.indexOf(card)].call);
  }

  ring.addEventListener('pointerdown', (e) => {
    if (finger || e.button) return;
    finger = { id: e.pointerId, card: e.target.closest('.friend'), x: e.clientX, from: angle, start: e.clientX, speed: 0, at: e.timeStamp };
    ring.setPointerCapture(e.pointerId);
  });
  ring.addEventListener('pointermove', (e) => {
    if (e.pointerId !== finger?.id) return;
    if (!finger.moved && Math.abs(e.clientX - finger.start) <= SLIP) return;
    if (!finger.moved) { finger.moved = true; stopTurning(); finger.from = angle; finger.start = e.clientX; }
    const before = angle;
    angle = finger.from + (e.clientX - finger.start) / (width * GAP) * STEP; // eine Kartenbreite wischen dreht um eine Karte
    const passed = Math.max(1, e.timeStamp - finger.at);
    finger.speed = .6 * (angle - before) / passed + .4 * finger.speed;
    finger.at = e.timeStamp;
    draw();
  });
  const release = (e) => {
    if (e.pointerId !== finger?.id) return;
    const { card, moved, speed, at } = finger;
    finger = undefined;
    if (moved) spinTo(angle + (e.timeStamp - at < 60 ? speed * SWING * 4 : 0));
    else if (card && e.type === 'pointerup') pick(card);
  };
  ring.addEventListener('pointerup', release);
  ring.addEventListener('pointercancel', release);
  ring.addEventListener('click', (e) => { // detail 0: per Tastatur oder Vorlesehilfe ausgelöst
    const card = e.detail === 0 && e.target.closest('.friend');
    if (card) pick(card);
  });
  ring.addEventListener('focusin', ({ target: card }) => { if (card.matches(':focus-visible') && card !== front) pick(card); });

  function measure() {
    width = cards[0].offsetWidth;
    if (width) draw();
  }
  addEventListener('resize', measure);

  return {
    show() {
      if (!calm) angle = target + ENTRY;
      measure();
      spinTo(target);
    },
    hide() {
      stopTurning();
      finger = undefined;
      sound?.stop();
      if (front) rest(front);
      front = undefined;
    },
  };
}
