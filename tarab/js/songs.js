// Lieder für den Lernmodus: nur gemeinfreie Melodien (Volksgut oder Komponist vor 1956 gestorben).
// Reine Daten. notes: [MIDI-Tonhöhe oder null für Pause, Länge in Vierteln]; halbe Zahlen sind Vierteltöne (63.5 = E halb-tief).
// source nennt die Noten, aus denen die Melodie abgelesen ist; ins Tonart-Schema der App transponiert.

const DALONA_A = [
  [62, .5], [63.5, .5], [65, .5], [67, .5], [62, .5], [67, .25], [67, .25], [67, .5], [67, .5],
  [65, 1], [63.5, 1], [67, .5], [67, .5], [65, .5], [65, .25], [63.5, .25],
  [62, .5], [62, .25], [63.5, .25], [65, .5], [65, .5], [63.5, 1], [62, 1],
];
const DALONA_B = [
  [62, .5], [69, .5], [69, .5], [69, .5], [67, .5], [69, .25], [70, .25], [69, .5], [67, .5],
  [65, 1], [67, 1], [65, .5], [67, .5], [69, .5], [67, .25], [65, .25],
  [63.5, .5], [67, .5], [67, .5], [63.5, .5], [65, .25], [67, .25], [65, .25], [63.5, .25], [62, 1],
];

const ZARIF_A = [
  [60, .5], [62, .5], [62, .5], [62, .5], [63.5, 1], [65, .5], [65, .5], [63.5, .5], [63.5, .5], [62, 1],
];
const ZARIF_B = [
  [67, .5], [67, .5], [67, .5], [67, .5], [67, 1], [67, .5], [67, .5], [65, .5], [65, .5], [63.5, 1],
];
const ZARIF = [...ZARIF_A, ...ZARIF_A, ...ZARIF_B, ...ZARIF_A];

const MULAYITAYN_A = [
  [62, .5], [69, 1], [69, .5], [67, .25], [65, .25], [67, .5], [65, .5], [63.5, .5],
  [63.5, .25], [65, .25], [67, .5], [67, .5], [65, .5], [63.5, .75], [62, .25], [63.5, 1],
  [63.5, .25], [65, .25], [67, .5], [67, .5], [69, .25], [67, .25], [65, .5], [67, .25], [65, .25], [63.5, 1],
  [62, .25], [63.5, .25], [65, .5], [65, .5], [63.5, .5], [62, 1], [62, 1],
];
const MULAYITAYN_B1 = [
  [69, .25], [70, .25], [69, .5], [67, .25], [69, .25], [67, .5], [65, .25], [67, .25], [65, .5], [67, .5], [62, .5],
];
const MULAYITAYN_B = [
  ...MULAYITAYN_B1, ...MULAYITAYN_B1,
  [67, .25], [69, .25], [67, .5], [65, .25], [67, .25], [65, .5], [63.5, .25], [65, .25], [63.5, .5], [65, .5], [60, .5],
  [67, .25], [69, .25], [67, .5], [65, .5], [67, .25], [65, .25], [63.5, .25], [65, .25], [63.5, .25], [65, .25], [62, 1],
];

// Der Kehrreim ohne seinen letzten Ton, der am Schluss länger liegt
const SALMA_A = [
  [67, 2], [67, 1], [67, 1], [65, 1], [67, 1], [67, 1], [65, .5], [63.5, .5],
  [65, .5], [67, .5], [65, .5], [63.5, .5], [65, .5], [67, .5], [65, .5], [63.5, .5], [65, 1], [67, 1], [67, 1],
];

