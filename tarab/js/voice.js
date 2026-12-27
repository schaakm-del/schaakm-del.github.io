// Stimme: Bühnenklang (Echo, Hall) für die Engine und die Rechnungen rund um eine Aufnahme.
// Gespeichert wird immer die trockene Stimme; Effekte entstehen erst beim Abspielen und bleiben deshalb änderbar.
import { isName, isOwnId, within } from './storage.js';

// echo = Vorgabe des Reglers (0..1), beats = Echopause in Schlägen, feedback = Rückkopplung bei der Vorgabe 0,5, hall = Anteil des Halls
export const VOICE_FX = {
  stage: { name: 'Bühne', ar: 'مسرح', echo: 0.5, beats: 0.5, feedback: 0.33, hall: 0.28, space: 'saal' },
  mawwal: { name: 'Mawwal', ar: 'موال', echo: 0.5, beats: 1, feedback: 0.45, hall: 0.45, space: 'kuppel' },
  dry: { name: 'Trocken', ar: 'جاف', echo: 0, beats: 0.5, feedback: 0.33, hall: 0, space: null },
};

const SPACES = {
  saal: { seconds: 1.7, predelay: 0.03 },
  kuppel: { seconds: 2.9, predelay: 0.05 },
};
const ECHO_SHARE = 0.45; // Anteil des Echos bei voll aufgedrehtem Regler
const ECHO_BAND = [300, 3500]; // Hz; Echo steht hinter der Stimme
const FREE_BEAT = 0.6; // Sekunden je Schlag ohne Beat (100 bpm)
const DRIVE = 1.4; // leichte Sättigung
const VOICE_LEVEL = 0.19; // mittlere Lautstärke, auf die jede Aufnahme vor dem Kompressor gebracht wird
const MIX = 0.72; // Stimme steht damit gut hörbar vor Beat und Instrumenten, ohne sie zu erdrücken
const COMPRESSOR_DELAY = 0.006; // so weit schaut der Kompressor voraus
const SILENT = 0.004; // leiser als das: das Mikrofon hat nichts gehört
const MAX_GAIN = 24; // höchste Verstärkung einer leisen Aufnahme

const fxOf = (settings) => VOICE_FX[settings.fx] ?? VOICE_FX.dry;

/** Echopause in Sekunden, im Takt des Beats. beat = Sekunden je Schlag, 0 = ohne Beat. */
export const echoTime = ({ fx, beat }) => fxOf({ fx }).beats * (beat > 0 ? beat : FREE_BEAT);

const feedbackOf = ({ fx, echo }) => fxOf({ fx }).feedback * (0.6 + 0.8 * echo);

/** So lange klingen Echo und Hall nach dem letzten Ton hörbar weiter. */
export function voiceTail(settings) {
  const space = SPACES[fxOf(settings).space];
  const repeats = settings.echo > 0 ? 1 + Math.log(0.05) / Math.log(feedbackOf(settings)) : 0; // bis auf ein Zwanzigstel
  return round(Math.max(repeats * echoTime(settings), space ? space.seconds * 0.7 : 0.1));
}

/** Lage im Song. at = gemessener Beginn, shift = Feinverschiebung von Hand; was vor dem Songanfang läge, wird übersprungen. */
export function placeVoice({ at, shift = 0, length }) {
  const start = at + shift;
  const skip = Math.max(0, -start);
  return { t: round(Math.max(0, start)), skip: round(skip), dur: round(Math.max(0.05, length - skip)) };
}

const round = (n) => Math.round(n * 1e4) / 1e4;

/** Schneidet Stille am Anfang und Ende weg und misst die Lautstärke. from = frühestens verwendete Probe. */
export function measureTake(samples, rate, from = 0) {
  const size = Math.round(rate * 0.02);
  const levels = [];
  for (let i = from; i < samples.length; i += size) {
    const end = Math.min(samples.length, i + size);
    let sum = 0;
    for (let k = i; k < end; k++) sum += samples[k] * samples[k];
    levels.push(Math.sqrt(sum / (end - i)));
  }
  const loudest = levels.reduce((max, v) => Math.max(max, v), 0);
  if (loudest < SILENT) return null;
  const heard = (v) => v > Math.max(SILENT / 2, loudest * 0.03);
  const pre = Math.round(0.2 / 0.02); // Luft holen gehört dazu
  const start = from + Math.max(0, levels.findIndex(heard) - pre) * size;
  const end = Math.min(samples.length, from + (levels.findLastIndex(heard) + 1 + pre) * size);
  // Lautstärke nur aus den gesungenen Stellen, Pausen zählen nicht mit
  const sung = levels.filter((v) => v > loudest * 0.15);
  const level = Math.sqrt(sung.reduce((sum, v) => sum + v * v, 0) / sung.length);
  return { start, end, gain: round(Math.min(MAX_GAIN, Math.max(0.3, VOICE_LEVEL / level))) };
}

