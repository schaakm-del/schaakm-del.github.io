// Liest Standard-MIDI-Dateien (.mid, .kar) und holt die Noten jeder Spur heraus.

const DRUM_CHANNEL = 9;
const MAX_BYTES = 2e6;
const MAX_NOTES = 50000; // mehr passt weder in den Browser-Speicher noch in eine Übung

/** -> { bpm, quarters (Taktlänge in Vierteln), tracks: [{ name, notes: [{ beat, midi, beats }] }] }; wirft bei ungültigen Dateien einen verständlichen Fehler. */
export function parseMidi(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes.length > MAX_BYTES) throw new Error('Die Datei ist zu groß für eine MIDI-Datei.');
  const view = new DataView(buffer);
  const tag = (at) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 14 || tag(0) !== 'MThd') throw new Error('Das ist keine MIDI-Datei.');
  const division = view.getUint16(12);
  if (!division || division & 0x8000) throw new Error('Diese Art MIDI-Datei wird nicht unterstützt.');

  let bpm = 0;
  let quarters = 0;
  const tracks = [];
  for (let at = 8 + view.getUint32(4); at + 8 <= bytes.length;) {
    const length = view.getUint32(at + 4);
    if (tag(at) === 'MTrk') {
      const track = readTrack(bytes.subarray(at + 8, at + 8 + length), division);
      bpm ||= track.bpm;
      quarters ||= track.quarters;
      tracks.push(...track.channels);
    }
    at += 8 + length;
  }
  if (!tracks.length) throw new Error('In der Datei sind keine Noten.');
  if (tracks.reduce((sum, t) => sum + t.notes.length, 0) > MAX_NOTES) throw new Error('Die Datei hat zu viele Noten zum Üben.');
  return { bpm: Math.min(200, Math.max(40, Math.round(bpm || 120))), quarters: quarters || 4, tracks };
}

function readTrack(bytes, division) {
  let at = 0;
  let tick = 0;
  let status = 0;
  let name = '';
  let bpm = 0;
  let quarters = 0;
  const channels = new Map(); // Kanal -> { notes, open: Taste -> Note, bend }
  const channel = (id) => {
    if (!channels.has(id)) channels.set(id, { notes: [], open: new Map(), bend: 0 });
    return channels.get(id);
  };
  const varLength = () => {
    let value = 0;
    for (let i = 0; i < 4 && at < bytes.length; i++) {
      const byte = bytes[at++];
      value = (value << 7) | (byte & 0x7f);
      if (!(byte & 0x80)) break;
    }
    return value;
  };
  const close = (ch, key) => {
    const note = ch.open.get(key);
    if (note) note.beats = Math.max(0.05, tick / division - note.beat);
    ch.open.delete(key);
  };

  while (at < bytes.length) {
    tick += varLength();
    if (bytes[at] & 0x80) status = bytes[at++]; // sonst gilt der letzte Befehl weiter
    if (status === 0xff) {
      const type = bytes[at++];
      const length = varLength();
      const data = bytes.subarray(at, at + length);
      at += length;
      if (type === 0x03 && !name) name = new TextDecoder().decode(data).trim().slice(0, 40);
      if (type === 0x51 && !bpm && length === 3) bpm = 6e7 / ((data[0] << 16) | (data[1] << 8) | data[2]);
      if (type === 0x58 && !quarters && length === 4) quarters = data[0] * 4 / 2 ** data[1];
      if (type === 0x2f) break;
      continue;
    }
    if (status >= 0xf0) { at += varLength(); continue; }
    if (!status) throw new Error('Die MIDI-Datei ist beschädigt.');
    const command = status & 0xf0;
    const ch = channel(status & 0x0f);
    const key = bytes[at++] & 0x7f; // in beschädigten Dateien stehen hier auch größere Werte
    const value = command === 0xc0 || command === 0xd0 ? 0 : bytes[at++] & 0x7f;
    if (command === 0x90 && value) {
      close(ch, key);
      // Arabische Keyboards stimmen Vierteltöne über das Tonhöhenrad (üblicher Umfang: zwei Halbtöne)
      const note = { beat: tick / division, midi: Math.min(127, Math.max(0, key + Math.round(ch.bend * 2) / 2)), beats: 0.05 };
      ch.notes.push(note);
      ch.open.set(key, note);
    } else if (command === 0x80 || command === 0x90) {
      close(ch, key);
    } else if (command === 0xe0) {
      ch.bend = (((value << 7) | key) - 8192) / 8192 * 2;
    }
  }
  return {
    bpm,
    quarters,
    channels: [...channels]
      .filter(([id, ch]) => id !== DRUM_CHANNEL && ch.notes.length)
      .map(([, ch]) => ({ name, notes: ch.notes })),
  };
}

/** Wahrscheinlichste Melodiespur: passender Name, sonst die höchste Spur mit genügend Noten. */
export function guessMelody(tracks) {
  const named = tracks.findIndex((t) => /melod|vocal|voice|lead|sing/i.test(t.name));
  if (named >= 0) return named;
  const most = Math.max(...tracks.map((t) => t.notes.length));
  const height = (t) => t.notes.reduce((sum, n) => sum + n.midi, 0) / t.notes.length;
  let best = 0;
  tracks.forEach((t, i) => {
    if (t.notes.length < most / 4) return;
    if (tracks[best].notes.length < most / 4 || height(t) > height(tracks[best])) best = i;
  });
  return best;
}
