// Klangverzeichnis: Einzeltöne, Schläge und Aufnahmen samt Quellen. Dateien liegen in ../klang/.
// midi = gemessene Tonhöhe der Aufnahme, loop = nahtlose Schleife in Sekunden ab Einsatz.

export const INSTRUMENTS = {
  oud: { name: "Oud", ar: "عود", kind: 'pluck', gain: 0.903, reverb: 0.24, release: 0.5, zones: [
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
  kanun: { name: "Kanun", ar: "قانون", kind: 'pluck', gain: 0.612, reverb: 0.28, release: 1.1, zones: [
    { file: 'kanun-e3.mp3', midi: 51.97 },
    { file: 'kanun-b3.mp3', midi: 59.11 },
    { file: 'kanun-e4.mp3', midi: 64.02 },
    { file: 'kanun-a4.mp3', midi: 68.95 },
    { file: 'kanun-d5.mp3', midi: 73.98 },
  ] },
  saz: { name: "Saz", ar: "ساز", kind: 'pluck', gain: 0.555, reverb: 0.22, release: 0.5, zones: [
    { file: 'saz-g2.mp3', midi: 43.03 },
    { file: 'saz-b2.mp3', midi: 46.66 },
    { file: 'saz-d3.mp3', midi: 50.04 },
    { file: 'saz-e3.mp3', midi: 52.05 },
    { file: 'saz-gs3.mp3', midi: 56.47 },
    { file: 'saz-c4.mp3', midi: 60.09 },
    { file: 'saz-e4.mp3', midi: 64.26 },
  ] },
  ney: { name: "Ney", ar: "ناي", kind: 'sustain', gain: 0.355, reverb: 0.4, release: 0.14, zones: [
    { file: 'ney-d4.mp3', midi: 61.99, loop: [0.50219955, 0.89403628] },
    { file: 'ney-c5.mp3', midi: 72.29, loop: [0.67285714, 1.66551020] },
    { file: 'ney-ds5.mp3', midi: 74.74, loop: [0.69961451, 2.08410431] },
    { file: 'ney-as5.mp3', midi: 82.07, loop: [1.16306122, 2.07734694] },
    { file: 'ney-ds6.mp3', midi: 87.21, loop: [0.77623583, 1.27256236] },
  ] },
  violin: { name: "Geige", ar: "كمان", kind: 'sustain', gain: 0.387, reverb: 0.34, release: 0.18, zones: [
    { file: 'violin-g3.mp3', midi: 54.99, loop: [1.20086168, 2.97718821] },
    { file: 'violin-a3.mp3', midi: 56.89, loop: [1.47396825, 3.19804989] },
    { file: 'violin-e4.mp3', midi: 63.91, loop: [0.91848073, 2.61643991] },
    { file: 'violin-a4.mp3', midi: 68.99, loop: [1.16045351, 2.88453515] },
    { file: 'violin-e5.mp3', midi: 76.06, loop: [1.25321995, 2.95117914] },
    { file: 'violin-a5.mp3', midi: 81.09, loop: [1.02972789, 3.06727891] },
    { file: 'violin-c6.mp3', midi: 83.84, loop: [1.03839002, 2.76247166] },
  ] },
  strings: { name: "Streicher", ar: "كمنجات", kind: 'sustain', gain: 0.346, reverb: 0.34, release: 0.4, zones: [
    { file: 'strings-g3.mp3', midi: 54.91, loop: [2.26068027, 4.48108844] },
    { file: 'strings-d4.mp3', midi: 62.08, loop: [2.26396825, 3.85743764] },
    { file: 'strings-a4.mp3', midi: 69.11, loop: [2.09192744, 3.94662132] },
    { file: 'strings-e5.mp3', midi: 75.94, loop: [2.78741497, 4.92945578] },
    { file: 'strings-b5.mp3', midi: 82.94, loop: [2.76251701, 4.51272109] },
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
};

export const CLIPS = {
  zaghrouta: { name: "Zaghrouta", ar: "زغروتة", kind: 'voice', file: 'zaghrouta.mp3', gain: 0.631, reverb: 0.24 },
  gesang: { name: "Gesang", ar: "غناء", kind: 'voice', file: 'gesang.mp3', gain: 0.562, reverb: 0.12 },
  gesangRhythmus: { name: "Rhythmischer Gesang", ar: "غناء إيقاعي", kind: 'voice', file: 'gesang-rhythmus.mp3', gain: 0.531, reverb: 0.12 },
  kanunTaksim: { name: "Kanun-Taksim", ar: "تقسيم قانون", kind: 'melody', file: 'kanun-taksim.mp3', gain: 0.792, reverb: 0.18 },
  neyTaksim: { name: "Ney-Taksim", ar: "تقسيم ناي", kind: 'melody', file: 'ney-taksim.mp3', gain: 0.398, reverb: 0.32 },
  neyRuf: { name: "Ney-Ruf", ar: "نداء الناي", kind: 'melody', file: 'ney-ruf.mp3', gain: 0.398, reverb: 0.32 },
};

export const CREDITS = [
  { title: "Arabic Oud (Oud)", author: "tarane468", url: "https://freesound.org/people/tarane468/sounds/550873/", license: "CC0" },
  { title: "Ruhi-Ayangil-Kanun-1 (Kanun)", author: "xserra", url: "https://freesound.org/people/xserra/sounds/115223/", license: "CC BY 4.0" },
  { title: "Baglama (Saz)", author: "fcerim", url: "https://freesound.org/people/fcerim/sounds/717187/", license: "CC0" },
  { title: "Ney.wav (Ney)", author: "xserra", url: "https://freesound.org/people/xserra/sounds/115222/", license: "CC BY 4.0" },
  { title: "ney.wav (Ney)", author: "xserra", url: "https://freesound.org/people/xserra/sounds/115398/", license: "CC BY 4.0" },
  { title: "ney-01.wav (Ney)", author: "avnonsen", url: "https://freesound.org/people/avnonsen/sounds/440816/", license: "CC0" },
  { title: "VSCO 2 Community Edition (Geige, Streicher)", author: "Versilian Studios", url: "https://github.com/sgossner/VSCO-2-CE", license: "CC0" },
  { title: "Versilian Community Sample Library (Riq, Sagat, Tabl, Klatschen)", author: "Versilian Studios", url: "https://github.com/sgossner/VCSL", license: "CC0" },
  { title: "Doumbek (Dum, Tek, Ka, Snap)", author: "pjcohen", url: "https://freesound.org/people/pjcohen/sounds/413777/", license: "CC BY 4.0" },
  { title: "_Ululating.wav (Zaghrouta)", author: "Benboncan", url: "https://freesound.org/people/Benboncan/sounds/62876/", license: "CC BY 4.0" },
  { title: "Eastern Vocal Loop Wet (Gesang)", author: "nnaudio", url: "https://freesound.org/people/nnaudio/sounds/576072/", license: "CC BY 4.0" },
  { title: "Eastern Vocal Loop Wet (Rhythmischer Gesang)", author: "nnaudio", url: "https://freesound.org/people/nnaudio/sounds/576071/", license: "CC BY 4.0" },
];
