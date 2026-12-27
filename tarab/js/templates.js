// Vorlagen: kurze Anfänge zum Weiterbauen im Studio. Alle Läufe sind für diese App geschrieben, nichts ist nachgespielt.

import { HITS, INSTRUMENTS } from './samples.js';
import { MAQAMAT, RHYTHMS, parseTrack, scaleNote } from './theory.js';
import { feel } from './beat.js';

const SECTION = 8; // Schläge je Buchstabe in form, also zwei Takte
const HANDS = ['dum', 'tek', 'ka']; // Trommeln, die der Beat bei „h“ allein spielt
const SLIDES = { '<': -1, '>': 1 }; // angeschliffen von der Stufe darunter oder darüber

/*
 * form: ein Zeichen je Abschnitt, „-“ = Pause. Beim Beat h = nur Handtrommeln, x = alle.
 * Läufe: „Stufe/Schläge“ in Stufen des Maqams, ohne Länge gilt die vorige; „.“ = Pause, „0+4“ = Zusammenklang, „|“ = Taktstrich.
 * Statt einer Stufe geht auch ein Schlag aus HITS oder ein Ruf aus CLIPS. octave verschiebt in die Lage des Instruments.
 */
export const TEMPLATES = [
  {
    id: 'dabke', name: 'Dabke-Party', ar: 'حفلة دبكة', maqam: 'bayati', rhythm: 'party', beat: 'hxxxxx',
    lines: [
      { inst: 'bass', octave: -2, form: '-AAAAA', volume: 0.8, A: '0/.75 0 -3/.5 0/.75 0 -3/.5 | -1/.75 -1 -3/.5 0/.75 0 0/.5' },
      { inst: 'org', form: 'AA-BAB',
        A: '0/.25 1 2 1 2/.5 1 3 2/.25 1 2/.5 1 | 2/.25 3 2 1 0/.5 1 >0/1.5 -1/.25 1',
        B: '<4/.75 3/.25 4/.5 5 4/.25 3 2 3 4/1 | 5/.25 4 3 2 3 2 1 2 >1/.5 0 0/1' },
      { inst: 'mijwiz', form: '--A-D-', volume: 0.85, A: '<4/2 3/.5 4 3/.25 2 3 2 | 1/.5 2 1/.25 0 1 2 >0/2', D: '0/8' },
      { inst: 'strings', form: '--AAAA', volume: 0.6, A: '0+4/4 | -1+3/2 0+4' },
      { name: 'Rufe', form: 'A-B-BB', volume: 0.7, A: './6 pfiff/2', B: './3 ruf/1 ./3 ruf/1' },
    ],
  },
  {
    id: 'hochzeit', name: 'Hochzeit', ar: 'عرس', maqam: 'ajam', rhythm: 'malfuf', beat: 'xxxxxx',
    lines: [
      { inst: 'bass', octave: -2, form: '-AAAAA', volume: 0.7, A: '0/.75 0 0/.5 0/.75 0 0/.5 | 3/.75 3 3/.5 4/.75 4 4/.5' },
      { inst: 'akkordeon', form: '-AB-AB',
        A: '<4/1 2/.5 4 7/1 6/.5 5 | 5 7 5 3 4 3 1/1',
        B: '7/.75 6/.25 7/.5 4 2 4 7/1 | 8/.5 7 5 3 <6 5 4/1' },
      { inst: 'kanun', form: 'AAAAAA', volume: 0.8, A: '0/.5 2 4 7 4 2 4 2 | 3 5 7 5 4 6 8 6' },
      { inst: 'strings', form: '--AAAA', volume: 0.65, A: '0+2+4/4 | 0+3+5/2 -1+1+4' },
      { name: 'Klatschen', form: '--AAAA', A: './1 clap ./1 clap | ./1 clap clap/.5 ./.5 clap/1' },
      { name: 'Rufe', form: 'A--B-A', volume: 0.6, A: './4 zaghrouta', B: './3 ruf/1 ./3 ruf/1' },
    ],
  },
  {
    id: 'mawwal', name: 'Mawwal ruhig', ar: 'موال', maqam: 'hijaz', rhythm: 'wahda', beat: '-hxx',
    lines: [
      { inst: 'bass', octave: -2, form: '-AAA', volume: 0.65, A: '0/3 ./1 | 0/1.5 -1/.5 0/2' },
      { inst: 'oud', octave: -1, form: 'ABCB',
        A: '-7+0/1 1/.5 2 3 2 1 2 | 1/.25 2 1/.5 >0/1 -7+0/2',
        B: '-7/1 0/.5 4 ./.5 0 4 2 | -7/1 0/.5 4 ./.5 3 2 1',
        C: '-7/1 0/.5 5 ./.5 0 5 3 | -7/1 0/.5 4 ./.5 3 2 1' },
      { inst: 'ney', octave: 1, form: '-ABC',
        A: '<4/2.5 5/.5 4 3 | >3/1 2/.5 1 <2/1.5 ./.5',
        B: '<7/2 8/.5 7 6 5 | 4 5/.25 4 3/.5 2 1 >0/1.5',
        C: './4 | <3/.5 4 3 2 1 >0/1.5' },
      { inst: 'kanun', form: '---A', volume: 0.8, A: '7/.25 6 5 4 5 4 3 2 3 2 1 0 0+7/1 | ./4' },
      { inst: 'strings', form: 'AABA', volume: 0.6, A: '0+4/8', B: '0+3+5/4 | 0+4' },
    ],
  },
  {
    id: 'chobi', name: 'Chobi', ar: 'جوبي', maqam: 'kurd', rhythm: 'chobi', beat: 'hxxxxx',
    lines: [
      { inst: 'bass', octave: -2, form: '-AAAAA', volume: 0.8, A: '0/.5 0/1 0 -3/.5 -3/1 | -1/.5 -1/1 0 0/.5 0/1' },
      { inst: 'saz', octave: -1, form: 'AAAAAA', A: '0/.5 0/.25 1 2/.5 1 0/.25 1 2 3 2/.5 1 | 0 0/.25 1 2/.5 3 4/.25 3 2 1 0/1' },
      { inst: 'mijwiz', form: '--AB-B',
        A: '<4/1 4/.25 5 4 3 4/.5 3 2/.25 3 2 1 | 2/.5 3 2/.25 1 0 1 <0/2',
        B: '7/1 6/.5 5 6/.25 5 4 5 4/1 | 5/.5 4 3/.25 2 3 4 2 1 0 1 <0/1' },
      { inst: 'org', form: '-AAAAA', volume: 0.5, A: '0+2+4/.5 0+2+4 ./.5 0+2+4 ./2 | -1+1+3/.5 -1+1+3 ./.5 0+2+4 ./2' },
      { name: 'Rufe', form: 'A--B-B', volume: 0.7, A: './7 ruf/1', B: './3 ruf/1 ./2 pfiff' },
    ],
  },
  {
    id: 'kairo', name: 'Kairo-Abend', ar: 'ليل القاهرة', maqam: 'nahawand', rhythm: 'maqsum', beat: 'hxxxx',
    lines: [
      { inst: 'bass', octave: -2, form: 'AAAAB', volume: 0.7, A: '0/1.5 4/.5 0/1 -3 | 3/1.5 3/.5 -3/1 -1', B: '0/1.5 4/.5 0/1 -3 | -3/1.5 -3/.5 0/1 0' },
      { inst: 'strings', form: '-A-AB', volume: 1.5,
        A: '<4/1.5 5/.5 4 2 0/1 | 3/.75 2/.25 3/.5 5 4 3 1/1',
        B: '7/1 6/.25 7 8 7 5/.5 7 4/1 | 6/.5 8 6 4 3/.25 2 1 2 <0/1' },
      { inst: 'akkordeon', form: '--A--', A: './.5 4/.25 5 4/.5 2 4/.25 3 2 1 2/1 | ./.5 3/.25 4 5/.5 3 1/.25 2 3 2 1/1' },
      { inst: 'kanun', form: 'AAAAB', volume: 0.7, A: '0/.5 2 4 2 7 4 2 4 | 3 5 7 5 4 6 8 6', B: '0/.5 2 4 2 7 4 2 4 | 4 6 8 6 7 4 2 0' },
    ],
  },
  {
    id: 'saidi', name: 'Saidi-Tanz', ar: 'صعيدي', maqam: 'rast', rhythm: 'saidi', beat: 'hxxxxx',
    lines: [
      { inst: 'bass', octave: -2, form: '-AAAAA', volume: 0.75, A: '0/1.5 0/.5 0/1 -3 | 0/1.5 0/.5 0/1 -3/.5 -1' },
      { inst: 'saz', octave: -1, form: 'AAAAAA', A: '0/.25 0 0/.5 2 0 0/.25 0 2 3 2/.5 1 | 4 3 2/.25 1 2 1 0 0 0/.5 0/1' },
      { inst: 'mijwiz', form: '--AB-B',
        A: '<4/1 4/.5 3 2 3 4/1 | 3/.25 4 3 2 1/.5 2 <0/2',
        B: '7/.5 7 6/.25 5 6 7 5/.5 4 4/1 | 5/.25 4 3 4 3 2 1 2 1/.5 0 0/1' },
      { inst: 'strings', form: '-AAAAA', volume: 0.6, A: '0+4/8' },
      { name: 'Rufe', form: '-A--A-', volume: 0.7, A: './7 ruf/1' },
    ],
  },
];

