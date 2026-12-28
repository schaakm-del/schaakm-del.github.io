// Musiktheorie: Tonleitern (Maqamat), Rhythmen (Iqa'at) und Melodieläufe.
// Reine Daten und Rechnungen, ohne Audio und ohne DOM.

// steps: Abstand jeder Stufe zum Grundton in Vierteltönen (24 pro Oktave).
export const MAQAMAT = [
  { id: 'bayati', name: 'Bayati', ar: 'بياتي', mood: 'warm und sehnsüchtig', tonic: 62, steps: [0, 3, 6, 10, 14, 16, 20] },
  { id: 'rast', name: 'Rast', ar: 'راست', mood: 'stolz und festlich', tonic: 60, steps: [0, 4, 7, 10, 14, 18, 21] },
  { id: 'hijaz', name: 'Hijaz', ar: 'حجاز', mood: 'Wüste und Fernweh', tonic: 62, steps: [0, 2, 8, 10, 14, 16, 20] },
  { id: 'saba', name: 'Saba', ar: 'صبا', mood: 'tief traurig', tonic: 62, steps: [0, 3, 6, 8, 14, 16, 20] },
  { id: 'nahawand', name: 'Nahawand', ar: 'نهاوند', mood: 'romantisch, wie Moll', tonic: 60, steps: [0, 4, 6, 10, 14, 16, 22] },
  { id: 'kurd', name: 'Kurd', ar: 'كرد', mood: 'gefühlvoll, viel im Pop', tonic: 62, steps: [0, 2, 6, 10, 14, 16, 20] },
  { id: 'huzam', name: 'Huzam', ar: 'هزام', mood: 'feierlich und innig', tonic: 63.5, steps: [0, 3, 7, 9, 15, 17, 21] },
  { id: 'ajam', name: 'Ajam', ar: 'عجم', mood: 'hell und fröhlich, wie Dur', tonic: 58, steps: [0, 4, 8, 10, 14, 18, 22] },
  { id: 'nikriz', name: 'Nikriz', ar: 'نكريز', mood: 'geheimnisvoll', tonic: 60, steps: [0, 4, 6, 12, 14, 18, 20] },
  { id: 'hijazkar', name: 'Hijazkar', ar: 'حجاز كار', mood: 'dramatisch und prächtig', tonic: 60, steps: [0, 2, 8, 10, 14, 16, 22] },
];

/** MIDI-Tonhöhe einer Stufe; 0 = Grundton, 7 = eine Oktave höher, -1 = Stufe darunter. */
export function scaleNote(maqam, degree) {
  const octave = Math.floor(degree / 7);
  return maqam.tonic + octave * 12 + maqam.steps[degree - octave * 7] / 2;
}

/** Der nächsthöhere Ton der Leiter über einer beliebigen Tonhöhe. */
export function nextTone(maqam, midi) {
  const quarters = Math.round((midi - maqam.tonic) * 2);
  const step = ((quarters % 24) + 24) % 24;
  return midi + ((maqam.steps.find((s) => s > step) ?? 24) - step) / 2;
}

/**
 * Liegender Akkord zur Tonleiter: Quinte eine Oktave tiefer, Grundton, Terz. Vierteltöne würden sich als Dauerton reiben:
 * Ohne reine Terz bleibt es bei Quinten (Rast), ohne reine Quinte beim Grundton in zwei Oktaven (Huzam).
 */
export function chord({ tonic, steps }) {
  const third = steps[2];
  const pure = steps[4] === 14;
  return [tonic - (pure ? 5 : 12), tonic, ...(third % 2 === 0 ? [tonic + third / 2] : pure ? [tonic + 7] : [])];
}

/**
 * Was eine Klaviertaste im gewählten Maqam spielt.
 * Ein Viertelton (z. B. E halb-tief) liegt wie beim arabischen Keyboard auf der nächsthöheren Taste.
 */
export function pianoNote(maqam, key) {
  const pitchClass = ((key % 12) + 12) % 12;
  for (const step of maqam.steps) {
    const quarters = (maqam.tonic * 2 + step) % 24;
    const quarter = quarters % 2 === 1;
    if (((quarters + (quarter ? 1 : 0)) / 2) % 12 === pitchClass) {
      return { midi: quarter ? key - 0.5 : key, inScale: true, quarter };
    }
  }
  return { midi: key, inScale: false, quarter: false };
}

