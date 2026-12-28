// Vorlagen: ganze Partylieder und kurze Anfänge zum Weiterbauen im Studio. Alle Läufe sind für diese App geschrieben, nichts ist nachgespielt.

import { HITS, INSTRUMENTS } from './samples.js';
import { MAQAMAT, RHYTHMS, levelAt, parseTrack, scaleNote } from './theory.js';
import { strokes } from './beat.js';

const SECTION = 8; // Schläge je Buchstabe in form, also zwei Takte
const HANDS = ['dum', 'tek', 'ka']; // Trommeln, die der Beat bei „h“ allein spielt
const TICKING = ['hihat', 'ka']; // was in der leeren Hälfte von „b“ weiterläuft
const FILLS = { y: 3, f: 7 }; // welcher Takt eines Bogens am Ende des Abschnitts steht, siehe Übergänge in theory.js
const SLIDES = { '<': -1, '>': 1 }; // angeschliffen von der Stufe darunter oder darüber
const TRILL = 0.125; // Schläge je Ton eines Trillers

// Was Party-Keyboard und Zurna gemeinsam spielen, je Partylied
const LEADS = {
  schwer: {
    G: '<4/.75 3/.25 ~4/.5 5 4/.25 3 2 3 ~2/1 | 3/.25 2 1 2 1/.5 0 >0/1 ./.5 -1/.5',
    H: '<7/.5 7/.25 8 7 6 5 6 ~7/1 ~5/1 | 6/.25 5 4 5 4 3 2 3 ~4/1 4/.25 3 2 1',
    I: '0/.25 0 1 0 2 2 3 2 4 4 5 4 3 2 1 2 | 3 3 4 3 2 2 3 2 1 2 1 0 >0/1',
    J: '*4/2 5/.25 4 3 4 5 6 5 4 | 3/.5 ~4/.5 3/.25 2 1 2 >1/.5 >0/1.5',
  },
  schnell: {
    R: '4/.5 4/.25 5 4/.5 2 3/.25 2 1 2 0/.5 0 | 1/.25 2 3 4 3/.5 2 1/.25 2 1 0 >0/1',
    S: '7/.5 7/.25 8 7/.5 5 6/.25 5 4 5 4/.5 4 | 5/.25 4 3 2 3/.5 ~2 1/.25 0 -1 1 >0/1',
    C: '<4/.75 5/.25 4/.5 3 4/.25 3 2 1 2/1 | 0/.25 1 2 3 4 5 6 7 ~7/2',
    D: '7/.25 6 5 6 5 4 5 4 3 4 3 2 3 2 1 2 | ~1/1 2/.25 1 0 -1 >0/2',
    G: '<4/1 ~4/.5 3 4/.25 5 4 3 2/.5 3 | ~4/1 3/.25 2 1 2 >0/1 ./.5 -1/.25 0',
    H: '<7/1 ~7/.5 6 7/.25 8 7 6 5/.5 4 | 6/.25 5 4 5 4 3 2 3 *4/2',
    I: '2/.25 2 3 2 1 1 2 1 0 0 1 0 -1 0 1 2 | 4 4 5 4 3 3 4 3 2 3 2 1 >0/1',
    J: '9/.5 8/.25 7 8/.5 7/.25 6 7/.5 6/.25 5 6/.5 5/.25 4 | *4/2 3/.25 2 1 2 >0/1',
  },
  aufbruch: {
    R: '4/.25 4 5 4 3/.5 2 3/.25 2 1 2 1/.5 0 | 2/.25 3 2 1 0/.5 1 2/.25 1 0 -1 >0/1',
    S: '<7/.75 6/.25 5/.5 4 5/.25 6 5 4 ~4/1 | ~1/1 3/.25 2 1 2 ~2/1 >0/1',
    M: '<4/.5 4/.25 5 ~4/1 3/.25 2 3 4 ~3/1 | 2/.25 1 2 3 4 5 6 7 ~7/2',
    N: '7/.25 8 7 6 5 6 5 4 3 4 3 2 1 2 1 0 | *0/2 1/.25 2 1 0 >0/1',
    G: '<4/.75 5/.25 ~4/.5 3 4/.25 5 6 5 ~4/1 | 5/.25 4 3 4 3/.5 2 ~2/1 ./.5 1/.25 2',
    H: '3/.25 3 4 3 5 5 6 5 4 4 5 4 3 2 3 4 | ~3/1 2/.25 3 2 1 *0/2',
    I: '7/.25 7 8 7 6 5 4 5 7 7 8 7 6 5 4 5 | 4 5 4 3 2 3 2 1 >0/2',
    J: '*4/2 5/.25 4 3 2 3 4 3 2 | 1/.25 2 1 0 ~1/1 >0/2',
  },
};

