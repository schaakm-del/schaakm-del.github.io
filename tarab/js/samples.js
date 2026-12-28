// Klangverzeichnis: Einzeltöne, Schläge und Aufnahmen samt Quellen. Dateien liegen in ../klang/.
// midi = gemessene Tonhöhe der Aufnahme, loop = nahtlose Schleife in Sekunden ab Einsatz,
// from = so viele Sekunden nach dem Einsatz beginnt der Ton erst, davor ist die Aufnahme überblasen und damit schief.

/** Familien, nach denen die Auswahl sortiert ist */
export const FAMILIES = { keys: 'Tasten und Bass', wind: 'Bläser', pluck: 'Gezupft und geschlagen', bow: 'Gestrichen' };

export const INSTRUMENTS = {
  // gerechnet: Rohrblatt-Lead vom Bühnen-Keyboard, auch im Original elektronisch; zwei Rohre über einer Streicherlage, die den Ton rund macht
  org: { name: "Party-Keyboard", ar: "أورغ", family: 'keys', kind: 'sustain', gain: 1.25, reverb: 0.2, echo: 0.2, release: 0.09, zones: [
    { file: 'orgel-g3.mp3', midi: 54.99, loop: [0.27, 1.47] },
    { file: 'orgel-b3.mp3', midi: 58.98, loop: [0.27, 1.47] },
    { file: 'orgel-ds4.mp3', midi: 62.98, loop: [0.27, 1.47] },
    { file: 'orgel-g4.mp3', midi: 66.99, loop: [0.27, 1.47] },
    { file: 'orgel-b4.mp3', midi: 71.01, loop: [0.27, 1.47] },
    { file: 'orgel-ds5.mp3', midi: 75.01, loop: [0.27, 1.47] },
    { file: 'orgel-g5.mp3', midi: 79.00, loop: [0.27, 1.47] },
    { file: 'orgel-b5.mp3', midi: 83.00, loop: [0.27, 1.47] },
  ] },
  // gerechnet: vier Bühnen-Keyboards zur Auswahl; alle Bewegung (Schwebung, Zittern, Rauschen) wiederholt sich genau mit der Schleife
  // zwei verstimmte Rohre mit schlagendem Blatt, rau und schwebend
  orgMijwiz: { name: "Keyboard Mijwiz", ar: "أورغ مجوز", family: 'keys', kind: 'sustain', gain: 1.18, reverb: 0.24, echo: 0.18, release: 0.09, zones: [
    { file: 'keyboard-mijwiz-g3.mp3', midi: 54.97, loop: [0.27, 1.47] },
    { file: 'keyboard-mijwiz-b3.mp3', midi: 58.97, loop: [0.27, 1.47] },
    { file: 'keyboard-mijwiz-ds4.mp3', midi: 63.00, loop: [0.27, 1.47] },
    { file: 'keyboard-mijwiz-g4.mp3', midi: 66.99, loop: [0.27, 1.47] },
    { file: 'keyboard-mijwiz-b4.mp3', midi: 70.97, loop: [0.27, 1.47] },
    { file: 'keyboard-mijwiz-ds5.mp3', midi: 74.99, loop: [0.27, 1.47] },
    { file: 'keyboard-mijwiz-g5.mp3', midi: 78.98, loop: [0.27, 1.47] },
    { file: 'keyboard-mijwiz-b5.mp3', midi: 82.98, loop: [0.27, 1.47] },
  ] },
  // ein scharfes Doppelrohrblatt, Obertöne blühen auf wie bei einer Trompete
  orgZamr: { name: "Keyboard Zamr", ar: "أورغ زمر", family: 'keys', kind: 'sustain', gain: 1.26, reverb: 0.26, echo: 0.18, release: 0.09, zones: [
    { file: 'keyboard-zamr-g3.mp3', midi: 54.99, loop: [0.27, 1.47] },
    { file: 'keyboard-zamr-b3.mp3', midi: 58.98, loop: [0.27, 1.47] },
    { file: 'keyboard-zamr-ds4.mp3', midi: 62.99, loop: [0.27, 1.47] },
    { file: 'keyboard-zamr-g4.mp3', midi: 66.99, loop: [0.27, 1.47] },
    { file: 'keyboard-zamr-b4.mp3', midi: 71.01, loop: [0.27, 1.47] },
    { file: 'keyboard-zamr-ds5.mp3', midi: 75.01, loop: [0.27, 1.47] },
    { file: 'keyboard-zamr-g5.mp3', midi: 79.01, loop: [0.27, 1.47] },
    { file: 'keyboard-zamr-b5.mp3', midi: 82.99, loop: [0.27, 1.47] },
  ] },
  // Rohrblatt vorn, dahinter Synthie-Streicher und Orgel
  orgStreicher: { name: "Keyboard Streicher", ar: "أورغ كمنجات", family: 'keys', kind: 'sustain', gain: 1.43, reverb: 0.3, echo: 0.18, release: 0.16, zones: [
    { file: 'keyboard-streicher-g3.mp3', midi: 54.99, loop: [0.34, 1.74] },
    { file: 'keyboard-streicher-b3.mp3', midi: 58.99, loop: [0.34, 1.74] },
    { file: 'keyboard-streicher-ds4.mp3', midi: 63.00, loop: [0.34, 1.74] },
    { file: 'keyboard-streicher-g4.mp3', midi: 67.00, loop: [0.34, 1.74] },
    { file: 'keyboard-streicher-b4.mp3', midi: 70.99, loop: [0.34, 1.74] },
    { file: 'keyboard-streicher-ds5.mp3', midi: 74.99, loop: [0.34, 1.74] },
    { file: 'keyboard-streicher-g5.mp3', midi: 79.00, loop: [0.34, 1.74] },
    { file: 'keyboard-streicher-b5.mp3', midi: 82.98, loop: [0.34, 1.74] },
  ] },
  // drei verstimmte Säge- und Pulsstimmen, Tiefpass schnappt beim Anschlag zu
  orgSynth: { name: "Keyboard Synth", ar: "أورغ سينث", family: 'keys', kind: 'sustain', gain: 1.28, reverb: 0.24, echo: 0.18, release: 0.08, zones: [
    { file: 'keyboard-synth-g3.mp3', midi: 54.99, loop: [0.27, 1.47] },
    { file: 'keyboard-synth-b3.mp3', midi: 58.99, loop: [0.27, 1.47] },
    { file: 'keyboard-synth-ds4.mp3', midi: 62.99, loop: [0.27, 1.47] },
    { file: 'keyboard-synth-g4.mp3', midi: 66.99, loop: [0.27, 1.47] },
    { file: 'keyboard-synth-b4.mp3', midi: 71.01, loop: [0.27, 1.47] },
    { file: 'keyboard-synth-ds5.mp3', midi: 75.00, loop: [0.27, 1.47] },
    { file: 'keyboard-synth-g5.mp3', midi: 79.01, loop: [0.27, 1.47] },
    { file: 'keyboard-synth-b5.mp3', midi: 82.99, loop: [0.27, 1.47] },
  ] },
  // gerechnet: weiche Streicher-Orgel für liegende Akkorde, füllt die Mitte zwischen Bass und Melodie
  orgFlaeche: { name: "Keyboard Fläche", ar: "أورغ خلفية", family: 'keys', kind: 'sustain', gain: 1.0, reverb: 0.3, release: 0.25, zones: [
    { file: 'flaeche-g2.mp3', midi: 43.06, loop: [0.27, 1.47] },
    { file: 'flaeche-ds3.mp3', midi: 51.03, loop: [0.27, 1.47] },
    { file: 'flaeche-b3.mp3', midi: 58.98, loop: [0.27, 1.47] },
    { file: 'flaeche-g4.mp3', midi: 66.99, loop: [0.27, 1.47] },
    { file: 'flaeche-ds5.mp3', midi: 75.01, loop: [0.27, 1.47] },
  ] },
  // aus einer Zurna-Aufnahme in Teiltöne zerlegt und neu gestimmt, zwei Takes leicht verstimmt wie im Rohrpaar
  mijwiz: { name: "Zurna", ar: "زرنا", family: 'wind', kind: 'sustain', gain: 1.25, reverb: 0.24, echo: 0.18, release: 0.09, zones: [
    { file: 'zurna-gs3.mp3', midi: 56.06, loop: [0.26780045, 1.38780045] },
    { file: 'zurna-b3.mp3', midi: 59.05, loop: [0.26804989, 1.38804989] },
    { file: 'zurna-ds4.mp3', midi: 62.99, loop: [0.26705215, 1.38705215] },
    { file: 'zurna-g4.mp3', midi: 67.01, loop: [0.26698413, 1.38698413] },
    { file: 'zurna-b4.mp3', midi: 71.01, loop: [0.26816327, 1.38816327] },
    { file: 'zurna-ds5.mp3', midi: 75.51, loop: [0.30000000, 1.42000000] },
    { file: 'zurna-g5.mp3', midi: 79.02, loop: [0.30000000, 1.42000000] },
  ] },
  // aus einer Akkordeon-Aufnahme in Teiltöne zerlegt und neu gestimmt, zwei Zungen leicht verstimmt (Musette)
  akkordeon: { name: "Akkordeon", ar: "أكورديون", family: 'keys', kind: 'sustain', gain: 1.1, reverb: 0.24, release: 0.12, zones: [
    { file: 'akkordeon-gs3.mp3', midi: 56.02, loop: [0.19777778, 1.39777778] },
    { file: 'akkordeon-d4.mp3', midi: 62.01, loop: [0.19780045, 1.39780045] },
    { file: 'akkordeon-gs4.mp3', midi: 68.01, loop: [0.20147392, 1.40147392] },
    { file: 'akkordeon-d5.mp3', midi: 74.02, loop: [0.20020408, 1.40020408] },
    { file: 'akkordeon-gs5.mp3', midi: 80.03, loop: [0.20287982, 1.40287982] },
  ] },
  oud: { name: "Oud", ar: "عود", family: 'pluck', kind: 'pluck', gain: 0.903, reverb: 0.24, release: 0.5, zones: [
    { file: 'oud-d1.mp3', midi: 38.01 },
    { file: 'oud-fs1.mp3', midi: 41.92 },
    { file: 'oud-a1.mp3', midi: 45.21 },
    { file: 'oud-d2.mp3', midi: 50.21 },
    { file: 'oud-fs2.mp3', midi: 54.27 },
    { file: 'oud-a2.mp3', midi: 57.17 },
    { file: 'oud-d3.mp3', midi: 62.33 },
    { file: 'oud-fs3.mp3', midi: 66.33 },
    { file: 'oud-a3.mp3', midi: 69.59 },
    { file: 'oud-cs4.mp3', midi: 73.65 },
  ] },
  saz: { name: "Saz", ar: "ساز", family: 'pluck', kind: 'pluck', gain: 0.555, reverb: 0.22, release: 0.5, zones: [
    { file: 'saz-g2.mp3', midi: 43.03 },
    { file: 'saz-b2.mp3', midi: 46.66 },
    { file: 'saz-d3.mp3', midi: 50.04 },
    { file: 'saz-e3.mp3', midi: 52.05 },
    { file: 'saz-gs3.mp3', midi: 56.47 },
    { file: 'saz-c4.mp3', midi: 60.09 },
    { file: 'saz-e4.mp3', midi: 64.26 },
  ] },
  kanun: { name: "Kanun", ar: "قانون", family: 'pluck', kind: 'pluck', gain: 0.612, reverb: 0.28, release: 1.1, zones: [
    { file: 'kanun-e3.mp3', midi: 51.97 },
    { file: 'kanun-b3.mp3', midi: 59.11 },
    { file: 'kanun-e4.mp3', midi: 64.02 },
    { file: 'kanun-a4.mp3', midi: 68.95 },
    { file: 'kanun-d5.mp3', midi: 73.98 },
  ] },
  ney: { name: "Ney", ar: "ناي", family: 'wind', kind: 'sustain', gain: 0.355, reverb: 0.4, release: 0.14, zones: [
    { file: 'ney-d4.mp3', midi: 61.99, loop: [0.50219955, 0.89403628] },
    { file: 'ney-c5.mp3', midi: 72.29, loop: [0.67285714, 1.66551020] },
    { file: 'ney-ds5.mp3', midi: 74.74, from: 0.06, loop: [0.69961451, 2.08410431] },
    { file: 'ney-as5.mp3', midi: 82.07, loop: [1.16306122, 2.07734694] },
    { file: 'ney-ds6.mp3', midi: 87.21, loop: [0.77623583, 1.27256236] },
  ] },
  violin: { name: "Geige", ar: "كمان", family: 'bow', kind: 'sustain', gain: 0.387, reverb: 0.34, release: 0.18, zones: [
    { file: 'violin-g3.mp3', midi: 54.99, loop: [1.20086168, 2.97718821] },
    { file: 'violin-a3.mp3', midi: 56.89, loop: [1.47396825, 3.19804989] },
    { file: 'violin-e4.mp3', midi: 63.91, loop: [0.91848073, 2.61643991] },
    { file: 'violin-a4.mp3', midi: 68.99, loop: [1.16045351, 2.88453515] },
    { file: 'violin-e5.mp3', midi: 76.06, loop: [1.25321995, 2.95117914] },
    { file: 'violin-a5.mp3', midi: 81.09, loop: [1.02972789, 3.06727891] },
    { file: 'violin-c6.mp3', midi: 83.84, loop: [1.03839002, 2.76247166] },
  ] },
  strings: { name: "Streicher", ar: "كمنجات", family: 'bow', kind: 'sustain', gain: 0.346, reverb: 0.34, release: 0.4, zones: [
    { file: 'strings-g3.mp3', midi: 54.91, loop: [2.26068027, 4.48108844] },
    { file: 'strings-d4.mp3', midi: 62.08, loop: [2.26396825, 3.85743764] },
    { file: 'strings-a4.mp3', midi: 69.11, loop: [2.09192744, 3.94662132] },
    { file: 'strings-e5.mp3', midi: 75.94, loop: [2.78741497, 4.92945578] },
    { file: 'strings-b5.mp3', midi: 82.94, loop: [2.76251701, 4.51272109] },
  ] },
  // aus Bogenstrichen einer einsaitigen Rosshaar-Geige (Ribab) in Teiltöne und Bogenrauschen zerlegt, neu gestimmt und verlängert;
  // Korpusklang und Zittern bleiben die der Aufnahme
  rababa: { name: "Rababa", ar: "ربابة", family: 'bow', kind: 'sustain', gain: 1.29, reverb: 0.22, release: 0.12, zones: [
    { file: 'rababa-f3.mp3', midi: 53.00, loop: [0.41904762, 1.69614512] },
    { file: 'rababa-as3.mp3', midi: 58.00, loop: [0.41904762, 1.62031746] },
    { file: 'rababa-d4.mp3', midi: 62.00, loop: [0.41904762, 1.67219955] },
    { file: 'rababa-fs4.mp3', midi: 66.00, loop: [0.41904762, 1.70013605] },
    { file: 'rababa-as4.mp3', midi: 70.00, loop: [0.41904762, 1.64825397] },
    { file: 'rababa-d5.mp3', midi: 74.00, loop: [0.41904762, 1.67219955] },
    { file: 'rababa-g5.mp3', midi: 79.00, loop: [0.41904762, 1.64226757] },
  ] },
  // eng verwandte Langhalslaute: Bouzouki mit Plektrum, Chöre doppelt besaitet
  buzuq: { name: "Buzuq", ar: "بزق", family: 'pluck', kind: 'pluck', gain: 0.79, reverb: 0.2, release: 0.5, zones: [
    { file: 'buzuq-g2.mp3', midi: 43.02 },
    { file: 'buzuq-d3.mp3', midi: 49.97 },
    { file: 'buzuq-g3.mp3', midi: 55.01 },
    { file: 'buzuq-d4.mp3', midi: 62.03 },
    { file: 'buzuq-a4.mp3', midi: 69.01 },
    { file: 'buzuq-e5.mp3', midi: 76.01 },
  ] },
  // Hammerschläge je Saite gefiltert (Nachbarsaiten klingen in der Aufnahme mit)
  santur: { name: "Santur", ar: "سنطور", family: 'pluck', kind: 'pluck', gain: 0.75, reverb: 0.26, release: 0.9, zones: [
    { file: 'santur-f3.mp3', midi: 52.99 },
    { file: 'santur-as3.mp3', midi: 58.00 },
    { file: 'santur-d4.mp3', midi: 62.00 },
    { file: 'santur-gs4.mp3', midi: 68.00 },
    { file: 'santur-d5.mp3', midi: 74.00 },
    { file: 'santur-g5.mp3', midi: 79.00 },
    { file: 'santur-c6.mp3', midi: 84.00 },
  ] },
  clarinet: { name: "Klarinette", ar: "كلارينيت", family: 'wind', kind: 'sustain', gain: 1.08, reverb: 0.3, release: 0.1, zones: [
    { file: 'clarinet-f3.mp3', midi: 53.00, loop: [0.65000000, 1.65793651] },
    { file: 'clarinet-as3.mp3', midi: 58.00, loop: [0.56000000, 1.56394558] },
    { file: 'clarinet-d4.mp3', midi: 62.00, loop: [0.45000000, 1.45111111] },
    { file: 'clarinet-f4.mp3', midi: 65.00, loop: [0.66000000, 1.73671202] },
    { file: 'clarinet-as4.mp3', midi: 70.00, loop: [0.66000000, 1.95784580] },
    { file: 'clarinet-d5.mp3', midi: 74.00, loop: [0.49000000, 1.49122449] },
    { file: 'clarinet-as5.mp3', midi: 82.00, loop: [0.66000000, 1.66310658] },
  ] },
  cello: { name: "Cello", ar: "تشيلو", family: 'bow', kind: 'sustain', gain: 1.03, reverb: 0.3, release: 0.2, zones: [
    { file: 'cello-fs2.mp3', midi: 42.00, loop: [0.68000000, 1.90163265] },
    { file: 'cello-c3.mp3', midi: 48.00, loop: [0.78000000, 1.94197279] },
    { file: 'cello-fs3.mp3', midi: 54.00, loop: [0.67000000, 1.83759637] },
    { file: 'cello-c4.mp3', midi: 60.00, loop: [0.84000000, 2.30773243] },
    { file: 'cello-fs4.mp3', midi: 66.00, loop: [0.74000000, 1.98875283] },
    { file: 'cello-c5.mp3', midi: 72.00, loop: [0.60000000, 1.86716553] },
  ] },
  // gerechnet: elektronischer Bass mit Unteroktave; die Obertöne tragen ihn auf Handylautsprechern
  bass: { name: "Bass", ar: "باص", family: 'keys', kind: 'sustain', gain: 0.62, reverb: 0.04, release: 0.1, zones: [
    { file: 'synthbass-e1.mp3', midi: 27.49, loop: [0.45, 1.25] },
    { file: 'synthbass-a1.mp3', midi: 33.00, loop: [0.45, 1.25] },
    { file: 'synthbass-d2.mp3', midi: 37.78, loop: [0.45, 1.25] },
    { file: 'synthbass-g2.mp3', midi: 42.91, loop: [0.45, 1.25] },
    { file: 'synthbass-c3.mp3', midi: 47.89, loop: [0.45, 1.25] },
    { file: 'synthbass-f3.mp3', midi: 53.04, loop: [0.45, 1.25] },
  ] },
};