const NOTE_NAMES = ['C', 'Cis', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'As', 'A', 'B', 'H'];

export const isBlack = (key) => [1, 3, 6, 8, 10].includes(((key % 12) + 12) % 12);

/** Klaviertaste, auf der eine Tonhöhe liegt: Vierteltöne gehören zur Taste darüber. */
export const keyOf = (midi) => Math.ceil(Math.round(midi * 2) / 2);

/** Vierteltöne heißen nach dem Ton darüber: E↓ liegt zwischen Es und E. */
export function noteName(midi) {
  const key = keyOf(midi);
  return NOTE_NAMES[((key % 12) + 12) % 12] + (key - midi > 0.25 ? '↓' : '');
}

// Spuren des Beats: Schläge aus HITS, dazu der Bass, der die Tonleiter mitspielt (laut = Grundton, leise = Quinte)
export const TRACKS = ['dum', 'tek', 'ka', 'tabl', 'kick', 'snare', 'hihat', 'clap', 'riqJingle', 'bass'];

const LEVELS = { x: 1, o: 0.5, r: 2, '.': 0 };

/** 'x..o' -> [1, 0, 0, 0.5] */
export function parseTrack(str) {
  return Array.from(str, (c) => LEVELS[c] ?? 0);
}

/*
 * Übergänge am Ende eines Bogens, seltene zuerst: every = jeder wievielte Takt. Ein Zeichen je Schritt wie in den Rhythmen,
 * dazu r = zwei schnelle Schläge in einem Schritt und „-“ = es bleibt beim Grundmuster.
 */
const PARTY_FILLS = [
  { every: 8, tracks: {
    dum: '--------x..x..x.', tek: '--------.xx.xxrr', ka: '--------rr.r.r..', tabl: '--------x..x..x.',
    kick: '--------x.....x.', snare: '--------.o.ooxxr', hihat: '--------x...x...', clap: '--------........',
  } },
  { every: 4, tracks: { tek: '------------x.xr', ka: '------------.rr.', snare: '------------x.ox' } },
];
const DABKE_FILLS = [
  { every: 8, tracks: {
    dum: '--------x.......', tek: '--------..rrrrrr', ka: '--------........', tabl: '--------x.......', kick: '--------x.......',
    snare: '--------..ooooxx', clap: '--------........',
  } },
  { every: 4, tracks: { tek: '------------xorr', ka: '------------....', snare: '------------x..o' } },
];

/** Wie laut eine Spur an diesem Schritt spielt: aus dem Übergang des Takts oder sonst aus dem Grundmuster. */
export function levelAt(tracks, fills, id, bar, step) {
  const sign = fills?.find(({ every }) => (bar + 1) % every === 0)?.tracks[id]?.[step] ?? '-';
  return sign === '-' ? tracks[id][step] : LEVELS[sign];
}