const LAMMA_A = [
  [60, 1], [62, .25], [63, .25], [65, .25], [63, .25], [63, .25], [62, .25], [62, .25], [60, .25], [60, .25], [59, .25], [60, 1],
];
const LAMMA_B = [
  [65, 1], [67, .5], [63, .75], [62, .25], [62, .25], [60, .25], [60, .25], [59, .25], [60, 1], [62, .5],
  [59, 1], [60, .5], [56, .75], [55, .25], [56, .25], [55, .25], [56, .25], [59, .25], [55, 1], [56, .25], [55, .25],
  [65, 1], [67, .25], [65, .25], [63, .75], [62, .25], [62, .25], [60, .25], [60, .25], [59, .25], [60, 1],
];

const DALONA_LAUF = [
  [62, .5], [63.5, .5], [65, .5], [67, .5], [67, .5], [65, .25], [67, .25],
  [67, .25], [65, .25], [67, .25], [69, .25], [65, .25], [67, .25], [65, .25], [67, .25], [63.5, .25], [65, .25], [63.5, .25], [62, .25],
  [65, .25], [67, .25], [67, .25], [69, .25], [65, .25], [67, .25], [65, .25], [63.5, .25], [62, .25], [63.5, .25], [62, .25], [63.5, .25],
  [65, .25], [63.5, .25], [67, .25], [65, .25], [65, .25], [63.5, .25], [63.5, .25], [62, .25], [62, 1],
];

// Nazaret um 1900, ohne Auftakt und Schlusston; das erste Viertel ist eine Triole
const MAKHTARI_A = [
  [69, 2 / 3], [67, 1 / 3], [69, 1], [65, 1], [65, 1], [67, .5], [69, .5], [65, .5], [67, .5], [69, 1], [null, .5], [69, .5],
  [69, 1.5], [67, .5], [65, 1], [62, .5], [63.5, .5], [65, .5], [67, .5], [63.5, .5], [65, .5],
];
const MAKHTARI_B = [
  [null, .5], [69, .5], [69, .5], [69, .5], [67, .5], [69, .5], [65, .5], [65, .5], [67, .5], [69, .5], [65, .5], [67, .5], [69, 2],
  [72, .5], [69, 1], [67, .5], [65, .5], [67, .5], [65, .5], [63.5, .25], [62, .25], [63.5, .5], [65, .5], [67, 1], [62, 2],
];

const MIJANA_A = [
  [62, 1], [67, 1], [67, 1], [67, .25], [65, .25], [63.5, .5],
  [65, .5], [67, .25], [69, .25], [67, .5], [65, .5], [65, .5], [63.5, .5], [63.5, .5], [62, .5],
  [null, .5], [62, .25], [63.5, .25], [62, .5], [63.5, .5], [65, .5], [67, .25], [69, .25], [67, .25], [65, .25], [63.5, .5],
  [65, .5], [67, .25], [69, .25], [67, .5], [65, .5], [65, .5], [63.5, .5], [63.5, .5], [62, .5],
];

const TALA = [
  [70, 2], [70, 1], [74, 1], [72, 1], [70, 1], [69, .5], [67, .5], [65, 1], [70, 2], [70, 1], [74, 1], [72, 1], [70, 1], [72, 2],
  [70, 2], [70, 1], [74, 1], [72, 1], [70, 1], [69, .5], [67, .5], [65, 1], [70, 1], [70, 1], [70, 1], [74, 1], [72, 1], [70, .5], [69, .5], [70, 2],
];

const FOG_A = [
  [null, 1], [62, .5], [67, .5], [67, 1], [67, 1], [66, .5], [67, .5], [69, .5], [67, .5], [67, 1], [66, .5], [67, .5],
  [69, .5], [70, .5], [69, .5], [67, .5], [69, .5], [67, .5], [66, .5], [63, .5],
  [null, .5], [66, .5], [null, .5], [66, .5], [67, .5], [66, .5], [63, .5], [62, .5],
];
const FOG_SCHLUSS = [[62, .5], [63, .5], [66, .5], [67, .5], [69, .5], [66, .5], [67, 1]];
const FOG_B = [
  [69, .5], [67, .5], [67, .5], [66, .5], [66, .5], [63, .5], [63, .5], [62, .5], [63, 1], [60, .5], [58.5, .5], [58.5, 1], [57, 1],
  [69, .5], [67, .5], [67, .5], [66, .5], [66, .5], [63, .5], [63, .5], [62, .5], ...FOG_SCHLUSS,
];
const FOG_C = [
  [null, .5], [70, .5], [70, .5], [69, .5], [69, .5], [67, .5], [67, .5], [66, .5],
  [null, .5], [69, .5], [69, .5], [67, .5], [67, .5], [66, .5], [66, .5], [63, .5],
  [null, .5], [67, .5], [67, .5], [66, .5], [66, .5], [63, .5], [63, .5], [62, .5], ...FOG_SCHLUSS,
];