/** Hüllkurve für die Übersicht im Studio: eine Ziffer (0..9) je Abschnitt. */
export function voiceShape(samples, parts = 120) {
  const peaks = Array.from({ length: parts }, (_, p) => {
    const end = Math.floor(((p + 1) * samples.length) / parts);
    let peak = 0;
    for (let i = Math.floor((p * samples.length) / parts); i < end; i++) peak = Math.max(peak, Math.abs(samples[i]));
    return peak;
  });
  const top = Math.max(...peaks) || 1;
  return peaks.map((v) => Math.round((v / top) * 9)).join('');
}

/** Prüft ein gespeichertes Gesangsereignis; longest = größte Zeitangabe in Sekunden. */
export function isVoiceEvent(e, longest) {
  return isOwnId(e.id) && isName(e.fx) && [e.dur, e.skip, e.at, e.length].every((n) => within(n, 0, longest))
    && within(e.gain, 0, MAX_GAIN) && within(e.echo, 0, 1) && within(e.beat, 0, 3) && /^\d{0,999}$/.test(e.shape);
}

/** Dichter Nachhall mit weichem Beginn; fester Zufall, damit Export und App denselben Raum haben. */
function createSpace(ctx, { seconds }) {
  const rate = ctx.sampleRate;
  const length = Math.round(seconds * rate);
  const impulse = ctx.createBuffer(2, length, rate);
  let seed = 19480513;
  for (let c = 0; c < 2; c++) {
    const data = impulse.getChannelData(c);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const cutoff = 1100 + 5200 * Math.exp(-t * 2.2); // nach hinten dumpfer
      low += (1 - Math.exp((-2 * Math.PI * cutoff) / rate)) * (seed / 2 ** 31 - 1 - low);
      data[i] = low * Math.min(1, t / 0.02) * Math.exp((-6.9 * t) / seconds) * Math.min(1, (seconds - t) / 0.2);
    }
  }
  return impulse;
}

function gainNode(ctx, value, target) {
  const created = ctx.createGain();
  created.gain.value = value;
  created.connect(target);
  return created;
}

function filterNode(ctx, type, frequency, target, gain = 0, Q = 0.7) {
  const created = ctx.createBiquadFilter();
  Object.assign(created, { type });
  created.frequency.value = frequency;
  created.gain.value = gain;
  created.Q.value = Q;
  created.connect(target);
  return created;
}

/** Leichte Sättigung: macht die Stimme dichter, leise Stellen bleiben unverändert. */
function saturation(ctx, target) {
  const shaper = ctx.createWaveShaper();
  shaper.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((i / 1024 - 1) * DRIVE) / DRIVE);
  shaper.connect(target);
  return shaper;
}

/** Kanalzug für eine Stimme: Klangformung, Kompressor, Echo und Hall. out = gemeinsamer Bus der Engine. */
export class VoiceChannel {
  #ctx;
  #out;
  #spaces;
  #wet = null;

  constructor(ctx, out, spaces, settings, level = 1) {
    this.#ctx = ctx;
    this.#out = out;
    this.#spaces = spaces; // Nachhall, je Engine nur einmal gerechnet
    this.level = gainNode(ctx, level * MIX, out);
    const presence = filterNode(ctx, 'peaking', 3000, saturation(ctx, this.level), 3, 0.8);
    const press = ctx.createDynamicsCompressor();
    for (const [key, value] of Object.entries({ threshold: -20, knee: 10, ratio: 4, attack: 0.004, release: 0.16 })) press[key].value = value;
    press.connect(presence);
    this.input = filterNode(ctx, 'highpass', 120, press); // Griffgeräusche und Poltern weg
    this.change(settings);
  }

