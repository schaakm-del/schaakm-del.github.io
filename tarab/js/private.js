// Manuels private Lieder: In privat/ liegen sie verschlüsselt (AES-GCM), der Schlüssel steht nur in seinem Link. Ohne ihn sind die
// Dateien wertlos, obwohl jeder sie abrufen kann. Aufbau einer Datei: 12 Byte Startwert, dann der verschlüsselte Inhalt.
import { loadJson, saveJson } from './storage.js';

const CODE_KEY = 'tarab.spezial.v1';
const PROBE = 'spezial-1-1.json'; // klein, zeigt, ob ein Schlüssel passt

export const myCode = () => loadJson(CODE_KEY, '', (code) => typeof code === 'string');

/** Inhalt einer privaten Datei als ArrayBuffer. Der Fehler heißt OperationError, wenn der Schlüssel nicht passt. */
export async function getPrivate(file, { code = myCode(), signal } = {}) {
  const raw = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const response = await fetch(`privat/${file}.bin`, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${file}`);
  const data = await response.arrayBuffer();
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12));
}

/** Merkt sich den Schlüssel aus einem Link oder einer Eingabe. Ergebnis: false, wenn er nicht passt. */
export async function unlock(text) {
  const [, code] = /(?:#spezial=|^)([\w-]{22})$/.exec(text.trim()) ?? []; // 16 Byte
  if (!code) return false;
  try {
    await getPrivate(PROBE, { code });
  } catch (error) {
    if (error.name === 'OperationError') return false;
    throw error;
  }
  return saveJson(CODE_KEY, code);
}