/** Macht aus einer Vorlage Spuren fürs Studio. Alle enden gemeinsam auf dem Schlag nach dem letzten Abschnitt. */
export function buildTemplate(template) {
  const maqam = MAQAMAT.find((m) => m.id === template.maqam);
  const rhythm = RHYTHMS.find((r) => r.id === template.rhythm);
  const second = 60 / rhythm.bpm; // je Schlag
  const beat = { name: 'Beat', events: beatEvents(rhythm, template.beat), grid: { start: 0, bpm: rhythm.bpm } };
  const lines = template.lines.map((line) => ({
    name: line.name ?? INSTRUMENTS[line.inst].name,
    volume: line.volume ?? 1,
    events: notesOf(line).flatMap((note) => soundsOf(note, line, maqam, second)),
  }));
  return { maqam, rhythm, tracks: [beat, ...lines] };
}

/** Alle Töne einer Spur: [{ at, what, length }] in Schlägen. */
function notesOf({ inst, form, ...motifs }) {
  const notes = Array.from(form).flatMap((letter, i) => (letter === '-' ? [] : parseRun(motifs[letter], i * SECTION)));
  return inst ? [...notes, { at: form.length * SECTION, what: '0', length: 2 }] : notes; // Schlusston
}

function parseRun(text, at) {
  let length = 1;
  return text.split(/[\s|]+/).map((token) => {
    const [what, beats] = token.split('/');
    if (beats) length = Number(beats);
    at += length;
    return { at: at - length, what, length };
  }).filter(({ what }) => what !== '.');
}