// x = laut (Grundgerüst), o = leise (Füllung). perBeat = Schritte pro Viertel. fills = Übergänge, siehe oben.
export const RHYTHMS = [
  {
    id: 'party', name: 'Dabke-Party', ar: 'حفلة', info: 'Mit Drumcomputer und Bass, wie auf der Hochzeit', steps: 16, perBeat: 4, bpm: 118, fills: PARTY_FILLS,
    tracks: {
      dum: 'x.....o.x.......',
      tek: '..x...x...x...x.',
      ka: '...o.o...o.o.o.o',
      tabl: 'x.......x.......',
      kick: 'x...x...x...x...',
      snare: '..o.x..o..o.x..o',
      hihat: 'x.oox.oox.oox.oo',
      clap: '....x.......x...',
      bass: 'x..xx.o.x..xx.o.',
    },
  },
  {
    // Schlagfolge, Lautstärken und Schellengalopp nach Messungen an einer Hochzeitsaufnahme
    id: 'schwer', name: 'Schwere Dabke', ar: 'دبكة ثقيلة', info: 'Tief und stampfend, der Rasselgalopp treibt', steps: 16, perBeat: 4, bpm: 84, fills: PARTY_FILLS,
    tracks: {
      dum: 'o.....o.o.......',
      tek: '..x.o.......x.o.',
      ka: '...o.o.o.o.o...o',
      kick: 'x.....x.x.......',
      snare: '..x.o.......x...',
      hihat: 'x.oox.oox.oox.oo',
      clap: '............x...',
      bass: 'x.....x.x...o.o.',
    },
  },
  {
    id: 'schnell', name: 'Schnelle Dabke', ar: 'دبكة سريعة', info: 'Vier Kicks im Takt, dazwischen klatscht es', steps: 16, perBeat: 4, bpm: 134, fills: PARTY_FILLS,
    tracks: {
      dum: 'x.....x.x.....o.',
      tek: '..x...x...x..xx.',
      ka: '...o.o.o.o.oo..o',
      tabl: 'x.......x.......',
      kick: 'x...x...x...x...',
      snare: '..x...x...x...x.',
      hihat: 'x.oox.oox.oox.oo',
      clap: '....x.......x...',
      bass: 'x.x.x.o.x.x.x.o.',
    },
  },
  {
    id: 'dabke', name: 'Dabke', ar: 'دبكة', info: 'Nawari, der Reihentanz aus Syrien, Palästina und dem Libanon', steps: 16, perBeat: 4, bpm: 112, fills: DABKE_FILLS,
    tracks: {
      dum: '..x.....x.......',
      tek: 'x...o.x...o.x.o.',
      ka: '.....o.....o...o',
      tabl: '..x.....x.......',
      kick: '..x.....x.......',
      snare: 'x.....x.....x...',
      hihat: 'x.oox.oox.oox.oo',
      clap: '....x.......x...',
      bass: 'x.x...o.x...o...',
    },
  },
  {
    id: 'chobi', name: 'Chobi', ar: 'جوبي', info: 'Der Reihentanz aus dem Irak', steps: 16, perBeat: 4, bpm: 108, fills: DABKE_FILLS,
    tracks: {
      dum: 'x.x...x.........',
      tek: '....o...x...x...',
      ka: '...o.o.o........',
      tabl: 'x.x...x.........',
      kick: 'x.x...x.........',
      snare: '........x...x...',
      clap: '........x...x...',
      bass: 'x.x...x...o.o...',
    },
  },
  {
    id: 'maqsum', name: 'Maqsum', ar: 'مقسوم', info: 'Der Klassiker im arabischen Pop', steps: 16, perBeat: 4, bpm: 100,
    tracks: {
      dum: 'x.......x.......',
      tek: '..x.o.x...o.x.o.',
      ka: '.....o.....o...o',
      riqJingle: 'o.oox.oxo.oox.oo',
    },
  },
  {
    id: 'baladi', name: 'Baladi', ar: 'بلدي', info: 'Erdig, zum Tanzen', steps: 16, perBeat: 4, bpm: 96, fills: DABKE_FILLS,
    tracks: {
      dum: 'x.x.....x.......',
      tek: '....o.x...o.x.o.',
      ka: '.....o.....o...o',
      riqJingle: 'o.oox.oxo.oox.oo',
      tabl: 'o.o.....o.......',
    },
  },
  {
    id: 'saidi', name: 'Saidi', ar: 'صعيدي', info: 'Aus Oberägypten, für den Stocktanz', steps: 16, perBeat: 4, bpm: 108, fills: DABKE_FILLS,
    tracks: {
      dum: 'x.....x.x.......',
      tek: '..x.o.....o.x.o.',
      ka: '.....o.....o...o',
      riqJingle: 'o.o.o.o.o.o.o.o.',
      clap: '..o.........x...',
      tabl: 'x.....o.x.......',
    },
  },
  {
    id: 'malfuf', name: 'Malfuf', ar: 'ملفوف', info: 'Schnell und rollend', steps: 16, perBeat: 4, bpm: 116, fills: DABKE_FILLS,
    tracks: {
      dum: 'x.......x.......',
      tek: '...x..x....x..x.',
      ka: '..o..o....o..o.o',
      riqJingle: 'o..x..x.o..x..x.',
    },
  },
  {
    id: 'karachi', name: 'Karachi', ar: 'كراتشي', info: 'Wie Ayyub, nur umgedreht', steps: 16, perBeat: 4, bpm: 116, fills: DABKE_FILLS,
    tracks: {
      dum: '......x.......x.',
      tek: 'x...x...x.o.x...',
      ka: '...o.....o.o....',
      tabl: '......x.......x.',
      kick: '......x.......x.',
      snare: 'x...x...x...x...',
      clap: '....x.......x...',
      bass: 'x.....o.x.....o.',
    },
  },
  {
    id: 'laff', name: 'Laff', ar: 'لف', info: 'Rollt ohne Pause, für das schnelle Ende', steps: 16, perBeat: 4, bpm: 132, fills: DABKE_FILLS,
    tracks: {
      dum: 'x.......x.......',
      tek: '...x..x....x..x.',
      ka: '.oo.oo.o.oo.oo.o',
      tabl: 'x.......x.......',
      kick: 'x.......x.......',
      riqJingle: 'o..x..x.o..x..x.',
      bass: 'x..o..o.x..o..o.',
    },
  },
  {
    id: 'ayyub', name: 'Ayyub', ar: 'أيوب', info: 'Treibend, fast wie in Trance', steps: 16, perBeat: 4, bpm: 112, fills: DABKE_FILLS,
    tracks: {
      dum: 'x...x...x...x...',
      tek: '......x.......x.',
      ka: '...x...o...x...o',
      riqJingle: 'o.o.o.x.o.o.o.x.',
      tabl: 'o...o...o...o...',
    },
  },
  {
    id: 'khaliji', name: 'Khaliji', ar: 'خليجي', info: 'Vom Golf, mit Klatschen', steps: 16, perBeat: 4, bpm: 104,
    tracks: {
      dum: 'x..x....x..x....',
      tek: '......x.......x.',
      ka: '..o..o.o..o..o.o',
      clap: '..o...x...o...x.',
      tabl: 'o..o....o..o....',
    },
  },
  {
    id: 'masmudi', name: 'Masmudi Kabir', ar: 'مصمودي كبير', info: 'Langsam und majestätisch, 8/4', steps: 16, perBeat: 2, bpm: 104,
    tracks: {
      dum: 'x.x.....x.......',
      tek: '....o.x...o.x.x.',
      ka: '.....o.....o...o',
      riqJingle: 'o.o.o.x.o.o.x.x.',
    },
  },
  {
    id: 'wahda', name: 'Wahda', ar: 'وحدة', info: 'Ruhig, trägt lange Melodien', steps: 16, perBeat: 4, bpm: 78,
    tracks: {
      dum: 'x...............',
      tek: '......x...o.x...',
      ka: '....o......o..oo',
      riqJingle: 'o.o.o.x.o.o.x.oo',
    },
  },
  {
    id: 'wahdanuss', name: 'Wahda wa nuss', ar: 'وحدة ونص', info: 'Breit und langsam, 8/4', steps: 16, perBeat: 2, bpm: 88,
    tracks: {
      dum: 'x.......x.x.....',
      tek: '..ox.ox.....x...',
      ka: '....o..o......oo',
      tabl: 'x.......x.x.....',
      riqJingle: 'o..x..x.o.o.x.o.',
    },
  },
  {
    id: 'samai', name: 'Samai Thaqil', ar: 'سماعي ثقيل', info: 'Klassischer Zehner, 10/8', steps: 10, perBeat: 2, bpm: 72,
    tracks: {
      dum: 'x....xx...',
      tek: '...x...x..',
      ka: '..o.o...oo',
      riqJingle: 'o.oxo.oxoo',
    },
  },
];