const SHALABIYA_B = [
  [67, .5], [65, .25], [63, .25], [65, .5], [63, .25], [62, .25], [60, .5], [62, .25], [63, .25], [65, .25], [63, .25], [63, .25], [62, .25],
  [62, .25], [60, .25], [60, .25], [59, .25],
];
const SHALABIYA = [
  [null, .5], [67, .5], [67, .5], [67, .5], [68, .25], [67, .25], [65, .25], [68, .25], [67, 1],
  [null, .5], [67, .5], [68, .5], [72, .5], [71, .25], [68, .25], [68, .25], [67, .25], [65, 1],
  [null, .5], [68, .5], [68, .5], [67, .5], ...SHALABIYA_B, [60, 1],
  [67, .5], [68, .5], [68, .5], [67, .5], ...SHALABIYA_B, [60, 1],
];

const ZEIN_B = [
  [69, .5], [70, .5], [69, .5], [67, .5], [66, .5], [63, .5], [62, 1], [69, .5], [67, .5], [67, .5], [66, .5], [66, .5], [63, .5], [63, .5], [62, .5],
];
const ZEIN = [
  [66, .5], [67, .5], [69, 3], [66, .5], [67, .5], [69, 3], [66, .5], [67, .5],
  [69, .5], [70, .5], [69, .5], [67, .5], [69, .5], [70, .5], [69, .5], [67, .5], [66, 3], [70, .5], [69, .5], [67, 3], [66, .5], [67, .5],
  ...ZEIN_B, [62, 3], [66, .5], [67, .5], ...ZEIN_B, [62, 3],
];

const BAFTA_B = [
  [67, 1], [67, 1], [68, 1], [65, 1], [65, 1], [65, 1], [67, 1], [63, 1], [63, 1], [63, 1], [65, 1], [63, 1], [62, 1], [60, 1],
];
const BAFTA = [
  [72, 1], [72, 1], [67, 1], [67, 1], [72, 1], [72, 1], [67, 1], [67, 1], [67, 1], [67, 1], [68, 1], [72, 1], [71, 1], [68, 1], [67, 2],
  ...BAFTA_B, [67, 2], ...BAFTA_B, [60, 2],
];

const TALET_A = [
  [null, 1], [74, 1], [72, 1], [70, 1], [72, .5], [74, .5], [72, .5], [70, .5], [70, .5], [69, .5], [70, 1],
  [65, 1], [70, 1], [72, 1], [74, 1], [72, 1], [70, .5], [74, .5], [72, 1], [null, 1],
  [null, .5], [70, .5], [70, .5], [72, .5], [74, .5], [75, .5], [74, .5], [72, .5], [72, .5], [74, .5], [72, .5], [70, .5], [70, 1], [65, 1],
  [77, 1], [77, .5], [75, .5], [74, 1], [74, .5], [72, .5], [72, .25], [70, .25], [72, .25], [74, .25], [72, .5], [70, .5], [70, 2],
];