function soundsOf({ at, what, length }, { inst, octave = 0 }, maqam, second) {
  const t = round(at * second);
  if (!inst) return Object.hasOwn(HITS, what) ? { t, type: 'hit', id: what, vel: 0.85 } : { t, type: 'clip', id: what, dur: null };
  const slide = SLIDES[what[0]] ?? 0;
  const pitch = (degree) => scaleNote(maqam, degree) + octave * 12;
  return what.slice(slide ? 1 : 0).split('+').map(Number).map((degree) => ({
    t, type: 'note', inst, midi: pitch(degree + slide), dur: round(length * second * 0.92), vel: at % 1 ? 0.7 : 0.82,
    glides: slide ? [[0.04, pitch(degree)]] : [],
  }));
}

function beatEvents({ tracks, steps, perBeat, bpm }, form) {
  const step = 60 / bpm / perBeat;
  const perSection = SECTION * perBeat;
  const patterns = Object.entries(tracks).filter(([id]) => id !== 'bass').map(([id, pattern]) => [id, parseTrack(pattern)]); // der Bass ist eine eigene Spur
  return Array.from({ length: form.length * perSection + 1 }, (_, n) => {
    const part = form[Math.floor(n / perSection)] ?? 'x';
    return patterns.filter(([id]) => part === 'x' || (part === 'h' && HANDS.includes(id))).flatMap(([id, levels]) => {
      const level = levels[n % steps];
      if (!level) return [];
      const { late, vel } = feel(level, n % steps, perBeat);
      return { t: round((n + late) * step), type: 'hit', id, vel };
    });
  }).flat();
}

const round = (n) => Math.round(n * 1e4) / 1e4;