/*
 * form: ein Zeichen je Abschnitt, „-“ = Pause. Beim Beat h = nur Handtrommeln, x = alle, y = am Ende ein kleiner, f = ein großer
 * Übergang, b = Wechselspiel (ein Takt voll, einer fast leer), r = ein Wirbel schwillt an.
 * Läufe: „Stufe/Schläge“ in Stufen des Maqams, ohne Länge gilt die vorige; „.“ = Pause, „0+4“ = Zusammenklang, „|“ = Taktstrich,
 * „~4“ = kurz zur nächsten Stufe und zurück, „*4“ = Triller mit ihr.
 * Statt einer Stufe geht auch ein Schlag aus HITS oder ein Ruf aus CLIPS. octave verschiebt in die Lage des Instruments. volume an der Vorlage
 * selbst ist die Lautstärke des Beats.
 */
export const TEMPLATES = [
  {
    // Aufbau wie ein Lied vom Hochzeitskeyboard: Wirbel, freies Vorspiel, Wechselspiel, Strophe, Keyboard allein, Strophe, Finale
    id: 'schwer', name: 'Hochzeits-Dabke', ar: 'دبكة العرس', maqam: 'bayati', rhythm: 'schwer', volume: 1.3, beat: 'r-rbbxyxfbxyxfxyxfyf',
    lines: [
      { inst: 'bass', octave: -2, form: '-DDCC--ABCABABABABAB', volume: 0.78,
        A: '0/1 ./.5 0/.5 0/1 -3/.5 -1 | -1/1 ./.5 -1/.5 0/1 -3/.5 -1',
        B: '3/1 ./.5 3/.5 3/1 2/.5 1 | 0/1 ./.5 0/.5 0/1 -3/.5 -1',
        C: '0/1 ./.5 0/.5 0/1 ./1 | ./4',
        D: '0/8' },
      { inst: 'org', volume: 0.98, form: '-ABCDEFEFCGHIJEFEFGJ',
        A: '<4/2 5/.25 4 3 4 ~3/1 | 2/.25 3 2 1 >0/3',
        B: '<7/1.5 6/.25 7 8 7 6 5 ~4/1 | 5/.25 4 3 2 3 2 1 2 *0/2',
        C: './4 | 0/.25 1 2 3 4 3 2 1 2 3 2 1 >0/1',
        D: './4 | 4/.25 4 5 4 3 3 4 3 2 1 2 1 >0/1',
        E: './4 | ./2 4/.25 5 4 3 2 3 ~2/.5',
        F: './4 | ./2 3/.25 2 1 2 1 0 >0/.5',
        ...LEADS.schwer },
      { inst: 'mijwiz', form: '----------GHIJ----GJ', volume: 0.45, ...LEADS.schwer },
      { name: 'Gesangslinie', inst: 'violin', form: '-----ABAB-----ABAB--', volume: 1.3,
        A: '0/.5 2 3/.75 2/.25 ~3/1 2/.5 1 | 2/.25 3 2 1 ~1/1 ./2',
        B: '<4/1 4/.5 5 ~4/1 3/.5 2 | 3/.25 2 1 2 >0/1 ./2' },
      { inst: 'orgFlaeche', octave: -1, form: '-CCDDABABDABABABABAB', volume: 0.78,
        A: '0+4+7+9/4 | -1+3+6+10/2 0+4+7+9/2',
        B: '-4+3+7+10/4 | 0+4+7+9/4',
        C: '0+4+7+9/8',
        D: '0+4+7/2 ./2 | ./4' },
      { name: 'Rufe', form: 'A--B-----B---C---A-B', volume: 0.91, A: 'jubel/8', B: './3 ruf/1 ./2 pfiff/2', C: './3 ruf/1 ./4' },
    ],
  },
  {
    id: 'schnell', name: 'Schnelle Dabke', ar: 'دبكة سريعة', maqam: 'rast', rhythm: 'schnell', volume: 0.85, beat: 'hryfxyxfyfxyxfbbxyxfxyxfxfyf',
    lines: [
      { inst: 'bass', octave: -2, form: '--ABABABABABABCCABAAABABABAA', volume: 0.7,
        A: '0/.5 0 0 -3 0 0 0 -3 | -3 -3 -3 1 0 0 -3 -1',
        B: '3/.5 3 3 0 3 3 2 1 | 0 0 0 -3 0 0 -3 -1',
        C: '0/.5 ./.5 0 0 ./2 | ./4' },
      { inst: 'orgMijwiz', volume: 1.35, form: 'RTRSEFEFRSEFEFCDGHIJEFEFRSGJ', ...LEADS.schnell,
        T: '0/.25 1 2 3 4 3 2 1 2 3 4 5 6 5 4 5 | *4/4',
        E: './4 | ./2 4/.25 3 2 3 2 1 >0/.5',
        F: './4 | ./1.5 -1/.25 0 2/.25 1 0 1 ~0/1' },
      { inst: 'mijwiz', form: '--RS----RS----CDGHIJ----RSGJ', volume: 0.4, ...LEADS.schnell },
      { name: 'Gesangslinie', inst: 'violin', form: '----ABAB--ABCB------ABCB----', volume: 1.4,
        A: '0/.5 0 1 2 ~2/1 1/.5 2 | 3/.5 2/.25 3 ~1/1 ./2',
        B: '3/.5 4 5 4 ~3/1 2/.5 3 | 2/.5 1/.25 2 >0/1 ./2',
        C: '<7/1 6/.5 5 ~4/1 5/.5 6 | 5/.5 4/.25 3 ~4/1 ./2' },
      { inst: 'orgFlaeche', octave: -1, form: '-DABABABABABABCCABAAABABABAA', volume: 0.55,
        A: '0+4+7+9/4 | -3+1+4+8/2 0+4+7+9/2',
        B: '-4+3+5+7/4 | 0+4+7+9/4',
        C: '0+4+7/2 ./2 | ./4',
        D: '0+4+7/8' },
      { inst: 'orgSynth', form: '--SS----SS------SSSS----SSSS', volume: 0.3,
        S: './.5 4+7/.25 ./.75 4+7/.25 ./.75 4+7/.25 ./.75 4+7/.25 ./.25 | ./.5 4+7/.25 ./.75 4+7/.25 ./.75 4+7/.25 ./.75 4+7/.25 ./.25' },
      { name: 'Rufe', form: 'A--P---P-A---P-R---A---P-R-A', volume: 0.7, A: './4 zaghrouta', P: './7 pfiff/1', R: './3 ruf/1 ./3 ruf/1' },
    ],
  },
  {
    // Erst singt einer frei, dann rollt die Trommel los
    id: 'aufbruch', name: 'Mawwal, dann Dabke', ar: 'موال ودبكة', maqam: 'hijaz', rhythm: 'dabke', beat: '-----ryfxyxfyfxyxfbbxyxfyf',
    lines: [
      { inst: 'bass', octave: -2, form: 'D-D-DDAAABABAAABABCCABAAAA', volume: 0.7,
        A: '0/.5 0/1 -3/.5 0/1 -3 | -1/.5 -1/1 -3/.5 0/1 -3/.5 -1',
        B: '3/.5 3/1 0/.5 3/1 1 | 0/.5 0/1 -3/.5 0/1 -3/.5 -1',
        C: '0/.5 0/1 -3/.5 0/1 ./1 | ./4',
        D: '0/8' },
      { inst: 'orgZamr', volume: 1.4, form: 'O-P-QTRSEFEFRSEFEFMNGHIJRJ', ...LEADS.aufbruch,
        O: '<4/1.5 3/.25 2 ~3/.5 2 1 2 | 1/.25 2 1 0 >0/3',
        P: './1 2/.25 3 4 5 *4/2 | 5/.25 4 3 2 3 2 1 0 >0/2',
        Q: './1 4/.25 5 6 7 ~8/.5 7 ~7/1 | 6/.25 7 6 5 4 5 4 3 *4/2',
        T: '0/.25 1 2 3 2 3 4 5 4 5 6 7 6 7 8 9 | *7/4',
        E: './4 | ./2 4/.25 3 2 3 2 1 >0/.5',
        F: './4 | ./2 3/.25 4 3 2 1 2 ~0/.5' },
      { inst: 'mijwiz', form: '------RS----RS----MNGHIJRJ', volume: 0.4, ...LEADS.aufbruch },
      { name: 'Gesangslinie', inst: 'violin', form: '-V-W----ABCB--ABCB--------', volume: 1.4,
        V: '<4/3 5/.5 4 | 3/.5 4 3 2 >2/1.5 ./.5',
        W: '<7/2 8/.5 7 6 5 | ~4/1 5/.25 4 3 2 3/.5 2/.25 1 >0/1',
        A: '4/.5 4 3 2 ~3/1 2/.5 1 | 3/.5 2/.25 3 ~1/1 ./2',
        B: '3/.5 4 5 4 ~3/1 4/.5 3 | 2/.5 1/.25 2 >0/1 ./2',
        C: '<7/1 6/.5 5 ~4/1 5/.5 4 | 3/.5 4/.25 3 ~1/1 ./2' },
      { inst: 'orgFlaeche', octave: -1, form: 'DDDDDDAAABABAAABABCCABAAAA', volume: 0.55,
        A: '0+4+7/4 | -1+1+3+6/2 0+4+7/2',
        B: '-4+3+7+10/4 | 0+4+7/4',
        C: '0+4+7/2 ./2 | ./4',
        D: '0+4+7/8' },
      { name: 'Rufe', form: '-----J--P--R-A--P-R-A-P--A', volume: 0.7, J: 'jubel/8', A: './4 zaghrouta', P: './7 pfiff/1', R: './3 ruf/1 ./3 ruf/1' },
    ],
  },
  {
    id: 'dabke', name: 'Dabke-Party', ar: 'حفلة دبكة', maqam: 'bayati', rhythm: 'party', beat: 'hxyxyf',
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
    id: 'hochzeit', name: 'Hochzeit', ar: 'عرس', maqam: 'ajam', rhythm: 'malfuf', beat: 'xxyxxf',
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
    id: 'chobi', name: 'Chobi', ar: 'جوبي', maqam: 'kurd', rhythm: 'chobi', beat: 'hxyxxf',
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
    id: 'saidi', name: 'Saidi-Tanz', ar: 'صعيدي', maqam: 'rast', rhythm: 'saidi', beat: 'hxyxxf',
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
  const beat = { name: 'Beat', volume: template.volume ?? 1, events: beatEvents(rhythm, template.beat), grid: { start: 0, bpm: rhythm.bpm } };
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
  const sign = /^[<>~*]/.test(what) ? what[0] : '';
  const slide = SLIDES[sign] ?? 0;
  const pitch = (degree) => scaleNote(maqam, degree) + octave * 12;
  return what.slice(sign.length).split('+').map(Number).map((degree) => ({
    t, type: 'note', inst, midi: pitch(degree + slide), dur: round(length * second * 0.92), vel: at % 1 ? 0.7 : 0.82,
    glides: slide ? [[0.04, pitch(degree)]] : bends(sign, length, second).map(([dt, up]) => [round(dt), pitch(degree + up), 0.008]),
  }));
}

/** Verzierungen als [Sekunden, Stufen höher]: „~“ ein Praller vor der Mitte des Tons, „*“ ein Triller bis kurz vor Schluss. */
function bends(sign, length, second) {
  if (sign === '~') return [[length * second * 0.3, 1], [length * second * 0.3 + 0.09, 0]];
  if (sign !== '*') return [];
  return Array.from({ length: Math.floor((length - 0.25) / TRILL / 2) * 2 }, (_, i) => [(i + 1) * TRILL * second, 1 - (i % 2)]);
}

function beatEvents({ tracks, fills, steps, perBeat, bpm }, form) {
  const step = 60 / bpm / perBeat;
  const perSection = SECTION * perBeat;
  const patterns = Object.fromEntries(Object.entries(tracks).filter(([id]) => id !== 'bass').map(([id, pattern]) => [id, parseTrack(pattern)])); // der Bass ist eine eigene Spur
  const plays = (part, id, inner) => part === 'x' || part in FILLS || (part === 'h' && HANDS.includes(id)) || (part === 'b' && (inner < perSection / 2 || TICKING.includes(id)));
  return Array.from({ length: form.length * perSection + 1 }, (_, n) => {
    const part = form[Math.floor(n / perSection)] ?? 'x';
    const inner = n % perSection;
    if (part === 'r') return swell(inner / perSection, n * step, step);
    const bar = inner >= perSection - steps ? FILLS[part] ?? 0 : 0;
    return Object.keys(patterns).filter((id) => plays(part, id, inner)).flatMap((id) => strokes(levelAt(patterns, fills, id, bar, n % steps), n % steps)
      .map(({ late, vel }) => ({ t: round((n + late) * step), type: 'hit', id, vel })));
  }).flat();
}

/** Trommelwirbel, der über den Abschnitt lauter wird; share = Anteil, der schon vorbei ist. */
const swell = (share, t, step) => [0, 0.5].map((half) => ({ t: round(t + half * step), type: 'hit', id: half ? 'ka' : 'tek', vel: round(0.3 + 0.6 * share) }));

const round = (n) => Math.round(n * 1e4) / 1e4;
