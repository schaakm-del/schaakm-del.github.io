// Rechnet die Notensuche neben der Seite her; melody.js startet diesen Worker und beendet ihn wieder.
import { search } from './melody.js';

addEventListener('message', async ({ data: { samples, rate } }) => {
  try {
    postMessage({ found: await search(samples, rate, (share) => postMessage({ share })) });
  } catch (error) {
    postMessage({ error: error.message });
  }
});