  setLevel(level) {
    this.level.gain.setTargetAtTime(level * MIX, this.#ctx.currentTime, 0.02);
  }

  /** Effekt oder Echostärke umstellen, auch während es klingt. */
  change(settings) {
    const wet = this.#buildWet(settings);
    this.#dropWet();
    this.#wet = wet;
  }

  /** Alles schnell leise, auch Echo und Hall. */
  fade() {
    this.setLevel(0);
    this.#wet?.exit.gain.setTargetAtTime(0, this.#ctx.currentTime, 0.04);
  }

  close() {
    this.#dropWet();
    this.level.disconnect();
  }

  #dropWet() {
    const old = this.#wet;
    if (!old) return;
    this.#wet = null;
    this.level.disconnect(old.entry);
    old.exit.gain.setTargetAtTime(0, this.#ctx.currentTime, 0.04);
    setTimeout(() => old.exit.disconnect(), 400);
  }

  #buildWet(settings) {
    const ctx = this.#ctx;
    const { hall, space } = fxOf(settings);
    const entry = ctx.createGain();
    const exit = gainNode(ctx, 1, this.#out);
    if (space) entry.connect(gainNode(ctx, hall, this.#hall(space, exit)));

    const echo = Math.min(1, Math.max(0, settings.echo));
    if (echo > 0) {
      // Zwei Verzögerungen hintereinander: das Echo springt zwischen links und rechts
      const time = echoTime(settings);
      const side = (pan) => {
        const delay = ctx.createDelay(2);
        delay.delayTime.value = time;
        const place = ctx.createStereoPanner?.() ?? ctx.createGain();
        if (place.pan) place.pan.value = pan;
        delay.connect(place);
        place.connect(exit);
        return delay;
      };
      const left = side(-0.45);
      const right = side(0.45);
      const repeat = feedbackOf({ ...settings, echo });
      left.connect(gainNode(ctx, repeat, right));
      right.connect(gainNode(ctx, repeat, left));
      const [low, high] = ECHO_BAND;
      const band = filterNode(ctx, 'highpass', low, filterNode(ctx, 'lowpass', high, left));
      entry.connect(gainNode(ctx, ECHO_SHARE * echo, band));
    }
    this.level.connect(entry);
    return { entry, exit };
  }

  #hall(name, exit) {
    const space = SPACES[name];
    if (!this.#spaces.has(name)) this.#spaces.set(name, createSpace(this.#ctx, space));
    const convolver = this.#ctx.createConvolver();
    convolver.buffer = this.#spaces.get(name);
    convolver.connect(exit);
    const predelay = this.#ctx.createDelay(0.2);
    predelay.delayTime.value = space.predelay;
    predelay.connect(filterNode(this.#ctx, 'highpass', 240, convolver));
    return predelay;
  }
}

/** Spielt eine Aufnahme durch ihren Kanalzug. onEnd kommt, wenn auch der Nachhall vorbei ist. */
export function playVoice(ctx, channel, buffer, event, when, onEnd = () => {}) {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const edge = gainNode(ctx, event.gain, channel.input);
  source.connect(edge);
  const planned = when - COMPRESSOR_DELAY;
  const begin = Math.max(planned, ctx.currentTime);
  const late = begin - planned; // zu spät dran: mitten im Ton einsteigen statt hinterherhinken
  const length = Math.max(0.02, event.dur - late);
  source.start(begin, event.skip + late, length);
  // weiche Kanten, falls mitten im Ton geschnitten wurde
  edge.gain.setValueAtTime(0, begin);
  edge.gain.linearRampToValueAtTime(event.gain, begin + 0.008);
  edge.gain.setValueAtTime(event.gain, begin + Math.max(0.01, length - 0.03));
  edge.gain.linearRampToValueAtTime(0, begin + length);
  const quietAt = begin + length + voiceTail(event) + 1.5;
  let timer;
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    source.disconnect();
    channel.close();
    onEnd();
  };
  const endWhenQuiet = () => {
    if (ctx.currentTime >= quietAt) end();
    else timer = setTimeout(endWhenQuiet, 1000); // auch beim Export nach der Uhr des Songs, nicht nach der Wanduhr
  };
  source.onended = endWhenQuiet;
  return {
    setLevel: (level) => channel.setLevel(level),
    change: (settings) => channel.change(settings),
    stop: () => {
      channel.fade();
      setTimeout(end, 250);
    },
  };
}