export const HITS = {
  dum: { name: "Dum", ar: "دُم", gain: 1.415, reverb: 0.12, files: ['dum-1.mp3', 'dum-2.mp3', 'dum-3.mp3'] },
  tek: { name: "Tek", ar: "تَك", gain: 1.287, reverb: 0.16, files: ['tek-1.mp3', 'tek-2.mp3', 'tek-3.mp3'] },
  ka: { name: "Ka", ar: "كا", gain: 0.742, reverb: 0.16, files: ['ka-1.mp3', 'ka-2.mp3', 'ka-3.mp3'] },
  snap: { name: "Snap", ar: "نقرة", gain: 1.394, reverb: 0.16, files: ['snap-1.mp3', 'snap-2.mp3'] },
  riqDum: { name: "Riq Dum", ar: "رق دُم", gain: 1.002, reverb: 0.16, files: ['riq-dum-1.mp3', 'riq-dum-2.mp3'] },
  riqTek: { name: "Riq Tek", ar: "رق تَك", gain: 0.762, reverb: 0.18, files: ['riq-tek-1.mp3', 'riq-tek-2.mp3'] },
  riqJingle: { name: "Riq Schellen", ar: "صنوج الرق", gain: 0.295, reverb: 0.2, files: ['riq-jingle-1.mp3', 'riq-jingle-2.mp3', 'riq-jingle-3.mp3'] },
  sagatOpen: { name: "Sagat offen", ar: "صاجات مفتوحة", gain: 0.339, reverb: 0.24, files: ['sagat-open-1.mp3', 'sagat-open-2.mp3'] },
  sagatClosed: { name: "Sagat zu", ar: "صاجات مغلقة", gain: 0.426, reverb: 0.18, files: ['sagat-closed-1.mp3', 'sagat-closed-2.mp3', 'sagat-closed-3.mp3'] },
  tabl: { name: "Tabl", ar: "طبل", gain: 0.877, reverb: 0.14, files: ['tabl-1.mp3', 'tabl-2.mp3'] },
  clap: { name: "Klatschen", ar: "تصفيق", gain: 1.035, reverb: 0.22, files: ['clap-1.mp3', 'clap-2.mp3', 'clap-3.mp3', 'clap-4.mp3'] },
  // gerechnet: Drumcomputer. soft = eigene Klänge für leise Schläge
  kick: { name: "Kick", ar: "كيك", gain: 0.6, reverb: 0.02, files: ['kick-1.mp3', 'kick-2.mp3'] },
  snare: { name: "Snare", ar: "سنير", gain: 0.5, reverb: 0.12, files: ['snare-1.mp3', 'snare-2.mp3'], soft: ['snare-leise-1.mp3', 'snare-leise-2.mp3'] },
  hihat: { name: "Hi-Hat", ar: "هاي هات", gain: 0.62, reverb: 0.06, files: ['hihat-1.mp3', 'hihat-2.mp3'], soft: ['shaker-1.mp3', 'shaker-2.mp3'] },
  tablTek: { name: "Tabl Tek", ar: "طبل تَك", gain: 1.58, reverb: 0.14, files: ['tabl-tek-1.mp3', 'tabl-tek-2.mp3', 'tabl-tek-3.mp3'] },
  dafDum: { name: "Daf Dum", ar: "دف دُم", gain: 1.25, reverb: 0.14, files: ['daf-dum-1.mp3', 'daf-dum-2.mp3'] },
  dafTek: { name: "Daf Tek", ar: "دف تَك", gain: 1.1, reverb: 0.16, files: ['daf-tek-1.mp3', 'daf-tek-2.mp3'] },
};

