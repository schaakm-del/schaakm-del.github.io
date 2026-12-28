// Gemeinsame Helfer der Oberfläche.
export const $ = (id) => document.getElementById(id);

/** Fremder Text (Dateinamen, Spurnamen) für die Verwendung in HTML. */
export const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const DECIDE = 45; // Millisekunden, in denen ein Wischen erkannt wird
const SLIP = 8; // so viele Pixel darf ein Finger beim Tippen verrutschen

/** Tippen in wischbaren Flächen: reagiert schon beim Aufsetzen, auch mit mehreren Fingern, aber nicht beim Scrollen. */
export function quickTaps(root, selector, onTap) {
  const waiting = new Map(); // pointerId -> { target, x, y, timer }
  const drop = ({ pointerId }) => {
    clearTimeout(waiting.get(pointerId)?.timer);
    waiting.delete(pointerId);
  };
  const fire = (e) => {
    const target = waiting.get(e.pointerId)?.target;
    drop(e);
    if (target) onTap(target);
  };
  root.addEventListener('pointerdown', (e) => {
    const target = e.target.closest(selector);
    if (target && e.button === 0) waiting.set(e.pointerId, { target, x: e.clientX, y: e.clientY, timer: setTimeout(fire, DECIDE, e) });
  });
  root.addEventListener('pointermove', (e) => {
    const start = waiting.get(e.pointerId);
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > SLIP) drop(e);
  });
  root.addEventListener('pointerup', fire);
  root.addEventListener('pointercancel', drop);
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
