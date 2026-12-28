// Die Lieder von „Manuel Spezial“ liegen verschlüsselt (AES-GCM) in privat/. Geheim ist der Schlüssel nicht: Wer die App öffnet, kann
// sie hören. Nur einzeln aufgerufen lassen sich die Dateien nicht abspielen. Aufbau: 12 Byte Startwert, dann der Inhalt.
const KEY = '-QmKoTfbz_O10iYhEasEZw';

/** Inhalt einer Datei aus privat/ als ArrayBuffer. */
export async function getPrivate(file, signal) {
  const raw = Uint8Array.from(atob(KEY.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const response = await fetch(`privat/${file}.bin`, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${file}`);
  const data = await response.arrayBuffer();
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12));
}