export const CLIPS = {
  zaghrouta: { name: "Zaghrouta", ar: "زغروتة", kind: 'voice', file: 'zaghrouta.mp3', gain: 0.631, reverb: 0.24 },
  gesang: { name: "Gesang", ar: "غناء", kind: 'voice', file: 'gesang.mp3', gain: 0.562, reverb: 0.12 },
  gesangRhythmus: { name: "Rhythmischer Gesang", ar: "غناء إيقاعي", kind: 'voice', file: 'gesang-rhythmus.mp3', gain: 0.531, reverb: 0.12 },
  kanunTaksim: { name: "Kanun-Taksim", ar: "تقسيم قانون", kind: 'melody', file: 'kanun-taksim.mp3', gain: 0.792, reverb: 0.18 },
  neyTaksim: { name: "Ney-Taksim", ar: "تقسيم ناي", kind: 'melody', file: 'ney-taksim.mp3', gain: 0.398, reverb: 0.32 },
  neyRuf: { name: "Ney-Ruf", ar: "نداء الناي", kind: 'melody', file: 'ney-ruf.mp3', gain: 0.398, reverb: 0.32 },
  ruf: { name: "Hey!", ar: "هيه", kind: 'voice', file: 'ruf-hey.mp3', gain: 1.36, reverb: 0.2 },
  pfiff: { name: "Pfiff", ar: "صفير", kind: 'voice', file: 'pfiff.mp3', gain: 0.4, reverb: 0.24 },
  jubel: { name: "Jubel", ar: "هتاف", kind: 'voice', file: 'jubel.mp3', gain: 0.67, reverb: 0.12 },
  wirbel: { name: "Wirbel", ar: "رولة دربكة", kind: 'melody', file: 'wirbel.mp3', gain: 1.1, reverb: 0.14 },
};

