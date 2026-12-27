// Läuft im Audio-Takt neben der App: sammelt das Mikrofonsignal verlustfrei und meldet zu jedem Paket seine genaue Stelle.
const PACKET = 2048;

class TarabRecorder extends AudioWorkletProcessor {
  #packet = new Float32Array(PACKET);
  #filled = 0;
  #frame = 0; // Stelle der ersten Probe im Paket
  #active = true;

  constructor() {
    super();
    this.port.onmessage = () => {
      this.#send();
      this.#active = false;
      this.port.postMessage({ done: true });
    };
  }

  #send() {
    if (!this.#filled) return;
    const samples = this.#packet.slice(0, this.#filled);
    this.port.postMessage({ frame: this.#frame, samples }, [samples.buffer]);
    this.#filled = 0;
  }

  process([input]) {
    if (!this.#active) return false;
    const samples = input[0];
    if (!samples) return true; // Mikrofon liefert noch nichts
    if (this.#filled && this.#frame + this.#filled !== currentFrame) this.#send(); // Aussetzer: neues Paket an der richtigen Stelle
    if (!this.#filled) this.#frame = currentFrame;
    this.#packet.set(samples, this.#filled);
    this.#filled += samples.length;
    if (this.#filled + samples.length > PACKET) this.#send();
    return true;
  }
}

registerProcessor('tarab-recorder', TarabRecorder);
