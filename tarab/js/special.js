// „Manuel Spezial“: feste Liste seiner Lieder. Aufnahmen und Melodien gehören den Künstlern, darum stehen hier nur Titel und Länge.
// Den Ton holt jeder einmal aus seiner eigenen Datei, die Noten entstehen auf dem Gerät. Erkannt wird die Datei an ihrer Länge.
const LONG = 1.5; // Sekunden, um die eine andere Abschrift desselben Liedes abweichen darf

/** cuts = Sekunden, an denen ein neuer Teil beginnt: leise Stellen, höchstens vier Minuten auseinander */
export const SPECIAL = [
  { name: 'Saltana', by: 'Yahya al-Damiri', ar: 'ياريتك، ميجاريح، اول نظره، صغيرون', seconds: 642, cuts: [0, 208.4, 437.8] },
  { name: 'Jirani', by: 'Shadi Ayoub', ar: 'جيراني، هالله هالله، يا يما ولالي، جايني الغالي', seconds: 648.5, cuts: [0, 225, 418.3] },
  { name: 'Sheikh al-Ashira', by: 'Yahya al-Damiri', ar: 'شيخ العشيره عمي، اسمر يا شب المهيوب', seconds: 366.2, cuts: [0, 186.5] },
  { name: 'Shifta Titmasha', by: 'Aziz Sadek Hadid', ar: 'شفتا تتمشى، ميمي، نورا', seconds: 912.7, cuts: [0, 222.6, 455.2, 693.1] },
  { name: 'Fünftes Lied', seconds: 458.8, cuts: [0, 240.1] },
].map((song, s) => ({
  ...song,
  id: `spezial-${s + 1}`,
  parts: song.cuts.map((from, i) => ({
    id: `spezial-${s + 1}-${i + 1}`, title: `${song.name}, Teil ${i + 1}`, name: `Teil ${i + 1}`, from, to: song.cuts[i + 1] ?? song.seconds + LONG,
  })),
}));

export const PARTS = SPECIAL.flatMap(({ parts }) => parts);

/** Welches der Lieder so lang ist. */
export const songOf = (seconds) => SPECIAL.find((song) => Math.abs(song.seconds - seconds) <= LONG);
