// MP3 zerschneiden, ohne es zu entpacken: Eine Viertelstunde Musik belegt entpackt über 300 MB, das ist am Handy zu viel.
const KBITS = { // je Fassung (Bits 19 und 20 des Kopfes), nach der Nummer im Kopf
  3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
KBITS[0] = KBITS[2];
const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

/** Der Rahmen an Stelle at: { bytes, seconds }; undefined, wenn dort keiner beginnt. */
function frameAt(data, at) {
  if (at + 4 > data.length || data[at] !== 0xff || (data[at + 1] & 0xe6) !== 0xe2) return undefined; // nur Layer 3
  const edition = (data[at + 1] >> 3) & 3;
  const kbit = KBITS[edition]?.[data[at + 2] >> 4];
  const rate = RATES[edition]?.[(data[at + 2] >> 2) & 3];
  if (!kbit || !rate) return undefined;
  const samples = edition === 3 ? 1152 : 576;
  return { bytes: Math.floor((samples / 8) * kbit * 1000 / rate) + ((data[at + 2] >> 1) & 1), seconds: samples / rate };
}

/** Der erste Rahmen kann statt Ton ein Verzeichnis der ganzen Datei tragen. In einem Teilstück wäre es falsch. */
const isIndex = (data, at, bytes) => /Xing|Info|VBRI/.test(String.fromCharCode(...data.subarray(at, at + Math.min(bytes, 64))));

/** Zerlegt eine MP3-Datei: { seconds, cut(from, to) }, cut liefert den Ausschnitt in Sekunden als eigene MP3-Datei. undefined, wenn es keine ist. */
export function readMp3(data) {
  const starts = [];
  let length = 0;
  let at = String.fromCharCode(...data.subarray(0, 3)) === 'ID3' // Titel und Bild davor überspringen
    ? 10 + ((data[6] << 21) | (data[7] << 14) | (data[8] << 7) | data[9]) : 0;
  while (at + 4 <= data.length) {
    const frame = frameAt(data, at);
    const next = at + (frame?.bytes ?? 0);
    if (!frame || (next + 4 <= data.length && !frameAt(data, next) && !starts.length)) { at += 1; continue; } // noch kein Ton oder Zufallstreffer
    if (starts.length || !isIndex(data, at, frame.bytes)) starts.push(at);
    length = frame.seconds;
    at = next;
  }
  if (!starts.length) return undefined;
  const place = (seconds) => starts[Math.max(0, Math.round(seconds / length))] ?? data.length;
  return { seconds: starts.length * length, cut: (from, to) => data.slice(place(from), place(to)).buffer };
}
