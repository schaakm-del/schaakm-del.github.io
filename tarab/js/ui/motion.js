// Räumliche Bewegung der Oberfläche. Es bewegen sich nur transform und opacity, damit Bedienung und Klang nie warten.

/** Wer im Handy „Bewegung reduzieren“ eingestellt hat, bekommt alles still und flach. Ohne Browser, in den Tests, gibt es die Abfrage nicht. */
export const calm = Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/** Bricht jede Bewegung eines Elements ab, es steht sofort wieder in Ruhe. */
export const still = (el) => el?.getAnimations().forEach((move) => move.cancel());

/**
 * Drückt ein Element an der Stelle (x, y) nach hinten und lässt es zurückfedern.
 * x und y zählen von der Mitte (0) bis zum Rand (-1 und 1), deg ist die Neigung am Rand.
 */
export function tilt(el, x, y, deg) {
  if (calm) return;
  still(el); // zwei Bewegungen gleichzeitig liefen nicht mehr auf der Grafikkarte
  const lean = (k) => `perspective(900px) translateZ(${-1.6 * deg * Math.max(0, k)}px) rotateX(${-y * deg * k}deg) rotateY(${x * deg * k}deg)`;
  el.animate({ transform: [1, -.4, .15, 0].map(lean) }, { duration: 420, easing: 'ease-out' });
}

/** Dreht frame wie einen Würfel weiter: old verschwindet zur Seite, next kommt herum. Danach ist old weg. */
export async function turnCube(frame, old, next) {
  const half = frame.clientWidth / 2;
  const side = (deg) => `perspective(${half * 7}px) translateZ(${-half}px) rotateY(${deg}deg) translateZ(${half}px)`;
  const move = (el, from, to) => el.animate({ transform: [side(from), side(to)] }, { duration: 750, easing: 'cubic-bezier(.6, 0, .2, 1)', fill: 'both' });
  frame.append(next);
  if (!calm) {
    move(old, 0, -90);
    await move(next, 90, 0).finished.catch(() => { /* das Fenster ging währenddessen zu */ });
    still(next);
  }
  old.remove();
}

/**
 * Haltung einer Figur als transform. Sie bewegt sich nur als Ganzes: x und y in Pixeln (Prozente liefen nicht auf der
 * Grafikkarte); nod (verneigen), turn (drehen) und lean (wippen) in Grad. translateZ vor perspective sieht man nicht:
 * Es legt nur fest, dass Safari die gedrehte Figur ganz hinter Schrift und Sprechblase zeichnet.
 */
export const pose = ({ x = 0, y = 0, nod = 0, turn = 0, lean = 0, grow = 0 }) => `translateZ(-300px) perspective(700px) translate(${x}px, ${y}px) rotateX(${nod}deg) rotateY(${turn}deg) rotate(${lean}deg) scale(${1 + grow})`;

// Tanzschritte: sway pendelt von Schlag zu Schlag zwischen -1 und 1, hop ist zwischen zwei Schlägen am größten, shake zittert doppelt so schnell
const STEPS = [
  (sway, hop) => ({ nod: -10 * (1 - hop), lean: 4 * sway }),
  (sway, hop) => ({ x: -7 * sway, y: -13 * hop, lean: 6 * sway }),
  (sway, hop, shake) => ({ x: 4 * shake, lean: 3 * sway + 2 * shake }),
  (sway, hop) => ({ y: -4 * hop, turn: 26 * sway, lean: 3 * sway }),
];
function danceStep(n, p) {
  const sway = (n % 2 ? -1 : 1) * Math.cos(Math.PI * p);
  return STEPS[Math.floor(n / 4) % STEPS.length](sway, Math.sin(Math.PI * p), Math.sin(4 * Math.PI * p));
}
/** Bewegung während des n-ten Schlags, ausgehend von der Haltung am Ende des vorigen. Alle vier Schläge wechselt der Schritt. */
export function danceSteps(n) {
  const during = Array.from({ length: 12 }, (_, i) => danceStep(n, (i + 1) / 12));
  return [n ? danceStep(n - 1, 1) : {}, ...during].map(pose);
}

const RISING = 16; // mehr Töne auf einmal steigen nicht auf, sonst stockt es auf schwachen Handys
/** Ein gespielter Ton steigt als Teppichknoten auf, x in Pixeln vom linken Rand der Bühne. */
export function rise(stage, x, color) {
  if (calm || stage.getElementsByClassName('tone').length >= RISING) return;
  const knot = document.createElement('i');
  knot.className = 'tone';
  knot.style.background = color;
  const drift = (Math.random() - .5) * 50;
  const at = (share, turn, size) => `translate(${x - 9 + drift * share}px, ${-stage.clientHeight * share}px) rotate(${turn}deg) scale(${size})`;
  knot.animate([
    { transform: at(0, 0, .4), opacity: 1 },
    { transform: at(.3, 25, 1.3), opacity: 1, offset: .25 },
    { transform: at(1, 90, .8), opacity: 0 },
  ], { duration: 1500, easing: 'ease-out' }).onfinish = () => knot.remove();
  stage.prepend(knot); // hinter die Figur
}

const WOOL = ['#fdf1dc', '#eda43a', '#d2404c', '#49b3a6', '#7f9be0'];
/** Bunte Wollflusen fliegen aus der Mitte von root hoch und trudeln herunter. */
export function celebrate(root) {
  if (calm) return;
  const { clientWidth: width, clientHeight: height } = root;
  for (let i = 0; i < 28; i++) {
    const bit = document.createElement('i');
    bit.className = 'confetti';
    bit.style.background = WOOL[i % WOOL.length];
    const x = (Math.random() - .5) * width;
    const turn = 200 + Math.random() * 300;
    const at = (share, y, angle) => `translate(${x * share}px, ${y}px) rotate3d(${1 - Math.random()}, 1, .3, ${angle}deg)`;
    bit.animate([
      { transform: at(0, 0, 0), easing: 'cubic-bezier(.1, .7, .4, 1)' },
      { transform: at(.8, -height * (.15 + Math.random() * .4), turn), opacity: 1, offset: .35, easing: 'ease-in' },
      { transform: at(1, height * .55, turn * 3), opacity: .6 },
    ], { duration: 1300 + Math.random() * 900 }).onfinish = () => bit.remove();
    root.append(bit);
  }
}
