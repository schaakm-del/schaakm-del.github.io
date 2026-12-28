// Songleiste der Übung: das ganze Stück als kleines Notenbild. Tippen, Ziehen oder die Pfeiltasten springen an eine Stelle.
import { $ } from './dom.js';

const EDGE = 4; // Pixel Luft über dem höchsten und unter dem tiefsten Ton

/** drag(beat) kommt, solange der Finger zieht, drop(beat) beim Loslassen; label(beat) nennt die Stelle in Worten. */
export function initSongMap({ drag, drop, label }) {
  const root = $('lesson-map');
  const canvas = root.querySelector('canvas');
  const paint = canvas.getContext('2d');
  const [passed, section, head] = root.querySelectorAll('i');
  let from = 0;
  let to = 1;
  let now = 0;
  let finger;

  // Alles in Anteilen der Breite: Sie ändert sich, wenn der Knopf daneben anders heißt
  const share = (beat) => Math.min(1, Math.max(0, (beat - from) / (to - from)));

  function place(beat) {
    now = Math.min(to, Math.max(from, beat));
    head.style.transform = `translateX(${share(now) * 100}%)`;
    passed.style.transform = `scaleX(${share(now)})`;
  }

  /** Für Bildschirmleser; während der Übung nicht bei jedem Bild. */
  function announce() {
    root.setAttribute('aria-valuenow', Math.round(share(now) * 100));
    root.setAttribute('aria-valuetext', label(now));
  }

  function beatAt(e) {
    const { left, width } = root.getBoundingClientRect();
    return from + (e.clientX - left) / width * (to - from);
  }
  root.addEventListener('pointerdown', (e) => {
    if (finger !== undefined) return;
    finger = e.pointerId;
    root.setPointerCapture(finger);
    place(beatAt(e));
    drag(now);
  });
  root.addEventListener('pointermove', (e) => {
    if (e.pointerId !== finger) return;
    place(beatAt(e));
    drag(now);
  });
  for (const type of ['pointerup', 'pointercancel']) {
    root.addEventListener(type, (e) => {
      if (e.pointerId !== finger) return;
      finger = undefined;
      drop(now);
    });
  }
  root.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -.05, ArrowDown: -.05, ArrowRight: .05, ArrowUp: .05, Home: -1, End: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    place(now + step * (to - from));
    drop(now);
  });

  return {
    /** Zeichnet das Stück; muss nach jeder Größenänderung neu kommen. */
    draw(notes) {
      const { clientWidth: width, clientHeight: height } = root;
      const x = (beat) => share(beat) * width;
      const scale = Math.min(2, devicePixelRatio || 1);
      from = notes[0].beat;
      to = Math.max(...notes.map((n) => n.beat + n.beats));
      const pitches = notes.map((n) => n.midi);
      const top = Math.max(...pitches);
      const step = (height - 2 * EDGE - 3) / Math.max(1, top - Math.min(...pitches));
      [canvas.width, canvas.height] = [width * scale, height * scale];
      paint.scale(scale, scale);
      paint.fillStyle = '#fdf1dc';
      for (const note of notes) paint.fillRect(x(note.beat), EDGE + (top - note.midi) * step, Math.max(1.5, x(note.beat + note.beats) - x(note.beat) - .5), 3);
    },
    place,
    announce,
    /** Hebt die Stelle hervor, die wiederholt wird; ohne Angabe verschwindet die Markierung. */
    mark(start, end) {
      section.hidden = start === undefined;
      if (!section.hidden) Object.assign(section.style, { left: `${share(start) * 100}%`, width: `${(share(end) - share(start)) * 100}%` });
    },
  };
}