// Eigene Läufe in Stufen des gewählten Maqams: [Schlag, Stufe, Länge in Schlägen, Stärke, von].
// von = Stufe, von der aus der Ton angeschleift wird. octave verschiebt in die natürliche Lage des Instruments.
const run = (start, step, degrees, vel = 0.75) => degrees.map((degree, i) => [start + i * step, degree, step, i % 4 ? vel - 0.12 : vel]);

export const PHRASES = [
  {
    id: 'partyLauf', name: 'Party-Lauf', ar: 'زمر', inst: 'org',
    notes: [
      ...run(0, 0.25, [0, 1, 2, 1, 2, 3, 2, 1]), ...run(2, 0.25, [0, 1, 2, 1, 2, 3, 2, 1]), ...run(4, 0.25, [0, 1, 2, 1, 2, 3, 4, 3]),
      [6, 4, 0.5, 0.85, 3], [6.5, 3, 0.25, 0.7], [6.75, 2, 0.25, 0.7], [7, 1, 0.25, 0.75], [7.25, -1, 0.25, 0.7], [7.5, 0, 1.2, 0.9, 1],
    ],
  },
  {
    id: 'partyAntwort', name: 'Antwort', ar: 'جواب', inst: 'org',
    notes: [
      [0, 4, 0.5, 0.85, 3], [0.5, 3, 0.25, 0.7], [0.75, 4, 0.25, 0.7], ...run(1, 0.25, [3, 2, 3, 2, 1, 2, 1, 0]), [3, 0, 0.9, 0.9, 1],
    ],
  },
  {
    id: 'partyTriller', name: 'Triller', ar: 'زغردة الأورغ', inst: 'org',
    notes: [
      ...run(0, 0.125, Array.from({ length: 16 }, (_, i) => i % 2)), ...run(2, 0.25, [2, 3, 4, 3, 2, 1]), [3.5, 0, 1, 0.9, 1],
    ],
  },
  {
    id: 'mijwizTanz', name: 'Zurna-Tanz', ar: 'زرنا', inst: 'mijwiz',
    // Zirkularatmung: ohne Pause, enge Schritte um den Grundton
    notes: [
      ...run(0, 0.25, [2, 1, 2, 3, 2, 1, 0, 1]), ...run(2, 0.25, [2, 1, 2, 3, 2, 1, 0, 0]), ...run(4, 0.25, [2, 1, 2, 3, 4, 3, 2, 3]),
      ...run(6, 0.25, [2, 1, 0, -1]), [7, 0, 1.6, 0.85, 1],
    ],
  },
  {
    id: 'akkordeonGruss', name: 'Akkordeon', ar: 'أكورديون', inst: 'akkordeon',
    notes: [
      [0, 0, 0.5, 0.8], [0.5, 2, 0.25, 0.7], [0.75, 3, 0.25, 0.7], [1, 4, 0.75, 0.85, 3], [1.75, 5, 0.25, 0.7], ...run(2, 0.25, [4, 3, 2, 3, 2, 1]),
      [3.5, 0, 1.1, 0.85, 1],
    ],
  },
  {
    id: 'bassLauf', name: 'Bass-Lauf', ar: 'باص', inst: 'bass', octave: -2,
    notes: [
      [0, 0, 0.6, 0.9], [0.75, 0, 0.3, 0.7], [1.5, -3, 0.4, 0.8], [2, 0, 0.6, 0.9], [2.75, 1, 0.3, 0.7], [3.5, -1, 0.4, 0.8],
      [4, 0, 0.6, 0.9], [4.75, 0, 0.3, 0.7], [5.5, 2, 0.4, 0.8], [6, 1, 0.6, 0.85], [6.75, -1, 0.3, 0.75], [7, 0, 0.9, 0.95],
    ],
  },
  {
    id: 'oudLauf', name: 'Oud-Lauf', ar: 'عود', inst: 'oud', octave: -1,
    notes: [
      [0, 4, 0.5, 0.8], [0.5, 5, 0.25, 0.6], [0.75, 4, 0.25, 0.65], [1, 3, 0.5, 0.8], [1.5, 2, 0.25, 0.6], [1.75, 3, 0.25, 0.6],
      [2, 2, 0.25, 0.8], [2.25, 1, 0.25, 0.6], [2.5, 2, 0.25, 0.7], [2.75, 1, 0.25, 0.6], [3, 0, 1, 0.9], [3, -7, 1.5, 0.6],
    ],
  },
  {
    id: 'oudTaqsim', name: 'Oud-Solo', ar: 'تقسيم', inst: 'oud', octave: -1,
    notes: [
      [0, -7, 1.5, 0.75], [0.25, 0, 1, 0.85], [1.25, 1, 0.25, 0.6], [1.5, 2, 1, 0.85], [2.5, 1, 0.17, 0.55], [2.67, 2, 0.17, 0.6],
      [2.84, 1, 0.16, 0.55], [3, 0, 0.75, 0.8], [3.75, -1, 0.25, 0.6], [4, 0, 0.12, 0.5], [4.13, 0, 0.12, 0.55], [4.25, 0, 0.12, 0.6],
      [4.38, 0, 0.12, 0.65], [4.5, 0, 0.12, 0.7], [4.63, 0, 0.12, 0.75], [4.75, 0, 1.5, 0.9], [4.77, -3, 1.5, 0.55],
    ],
  },
  {
    id: 'kanunRegen', name: 'Kanun-Regen', ar: 'قانون', inst: 'kanun',
    notes: [
      ...Array.from({ length: 15 }, (_, i) => [i * 0.125, 14 - i, 0.4, 0.55 + 0.02 * i]),
      [2, 0, 1.5, 0.9], [2, 7, 1.5, 0.7],
    ],
  },
  {
    id: 'kanunTanz', name: 'Kanun-Tanz', ar: 'رقص', inst: 'kanun',
    // Beide Hände spielen wie am echten Kanun im Oktavabstand.
    notes: [[0, 7, 0.5, 0.85], [0.5, 8, 0.25, 0.6], [0.75, 7, 0.25, 0.65], [1, 6, 0.5, 0.8], [1.5, 4, 0.5, 0.7],
      [2, 5, 0.25, 0.8], [2.25, 6, 0.25, 0.6], [2.5, 5, 0.25, 0.7], [2.75, 4, 0.25, 0.6], [3, 4, 1, 0.9]]
      .flatMap(([beat, degree, len, vel]) => [[beat, degree, len, vel], [beat, degree - 7, len, vel * 0.7]]),
  },
  {
    id: 'sazRitt', name: 'Saz-Ritt', ar: 'بزق', inst: 'saz',
    notes: [
      [0, 0, 0.25, 0.9], [0.25, 0, 0.25, 0.55], [0.5, 2, 0.25, 0.75], [0.75, 1, 0.25, 0.6], [1, 2, 0.25, 0.85], [1.25, 3, 0.25, 0.6],
      [1.5, 2, 0.25, 0.7], [1.75, 1, 0.25, 0.6], [2, 0, 0.25, 0.9], [2.25, 0, 0.25, 0.55], [2.5, -1, 0.25, 0.7], [2.75, 1, 0.25, 0.6],
      [3, 0, 0.9, 0.95],
    ],
  },
  {
    id: 'neySeufzer', name: 'Ney-Seufzer', ar: 'ناي', inst: 'ney',
    notes: [[0, 4, 1.6, 0.75], [1.6, 5, 0.2, 0.55], [1.8, 4, 0.2, 0.6], [2, 3, 0.75, 0.7], [2.75, 2, 0.25, 0.6], [3, 1, 0.5, 0.65], [3.5, 0, 2.2, 0.8]],
  },
  {
    id: 'geigenKlage', name: 'Geigen-Klage', ar: 'كمان', inst: 'violin',
    notes: [[0, 7, 1, 0.8], [1, 8, 0.17, 0.6], [1.17, 7, 0.17, 0.6], [1.34, 6, 0.66, 0.75], [2, 5, 0.5, 0.75], [2.5, 6, 0.25, 0.6], [2.75, 5, 0.25, 0.6], [3, 4, 1.8, 0.85]],
  },
  {
    id: 'streicherRuf', name: 'Streicher-Ruf', ar: 'كمنجات', inst: 'strings',
    notes: [[0, 0, 0.45, 0.85], [0, 7, 0.45, 0.7], [0.5, 1, 0.22, 0.7], [0.75, 2, 0.22, 0.75], [1, 4, 0.9, 0.9], [2, 3, 0.45, 0.8], [2.5, 2, 0.22, 0.7], [2.75, 1, 0.22, 0.7], [3, 0, 1.4, 0.95], [3, 7, 1.4, 0.75]],
  },
];
