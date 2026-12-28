// Welches Instrument der App passt zu einer Aufnahme? Verglichen wird, wie stark die Obertöne der führenden Stimme sind und wie
// schnell ihre Töne verklingen. Was jemand singt, spielt ein Keyboard mit wie in den Liedern selbst: Ein Bläser klänge wie eine
// zweite Stimme daneben.

import { INSTRUMENTS } from './samples.js';

const HIGH = 6; // so viele Obertöne zählen, samt Grundton
const FALL = 10; // Dezibel je Sekunde und Stufe beim Verklingen
const LONG = 14; // Fenster: kürzere Töne verraten nicht, wie sie verklingen
const ENOUGH = 0.1; // Sekunden: kürzere Töne zählen nicht
const SLIDE = 0.35; // Halbtöne: So weit bewegt sich eine Stimme in einem Ton,
const SUNG = 0.2; // und wenn sie das in diesem Anteil der Zeit tut, singt jemand
const SLIDING = 'mijwiz'; // das einzige Instrument, das beim Gleiten nicht mit Gesang zu verwechseln ist: die Zurna

/**
 * Gemessen an den Klängen der App in je drei Lagen, in Stufen von 0 bis 9: sechs Obertöne, jede Stufe halb so stark wie die davor,
 * dann das Verklingen. Bass und Fläche fehlen, sie taugen nicht für Melodien.
 */
export const TRAITS = {
  org: ['0021321', '0011221', '0122331'],
  orgMijwiz: ['0102230', '0123022', '0113111'],
  orgZamr: ['0110121', '0112321', '0112321'],
  orgStreicher: ['0101220', '0011121', '0111210'],
  orgSynth: ['0123230', '0222220', '0222330'],
  mijwiz: ['4210010', '5210010', '3101120'],
  akkordeon: ['0112110', '0112010', '0224330'],
  oud: ['0020224', '0021333', '0222023'],
  saz: ['1020323', '1020222', '0234633'],
  kanun: ['1002322', '1012322', '2102222'],
  ney: ['0347651', '0346651', '0365960'],
  violin: ['0112331', '0111020', '1022131'],
  strings: ['1023330', '0113230', '0123230'],
  rababa: ['1100240', '2100130', '0002440'],
  buzuq: ['0032532', '0032542', '0032542'],
  santur: ['0121211', '1101121', '1001002'],
  clarinet: ['0544450', '0644450', '0717340'],
  cello: ['1101050', '1011110', '1000210'],
};

const KEYBOARDS = Object.keys(TRAITS).filter((inst) => INSTRUMENTS[inst].family === 'keys');

/**
 * notes = [{ midi, dur, colour, levels, bend }]: Obertöne, Lautstärke je Fenster von frame Sekunden (beides als Wurzel der Amplitude, so
 * misst es netz.wasm) und Tonverlauf.
 * Ergebnis: Name des Instruments aus INSTRUMENTS.
 */
export function suited(notes, frame) {
  const heard = traits(notes, frame);
  const distance = (inst) => Math.min(...TRAITS[inst].map((digits) => heard.reduce((sum, step, i) => sum + (step - Number(digits[i])) ** 2, 0)));
  const closest = (names) => names.reduce((best, inst) => (distance(inst) < distance(best) ? inst : best));
  const nearest = closest(Object.keys(TRAITS));
  return !glides(notes) || nearest === SLIDING ? nearest : closest(KEYBOARDS);
}

/** Gleitet die Stimme so viel wie beim Singen? notes = [{ dur, bend }]. Von den Instrumenten tut das nur die Zurna. */
export function glides(notes) {
  const time = notes.reduce((sum, { dur }) => sum + dur, 0);
  const moving = notes.reduce((sum, { dur, bend }) => (reach(bend) > SLIDE ? sum + dur : sum), 0);
  return moving >= SUNG * time;
}

const reach = (bend) => Math.max(...bend.map(([, off]) => off)) - Math.min(...bend.map(([, off]) => off));

/** Merkmale einer Stimme in den Stufen von TRAITS, nicht gerundet. */
export function traits(notes, frame) {
  const long = notes.filter(({ dur }) => dur >= ENOUGH);
  const known = long.length ? long : notes;
  const colour = Array.from({ length: HIGH }, (_, h) => middle(known.map(({ dur, colour: parts }) => {
    const share = parts[h] / Math.max(...parts, 1e-9);
    return [Math.min(9, -2 * Math.log2(Math.max(share, 1e-3))), dur];
  })));
  const falls = known.filter(({ levels }) => levels.length >= LONG).map(({ levels, dur }) => [fall(levels, frame), dur]);
  return [...colour, falls.length ? Math.min(9, Math.max(0, middle(falls) / FALL)) : 0];
}

/** Mittlerer Wert von [[Wert, Gewicht], …]: Die Hälfte des Gewichts liegt darunter. */
function middle(pairs) {
  const sorted = pairs.slice().sort(([a], [b]) => a - b);
  let left = sorted.reduce((sum, [, weight]) => sum + weight, 0) / 2;
  return (sorted.find(([, weight]) => (left -= weight) <= 0) ?? sorted[sorted.length - 1])[0];
}

/** Um wie viele Dezibel je Sekunde ein Ton nach seinem Anschlag leiser wird; das Ende zählt nicht, dort bricht er ab. */
function fall(levels, frame) {
  const top = levels.slice(0, 8).reduce((best, level, i, all) => (level > all[best] ? i : best), 0);
  const line = levels.slice(top, -3).map((level) => 40 * Math.log10(Math.max(level, 1e-3)));
  const center = (line.length - 1) / 2;
  const [up, across] = line.reduce(([a, b], y, x) => [a + (x - center) * y, b + (x - center) ** 2], [0, 0]);
  return -up / across / frame;
}
