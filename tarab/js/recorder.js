// Mikrofon: Erlaubnis, Aufnahme als Rohsignal und Freigabe.
// AudioWorklet statt MediaRecorder: Jede Probe trägt die Zeit derselben Audio-Uhr wie der Beat, und es gibt keine
// Umwandlung in AAC oder Opus mit unbekanntem Vorlauf. Das iPhone kann es seit iOS 14.5, MediaRecorder seit 14.3.

const FALLBACK_INPUT = 0.02; // Sekunden vom Mikrofon in die App, falls der Browser nichts meldet
const STREAM_BUFFER = 0.01; // so lange hält der Browser das Signal vor der Audio-Uhr zurück
const READY_TIMEOUT = 4000;
const apple = /iPhone|iPad|iPod/.test(globalThis.navigator?.userAgent ?? '') || (globalThis.navigator?.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const PROBLEMS = {
  insecure: 'Das Mikrofon geht nur über die sichere Adresse. Öffne die Seite neu mit https:// am Anfang.',
  unsupported: 'Dieser Browser gibt das Mikrofon nicht frei. Öffne die Seite direkt in Safari oder Chrome, nicht in einer anderen App.',
  old: 'Dieser Browser ist zu alt zum Aufnehmen. Aktualisiere dein Handy oder öffne die Seite in einem neueren Browser.',
  denied: apple
    ? 'Das Mikrofon ist gesperrt. Tippe in Safari links in der Adressleiste auf das Seitenmenü, dann Website-Einstellungen, Mikrofon, Erlauben. Danach nochmal tippen.'
    : 'Das Mikrofon ist gesperrt. Tippe neben der Adresse auf das Symbol, dann Berechtigungen, Mikrofon, Zulassen. Danach nochmal tippen.',
  missing: 'Kein Mikrofon gefunden. Stecke Kopfhörer mit Mikrofon an und tippe nochmal.',
  busy: 'Das Mikrofon ist gerade belegt, zum Beispiel durch einen Anruf. Beende ihn und tippe nochmal.',
  hidden: 'Die App war im Hintergrund, deshalb blieb das Mikrofon aus. Tippe nochmal.',
  unknown: 'Das Mikrofon hat nicht geantwortet. Lade die Seite neu und versuch es nochmal.',
};
const BY_NAME = {
  NotAllowedError: 'denied', SecurityError: 'denied', NotFoundError: 'missing', OverconstrainedError: 'missing',
  NotReadableError: 'busy', AbortError: 'busy', InvalidStateError: 'busy',
};

/** Verständliche Meldung samt Lösung zu einem Fehler beim Öffnen des Mikrofons. */
export const micProblem = (error) => PROBLEMS[error?.problem ?? BY_NAME[error?.name] ?? 'unknown'];

const problem = (key) => Object.assign(new Error(PROBLEMS[key]), { problem: key });

/**
 * Mit Kopfhörern alles aus: Echounterdrückung schaltet das Handy in den Telefonklang, Rauschfilter halten lange Töne
 * für Rauschen, und die Pegelautomatik pumpt. Ohne Kopfhörer muss die Echounterdrückung an sein, sonst nimmt das
 * Mikrofon den Beat aus dem Lautsprecher lauter auf als die Stimme.
 */
export const micConstraints = (headphones) => ({
  audio: { echoCancellation: !headphones, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
});

let openMics = 0; // Beim schnellen Neustart überlappen sich zwei; erst das letzte gibt den Ton wieder frei

function setSession(type) {
  try {
    if (navigator.audioSession) navigator.audioSession.type = type; // iPhone: sonst bleibt das Mikrofon stumm bzw. der Ton leise
  } catch (error) {
    console.warn('Audio-Sitzung nicht umgestellt:', error);
  }
}

/** Fügt die Pakete lückenlos nach ihrer Zeit zusammen; Aussetzer bleiben als Stille stehen, damit der Takt stimmt. */
export function joinPackets(packets) {
  if (!packets.length) return new Float32Array(0);
  const first = packets[0].frame;
  const last = packets.at(-1);
  const samples = new Float32Array(last.frame - first + last.samples.length);
  for (const packet of packets) samples.set(packet.samples, packet.frame - first);
  return samples;
}

/**
 * Öffnet das Mikrofon und nimmt sofort auf. onLevel meldet den Pegel (0..1), onLost, dass es weggenommen wurde.
 * Ergebnis: { source, release(), stop() -> { samples, rate, start, latency } } mit start in Sekunden der Audio-Uhr.
 */
export async function openMic(ctx, { headphones, onLevel = () => {}, onLost = () => {} }) {
  if (!globalThis.isSecureContext) throw problem('insecure');
  if (!navigator.mediaDevices?.getUserMedia) throw problem('unsupported');
  if (!ctx.audioWorklet) throw problem('old');

  openMics += 1;
  setSession('play-and-record');
  let stream;
  let source;
  let node;
  let closed = false;
  let timer;
  const watch = new AbortController();
  function release() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    watch.abort();
    stream?.getTracks().forEach((track) => track.stop());
    source?.disconnect();
    node?.disconnect();
    openMics -= 1;
    if (!openMics) setSession('playback');
    if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => { /* gelingt beim nächsten Tippen */ });
  }

  try {
    const loaded = ctx.audioWorklet.addModule(new URL('./recorder-worklet.js', import.meta.url)).catch(() => { throw problem('unknown'); });
    loaded.catch(() => { /* wird unten abgewartet */ });
    stream = await navigator.mediaDevices.getUserMedia(micConstraints(headphones));
    // Ab hier ist das Mikrofon offen. Hängt etwas (kein Netz, Anruf) oder ist die App nicht zu sehen, muss es wieder zugehen
    const giveUp = new Promise((_, reject) => {
      timer = setTimeout(() => reject(problem('unknown')), READY_TIMEOUT);
      const check = () => { if (document.hidden) reject(problem('hidden')); };
      document.addEventListener('visibilitychange', check, watch);
      check();
    });
    giveUp.catch(() => { /* zählt nur, solange unten gewartet wird */ });
    await Promise.race([giveUp, loaded]);
    await Promise.race([giveUp, ctx.resume()]);
    const [track] = stream.getAudioTracks();
    source = ctx.createMediaStreamSource(stream);
    node = new AudioWorkletNode(ctx, 'tarab-recorder', { outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit' });
    const packets = [];
    const latencies = [];
    let finished;
    const done = new Promise((resolve) => { finished = resolve; });
    await Promise.race([giveUp, new Promise((resolve) => {
      node.port.onmessage = ({ data }) => {
        if (data.done) { finished(); return; }
        clearTimeout(timer);
        packets.push(data);
        latencies.push(ctx.outputLatency || ctx.baseLatency || 0);
        onLevel(data.samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0));
        resolve();
      };
      source.connect(node);
      node.connect(ctx.destination); // gibt nur Stille aus; ohne Ausgang rechnen manche Browser den Knoten nicht
    })]);

    // Anruf, andere App, abgezogene Kopfhörer oder App im Hintergrund
    const lost = () => { if (!closed) onLost(); };
    track.addEventListener('ended', lost, watch);
    track.addEventListener('mute', () => setTimeout(() => { if (track.muted) lost(); }, 600), watch);
    document.addEventListener('visibilitychange', () => { if (document.hidden) lost(); }, watch);
    ctx.addEventListener('statechange', () => { if (ctx.state !== 'running') lost(); }, watch);

    return {
      source,
      release,
      async stop() {
        node.port.postMessage('stop');
        await Promise.race([done, new Promise((resolve) => setTimeout(resolve, 250))]); // bei einem Anruf antwortet niemand mehr
        const input = track.getSettings?.().latency || FALLBACK_INPUT;
        release();
        const output = latencies.sort((a, b) => a - b)[latencies.length >> 1] ?? 0;
        return { samples: joinPackets(packets), rate: ctx.sampleRate, start: packets[0].frame / ctx.sampleRate, latency: output + input + STREAM_BUFFER };
      },
    };
  } catch (error) {
    release();
    throw error;
  }
}