// Ohne den Auftakt und ohne den Schlusston
const ZOUROUNI_A = [[70, 1], [74, 1.5], [72, 1], [70, .5], [69, 1], [72, 1.5], [70, 1], [69, .5]];
const ZOUROUNI = [
  ...ZOUROUNI_A, [67, 1.5], [69, .25], [70, .25], [72, .5], [70, .5], [69, .5], [67, .5], [65, 1], [70, 1], [70, 1], [null, .5], [65, .5],
  ...ZOUROUNI_A, [70, .25], [69, .25], [67, .25], [69, .25], [67, .5], [69, .25], [70, .25], [72, .5], [70, .5], [69, .5], [67, .5],
  [65, 1], [74, 1.5], [72, 1], [70, .5], [70, 1], [65, .5], [79, 1], [77, 1], [75, .5], [74, 1], [72, 1],
];

export const SONGS = [
  {
    id: 'dalona', name: 'Ala Dal’ona', ar: 'على دلعونا', info: 'Volkslied aus der Levante, das Lied zur Dabke',
    maqam: 'bayati', inst: 'saz', rhythm: 'dabke', bpm: 96, level: 2, upbeat: 0,
    notes: [...DALONA_A, ...DALONA_A, ...DALONA_B, ...DALONA_B],
    source: { title: 'Dal’ona, Levantine folk (Notenblatt, MuseScore)', url: 'https://musescore.com/user/31552681/scores/15201739' },
  },
  {
    id: 'zarif', name: 'Ya Zarif at-Tul', ar: 'يا ظريف الطول', info: 'Palästinensisches Volkslied, auf Hochzeiten und zur Dabke',
    maqam: 'bayati', inst: 'ney', rhythm: 'dabke', bpm: 96, level: 1, upbeat: 0,
    notes: [...ZARIF, ...ZARIF],
    source: { title: 'Ya Zarif at-Tul, Palestinian Folk (Notenblatt, MuseScore)', url: 'https://musescore.com/user/31552681/scores/14394880' },
  },
  {
    id: 'mulayitayn', name: 'Al-Ayn Mulayitayn', ar: 'عالعين موليتين', info: 'Altes Volkslied aus dem Irak und der Levante, zum Reihentanz',
    maqam: 'bayati', inst: 'saz', rhythm: 'chobi', bpm: 84, level: 3, upbeat: 0,
    notes: [...MULAYITAYN_A, ...MULAYITAYN_A, ...MULAYITAYN_B, ...MULAYITAYN_B],
    source: { title: 'Al-Ayn Mulayitayn, Folklore (Notenblatt, MuseScore)', url: 'https://musescore.com/user/31552681/scores/14650567' },
  },
  {
    id: 'rozana', name: 'Al Rozana', ar: 'عالروزانا', info: 'Volkslied aus der Levante, der Sage nach über ein Schiff namens Rozana',
    maqam: 'ajam', inst: 'kanun', rhythm: 'maqsum', bpm: 120, level: 1, upbeat: 0,
    notes: [
      [null, 1], [62, 1], [62, 1], [62, 1], [63, 1], [60, 1], [62, 1], [63, 1],
      [65, 1], [62, 1], [65, .5], [65, .5], [62, .5], [63, .5], [62, 1], [65, 1], [63, .5], [62, .5], [60, .5], [63, .5],
      [62, 4], [null, 1], [62, 1], [62, 1], [62, 1],
      [62, 1.5], [62, .5], [62, .5], [60, .5], [62, .5], [62, .5], [58, 1], [62, 1], [60, 2],
      [60, 1], [62, 1], [60, .5], [58, .5], [57, .5], [60, .5], [58, .5], [60, .5], [62, .5], [63, .5], [65, 1], [62, 1],
      [62, 1], [62, 1], [62, 1.5], [60, .5], [60, .5], [58, .5], [60, .5], [62, .5], [58, 1], [62, 1],
      [60, 1.5], [62, .5], [58, 1], [62, 1], [60, .5], [58, .5], [57, .5], [60, .5], [58, 4], [null, 2],
    ],
    source: { title: 'Al Rozana, Traditional Arabic Folk (Notenblatt, MuseScore)', url: 'https://musescore.com/user/119314877/scores/38156246' },
  },
  {
    id: 'helwa', name: 'El Helwa Di', ar: 'الحلوة دي', info: 'Morgenlied der Handwerker aus Ägypten, von Sayed Darwish (gest. 1923)',
    maqam: 'hijaz', inst: 'oud', rhythm: 'maqsum', bpm: 92, level: 2, upbeat: 0,
    notes: [
      [62, .5], [67, .5], [66, .5], [67, .5], [69, 1], [70, .5], [69, .5], [67, 1], [69, .5], [67, .5], [66, 1], [67, .5], [66, .5],
      [63, .5], [67, .5], [66, .5], [63, .5], [62, 2], [62, .5], [67, .5], [66, .5], [67, .5], [69, 1], [69, 1],
      [69, .5], [69, .5], [74, 1], [69, 1], [70, .5], [69, .5], [67, .5], [66, .5], [67, .5], [69, .5], [70, 1], [null, 1],
      [70, .5], [70, 1], [69, .5], [70, 1], [70, .5], [69, .5], [70, 1], [72, .5], [70, .5], [69, 1], [69, .5], [67, .5],
      [69, 1], [70, .5], [69, .5], [67, 1], [67, .5], [66, .5], [67, 1], [69, .5], [67, .5], [66, .5], [67, .5], [66, .5], [63, .5],
      [66, .5], [66, .5], [67, .5], [66, .5], [63, .5], [66, .5], [63, .5], [62, .5], [63, 1], [66, .5], [63, .5], [62, 2],
      [62, .5], [67, 1], [66, .5], [67, 1], [67, 1], [69, .5], [67, .5], [66, .5], [63, .5], [66, 2],
      [62, .5], [66, 1], [66, .5], [66, 1], [66, 1], [67, .5], [66, .5], [63, .5], [62, .5], [63, 2],
      [60, .5], [63, 1], [62, .5], [63, .5], [66, .5], [67, .5], [66, .5],
      [66, .5], [63, .5], [63, .5], [62, .5], [63, .25], [62, .25], [60, .25], [62, .25], [60, 1],
      [60, .5], [63, 1], [62, .5], [63, .5], [66, .5], [67, .5], [66, .5], [66, .5], [63, .5], [63, .5], [62, .5], [62, 2],
    ],
    source: { title: 'El Helwa Di, Sayed Darwish (Notensatz CC0, Nawtara)', url: 'https://nawtara.com/samples/el-helwa-di' },
  },
  {
    // B und As halb-tief kurz vor dem Schluss: Ausflug nach Bayati auf G, so in den Noten
    id: 'salma', name: 'Salma Ya Salama', ar: 'سالمة يا سلامة', info: 'Lied der Heimkehrer aus Ägypten, von Sayed Darwish (gest. 1923)',
    maqam: 'rast', inst: 'violin', rhythm: 'malfuf', bpm: 116, level: 2, upbeat: 0,
    notes: [
      ...SALMA_A, [60, 1],
      [67, 2], [67, 1], [67, 1], [65, 1], [67, 1], [67, 1], [79, 1],
      [79, 1], [79, 1], [81, .5], [79, .5], [79, 1], [79, 1], [81, .5], [79, .5], [79, 1], [77, 1],
      [79, .5], [77, .5], [77, .5], [75.5, .5], [77, .5], [75.5, .5], [75.5, .5], [74, .5], [72, 1], [72, 1],
      [67, .5], [79, .5], [79, .5], [79, .5], [81, 1], [79, 1], [null, .5], [79, .5], [79, .5], [79, .5],
      [81, .5], [79, .5], [79, .5], [77, .5], [79, .5], [77, .5], [77, .5], [75.5, .5],
      [77, .5], [75.5, .5], [75.5, .5], [74, .5], [75.5, .5], [74, .5], [74, .5], [72, .5], [72, .5], [72, .5], [67, 1],
      [null, .5], [77, .5], [79, 1], [75.5, 1], [77, 1], [74, 1], [75.5, 1], [72, 1], [79, 1],
      [75.5, 1], [77, 1], [74, 1], [75.5, 1], [72, 1], [74, 1], [70, 1], [72, 1],
      [68.5, 1], [70, .5], [68.5, .5], [72, .5], [70, .5], [68.5, .5], [67, .5],
      ...SALMA_A, [60, 3],
    ],
    source: { title: 'Salma Ya Salama, Sayed Darwish (Notenblatt, MuseScore)', url: 'https://musescore.com/user/31552681/scores/12699181' },
  },
  {
    // B statt H beim Hinaufgehen: natürliche siebte Stufe, so in den Noten
    id: 'uskudar', name: 'Ya Banat Iskandariya (Üsküdara)', ar: 'يا بنات اسكندرية', info: 'Volkslied aus Istanbul, im ganzen Orient mit eigenen Texten gesungen',
    maqam: 'nahawand', inst: 'strings', rhythm: 'maqsum', bpm: 96, level: 2, upbeat: 0,
    notes: [
      [60, .75], [67, .25], [67, .5], [67, .5], [68, .25], [67, .25], [68, .25], [70, .25], [67, .5], [67, .5],
      [65, .75], [65, .25], [63, .5], [65, .5], [67, .25], [68, .25], [67, .25], [65, .25], [63, .25], [62, .25], [60, .5],
      [60, .75], [67, .25], [67, .5], [67, .5], [68, .25], [67, .25], [68, .25], [70, .25], [67, .5], [67, .5],
      [65, .75], [65, .25], [63, .5], [65, .5], [67, .25], [68, .25], [67, .25], [65, .25], [63, .25], [65, .25], [67, .5],
      [60, .75], [62, .25], [63, .5], [65, .5], [67, .25], [68, .25], [67, .25], [65, .25], [63, .25], [62, .25], [60, .5],
      [62, .25], [65, .25], [63, .25], [62, .25], [62, .25], [60, .25], [59, .25], [60, .25], [62, 2],
      [60, .75], [62, .25], [63, .5], [65, .5], [67, .25], [68, .25], [67, .25], [65, .25], [63, .25], [62, .25], [60, .5],
      [62, .25], [65, .25], [63, .25], [62, .25], [62, .25], [60, .25], [60, .25], [59, .25], [60, 2],
    ],
    source: { title: 'Üsküdar’a Gider İken, Traditional Turkish (Noten und MIDI, flutetunes.com)', url: 'https://www.flutetunes.com/tunes.php?id=1869' },
  },
  {
    // B in der Mitte: natürliche siebte Stufe, so in den Noten
    id: 'lamma', name: 'Lamma Bada Yatathanna', ar: 'لما بدا يتثنى', info: 'Berühmtes altes Muwaschah im 10/8-Takt',
    maqam: 'nahawand', inst: 'oud', rhythm: 'samai', bpm: 56, level: 3, upbeat: .5,
    notes: [
      [55, .5],
      ...LAMMA_A, [55, .5], ...LAMMA_A, [62, .25], [63, .25], ...LAMMA_B, [55, .5],
      ...LAMMA_A, [55, .5], ...LAMMA_A, [62, .5],
      [63, 1], [63, .5], [63, 1], [63, .5], [62, .25], [65, .25], [63, 1], [63, .5],
      [67, 1], [65, .5], [67, .25], [65, .25], [63, .25], [62, .25], [63, .25], [62, .25], [60, .25], [63, .25], [62, 1], [58, .5],
      [60, 1], [62, .5], [63, 1], [63, .5], [62, .25], [65, .25], [63, 1], [62, .25], [63, .25],
      ...LAMMA_B, [null, .5],
    ],
    source: { title: 'Lamma Bada Yatathanna, Muwaschah (Notenblatt, MuseScore)', url: 'https://musescore.com/user/31552681/scores/28117879' },
  },
  {
    id: 'dalona2', name: 'Dal’ona, verziert', ar: 'على دلعونا', info: 'Das Lied zur Dabke als schnell verzierte Variation',
    maqam: 'bayati', inst: 'mijwiz', rhythm: 'dabke', bpm: 80, level: 3, upbeat: 0,
    notes: [...DALONA_LAUF, ...DALONA_LAUF],
    source: { title: 'Al-Dalʿūna, variation 1 (Notenbeispiel 57, Issa Boulos, Diss. Universität Leiden 2020)', url: 'https://hdl.handle.net/1887/138015' },
  },
  {
    id: 'makhtari', name: 'Itmakhtari', ar: 'اتمخطري', info: 'Zaffa-Lied zum Einzug der Braut, erst wie in Nazaret um 1900, dann wie heute',
    maqam: 'bayati', inst: 'org', rhythm: 'malfuf', bpm: 96, level: 1, upbeat: .5,
    notes: [
      [62, .5], ...MAKHTARI_A, [62, 1], [null, .5], [62, .5], ...MAKHTARI_A, [62, 1], [null, 1], ...MAKHTARI_B, ...MAKHTARI_B,
    ],
    source: { title: 'Itshaṭṭarī / Itmakhtarī, traditional (Notenbeispiele 12 und 14, Issa Boulos, Diss. Universität Leiden 2020)', url: 'https://hdl.handle.net/1887/138015' },
  },
  {
    id: 'mijana', name: 'Ya Mijana', ar: 'يا ميجنا', info: 'Der Kehrreim zur Ataba aus Palästina, Syrien und dem Libanon',
    maqam: 'bayati', inst: 'ney', rhythm: 'maqsum', bpm: 88, level: 3, upbeat: 0,
    notes: [
      ...MIJANA_A, [63.5, .5], [62, .5], [65, .5], [67, .5], [65, .5], [63.5, .5], [63.5, .5], [62, .5],
      ...MIJANA_A, [62, 4],
    ],
    source: { title: 'Mījānā, traditional (Notenbeispiel 16, Issa Boulos, Diss. Universität Leiden 2020)', url: 'https://hdl.handle.net/1887/138015' },
  },
  {
    // In den Noten als Dschiharkah bezeichnet: Dur wie Ajam, die siebte Stufe klingt gesungen etwas tiefer als notiert
    id: 'tala', name: 'Tal’a min Beit', ar: 'طالعة من بيت أبوها', info: 'Altes Stadtlied (Basta) aus dem Irak, schon 1923 auch in Palästina bekannt',
    maqam: 'ajam', inst: 'violin', rhythm: 'maqsum', bpm: 108, level: 1, upbeat: 0,
    notes: [...TALA, ...TALA],
    source: { title: 'Ṭālʿa Min Bait Abūhā, traditional, Iraq (Notenbeispiel 35, Issa Boulos, Diss. Universität Leiden 2020)', url: 'https://hdl.handle.net/1887/138015' },
  },
  {
    // H halb-tief unter dem Grundton: so in den Noten
    id: 'fog', name: 'Fog el-Nakhal', ar: 'فوق النخل', info: 'Volkslied aus dem Irak, Mulla Othman al-Mosuli (gest. 1923) zugeschrieben',
    maqam: 'hijaz', inst: 'oud', rhythm: 'maqsum', bpm: 90, level: 2, upbeat: 0,
    notes: [...FOG_A, ...FOG_A, ...FOG_B, ...FOG_C],
    source: { title: 'Fog el-Nakhal, Iraqi folk (Notenblatt, MuseScore)', url: 'https://musescore.com/user/31552681/scores/10885108' },
  },
  {
    // Nur die Gesangslinie der alten Volksweise, ohne Vorspiel, Zwischenspiele und Mittelteil der Rahbani-Brüder
    id: 'shalabiya', name: 'Bint el-Shalabiya', ar: 'البنت الشلبية', info: 'Volkslied aus Syrien und dem Libanon, schon 1917 in Noten gedruckt',
    maqam: 'nahawand', inst: 'kanun', rhythm: 'malfuf', bpm: 80, level: 2, upbeat: 0,
    notes: [...SHALABIYA, ...SHALABIYA],
    source: { title: 'Bint El Shalabiya, traditional melody (Notenblatt, Ronnie Malley, DePaul University)', url: 'https://snlapps.depaul.edu/writing/Malley,%20Ronnie%20AP%20artifact.pdf' },
  },
  {
    id: 'zein', name: 'Ah Ya Zein', ar: 'آه يا زين', info: 'Volkslied, bekannt von Ägypten bis in die Levante',
    maqam: 'hijaz', inst: 'akkordeon', rhythm: 'maqsum', bpm: 112, level: 2, upbeat: 1,
    notes: [...ZEIN, ...ZEIN, [null, 1]],
    source: { title: 'Ah ya zein, Traditional (Notenblatt, MuseScore)', url: 'https://musescore.com/user/55682/scores/2112786' },
  },
  {
    id: 'bafta', name: 'Tafta Hindi', ar: 'تفتا هندي', info: 'Volkslied über indischen Taft, schon 1917 in Noten gedruckt',
    maqam: 'nahawand', inst: 'saz', rhythm: 'malfuf', bpm: 132, level: 1, upbeat: 0,
    notes: [...BAFTA, ...BAFTA],
    source: { title: 'Bafta hindi, Traditional (Notenblatt, MuseScore)', url: 'https://musescore.com/user/55682/scores/2171876' },
  },
  {
    id: 'talet', name: 'Tal’et ya Mahla', ar: 'طلعت يا محلا نورها', info: 'Lied zum Sonnenaufgang aus Ägypten, von Sayed Darwish (gest. 1923)',
    maqam: 'ajam', inst: 'akkordeon', rhythm: 'maqsum', bpm: 116, level: 2, upbeat: 0,
    notes: [
      ...TALET_A,
      [null, 1], [74, .5], [75, .5], [77, .5], [75, .5], [74, .5], [75, .5], [77, .5], [75, .5], [74, .5], [75, .5], [77, 1], [70, 1],
      [null, 1], [79, 1], [79, .5], [77, .5], [77, .5], [75, .5], [75, .5], [77, .5], [74, .5], [75, .5], [77, 1], [null, 1],
      [null, 1], [75, .5], [77, .5], [79, .5], [77, .5], [75, .5], [74, .5], [77, .5], [75, .5], [74, .5], [72, .5], [75, .5], [74, .5], [72, 1],
      [null, 1], [70, .5], [72, .5], [74, .5], [75, .5], [74, .5], [72, .5], [72, .5], [74, .5], [72, .5], [70, .5], [70, 2],
      ...TALET_A,
    ],
    source: { title: 'Tal’at Ya Mahla Noorha, Sayed Darwish (Notenblatt, Ronnie Malley, DePaul University)', url: 'https://snlapps.depaul.edu/writing/Malley,%20Ronnie%20AP%20artifact.pdf' },
  },
  {
    // Schlusslauf oben wie in diesen Noten; andere Notenblätter schreiben ihn eine Oktave tiefer
    id: 'zourouni', name: 'Zourouni', ar: 'زوروني كل سنة مرة', info: '„Besucht mich einmal im Jahr“, von Sayed Darwish (gest. 1923)',
    maqam: 'ajam', inst: 'violin', rhythm: 'maqsum', bpm: 96, level: 2, upbeat: .5,
    notes: [[65, .5], ...ZOUROUNI, [70, 1.5], [65, .5], ...ZOUROUNI, [70, 2]],
    source: { title: 'Zorouni, Sayed Darwish (Notenblatt, MuseScore)', url: 'https://musescore.com/user/31552681/scores/12272083' },
  },
];