export const CREDITS = [
  { title: "Arabic Oud (Oud)", author: "tarane468", url: "https://freesound.org/people/tarane468/sounds/550873/", license: "CC0" },
  { title: "Ruhi-Ayangil-Kanun-1 (Kanun)", author: "xserra", url: "https://freesound.org/people/xserra/sounds/115223/", license: "CC BY 4.0" },
  { title: "Baglama (Saz)", author: "fcerim", url: "https://freesound.org/people/fcerim/sounds/717187/", license: "CC0" },
  { title: "Ney.wav (Ney)", author: "xserra", url: "https://freesound.org/people/xserra/sounds/115222/", license: "CC BY 4.0" },
  { title: "ney.wav (Ney)", author: "xserra", url: "https://freesound.org/people/xserra/sounds/115398/", license: "CC BY 4.0" },
  { title: "ney-01.wav (Ney)", author: "avnonsen", url: "https://freesound.org/people/avnonsen/sounds/440816/", license: "CC0" },
  { title: "VSCO 2 Community Edition (Geige, Streicher, Klarinette)", author: "Versilian Studios", url: "https://github.com/sgossner/VSCO-2-CE", license: "CC0" },
  { title: "Versilian Community Sample Library (Riq, Sagat, Tabl, Daf, Klatschen)", author: "Versilian Studios", url: "https://github.com/sgossner/VCSL", license: "CC0" },
  { title: "Doumbek (Dum, Tek, Ka, Snap)", author: "pjcohen", url: "https://freesound.org/people/pjcohen/sounds/413777/", license: "CC BY 4.0" },
  { title: "_Ululating.wav (Zaghrouta)", author: "Benboncan", url: "https://freesound.org/people/Benboncan/sounds/62876/", license: "CC BY 4.0" },
  { title: "Eastern Vocal Loop Wet (Gesang)", author: "nnaudio", url: "https://freesound.org/people/nnaudio/sounds/576072/", license: "CC BY 4.0" },
  { title: "Eastern Vocal Loop Wet (Rhythmischer Gesang)", author: "nnaudio", url: "https://freesound.org/people/nnaudio/sounds/576071/", license: "CC BY 4.0" },
  { title: "zurna_0001_[turkish]_4_shots_mono.flac (Zurna)", author: "cdrk", url: "https://freesound.org/people/cdrk/sounds/18661/", license: "CC BY 4.0" },
  { title: "ASMA DAVUL (Tabl Tek)", author: "hadescolossus", url: "https://freesound.org/people/hadescolossus/sounds/696749/", license: "CC0" },
  { title: "rebab.wav (Rababa, in Teiltöne zerlegt und neu gestimmt)", author: "brightonmatt2", url: "https://freesound.org/people/brightonmatt2/sounds/338238/", license: "CC0" },
  { title: "Bouzouki (Buzuq)", author: "JustMog", url: "https://freesound.org/people/JustMog/packs/31055/", license: "CC0" },
  { title: "India Santoor (Santur, je Saite gefiltert und gestimmt)", author: "batchku", url: "https://freesound.org/people/batchku/packs/581/", license: "CC0" },
  { title: "bigcat cello (Cello)", author: "Karoryfer Samples, gespielt von Kamila Borowiak", url: "https://github.com/sfzinstruments/karoryfer-bigcat.cello", license: "CC0" },
  { title: "Versilian Community Sample Library (Wirbel)", author: "Versilian Studios", url: "https://github.com/sgossner/VCSL", license: "CC0" },
  { title: "Hey, Männergruppe auf einer Hochzeit (Hey!)", author: "khenshom", url: "https://freesound.org/people/khenshom/sounds/527740/", license: "CC0" },
  { title: "whistle lips press loud calling (Pfiff)", author: "jerry.berumen", url: "https://freesound.org/people/jerry.berumen/sounds/769485/", license: "CC BY 4.0" },
  { title: "crowd partying cheering applause all around.flac (Jubel)", author: "kyles", url: "https://freesound.org/people/kyles/sounds/637468/", license: "CC0" },
  { title: "Accordion Notes.wav (Akkordeon)", author: "juskiddink", url: "https://freesound.org/people/juskiddink/sounds/120715/", license: "CC BY 4.0" },
];
