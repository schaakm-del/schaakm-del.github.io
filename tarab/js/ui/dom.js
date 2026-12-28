// Gemeinsame Helfer der Oberfläche.
export const $ = (id) => document.getElementById(id);

/** Fremder Text (Dateinamen, Spurnamen) für die Verwendung in HTML. */
export const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const DECIDE = 45; // Millisekunden, in denen ein Wischen erkannt wird
const HOLD = 400; // Millisekunden nach dem Tippen, ab denen ein liegender Finger als Halten zählt
const SLIP = 8; // so viele Pixel darf ein Finger beim Tippen verrutschen

/**
 * Tippen in wischbaren Flächen: reagiert schon beim Aufsetzen, auch mit mehreren Fingern, aber nicht beim Scrollen.
 * Liefert onTap wahr und bleibt der Finger liegen, folgt onHold.
 */
export function quickTaps(root, selector, onTap, onHold) {
  const fingers = new Map(); // pointerId -> { target, x, y, timer, tapped }
  const lift = ({ pointerId }) => {
    const finger = fingers.get(pointerId);
    fingers.delete(pointerId);
    clearTimeout(finger?.timer);
    return finger;
  };
  const tap = (finger) => {
    finger.tapped = true;
    if (onTap(finger.target) && onHold) finger.timer = setTimeout(onHold, HOLD, finger.target);
  };
  root.addEventListener('pointerdown', (e) => {
    const target = e.target.closest(selector);
    if (!target || e.button !== 0) return;
    const finger = { target, x: e.clientX, y: e.clientY };
    finger.timer = setTimeout(tap, DECIDE, finger);
    fingers.set(e.pointerId, finger);
  });
  root.addEventListener('pointermove', (e) => {
    const finger = fingers.get(e.pointerId);
    if (finger && Math.hypot(e.clientX - finger.x, e.clientY - finger.y) > SLIP) lift(e);
  });
  root.addEventListener('pointerup', (e) => {
    const finger = lift(e);
    if (finger && !finger.tapped) onTap(finger.target);
  });
  root.addEventListener('pointercancel', lift);
  root.addEventListener('click', (e) => { // detail 0: per Tastatur oder Vorlesehilfe ausgelöst
    const target = e.detail === 0 && e.target.closest(selector);
    if (target) onTap(target);
  });
}

/** Ziehen auf einer Zeitleiste: drag(0..1), solange der Finger liegt, drop(0..1) beim Loslassen. cancel: Der Browser scrollt stattdessen. */
export function scrub(root, { drag, drop, cancel = drop }) {
  let finger;
  const at = ({ clientX }) => {
    const { left, width } = root.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - left) / width));
  };
  const lift = (then) => (e) => {
    if (e.pointerId !== finger) return;
    finger = undefined;
    then(at(e));
  };
  root.addEventListener('pointerdown', (e) => {
    if (finger !== undefined || e.button) return;
    finger = e.pointerId;
    root.setPointerCapture(finger);
    drag(at(e));
  });
  root.addEventListener('pointermove', (e) => { if (e.pointerId === finger) drag(at(e)); });
  root.addEventListener('pointerup', lift(drop));
  root.addEventListener('pointercancel', lift(cancel));
}

const STEPS = { ArrowLeft: -.05, ArrowDown: -.05, ArrowRight: .05, ArrowUp: .05, Home: -1, End: 1 };
/** Dasselbe mit der Tastatur: move bekommt den Schritt als Anteil der Leiste. */
export function arrows(root, move) {
  root.addEventListener('keydown', (e) => {
    if (!(e.key in STEPS)) return;
    e.preventDefault();
    move(STEPS[e.key]);
  });
}

/** Auswahlleiste: eine Option aus mehreren, seitlich wischbar. */
export function chips(root, items, selected, onPick) {
  root.innerHTML = items.map((item) => `<button role="radio" data-id="${escape(item.id)}">${escape(item.name)}${item.ar ? ` <span lang="ar">${escape(item.ar)}</span>` : ''}</button>`).join('');
  const select = (id, scroll = true) => {
    for (const button of root.children) {
      const on = button.dataset.id === id;
      button.setAttribute('aria-checked', on);
      if (on && scroll) root.scrollTo({ left: button.offsetLeft - root.clientWidth / 2 + button.offsetWidth / 2, behavior: 'smooth' });
    }
  };
  root.onclick = (e) => { // ersetzt den alten Zuhörer, wenn die Leiste neu befüllt wird
    const button = e.target.closest('button');
    if (!button) return;
    select(button.dataset.id);
    onPick(button.dataset.id);
  };
  select(selected);
  return select;
}
