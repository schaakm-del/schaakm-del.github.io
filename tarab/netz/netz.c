// Rechnet das Tonhöhennetz SwiftF0 (Lars Nieradzik, MIT) mit SIMD und nennt dazu die stärksten Teiltöne. Übersetzt mit:
//   zig cc -target wasm32-freestanding -O3 -msimd128 -nostdlib -Wl,--no-entry -Wl,--export-dynamic -Wl,--strip-all -Wl,-z,stack-size=65536 -o netz-2.wasm netz.c
#include <wasm_simd128.h>

#define EXPORT __attribute__((visibility("default")))
#define IMPORT(name) __attribute__((import_module("mathe"), import_name(name)))
IMPORT("cos") double cosinus(double);
IMPORT("log") double logarithmus(double);

/* ---------- Speicher: wächst nur, denn alles lebt so lange wie das Netz ---------- */
extern unsigned char __heap_base;
static unsigned long top;

EXPORT void *reserve(unsigned long bytes) {
  if (!top) top = (unsigned long)&__heap_base;
  unsigned long start = (top + 15) & ~15ul;
  top = start + bytes;
  long missing = (long)top - (long)(__builtin_wasm_memory_size(0) << 16);
  if (missing > 0 && __builtin_wasm_memory_grow(0, (missing + 65535) >> 16) == (unsigned long)-1) __builtin_trap();
  return (void *)start; // frischer Speicher ist null
}

/* ---------- Spektrum ---------- */
#define LONGEST 2048
static float cosines[LONGEST]; // cos(2 pi i / LONGEST)

static void fft(float *re, float *im, int size) {
  for (int i = 1, j = 0; i < size; i++) {
    int bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      float a = re[i], b = im[i];
      re[i] = re[j]; im[i] = im[j]; re[j] = a; im[j] = b;
    }
  }
  for (int half = 1; half < size; half *= 2) {
    int stride = LONGEST / (2 * half);
    for (int k = 0; k < half; k++) {
      float wr = cosines[k * stride];
      float wi = cosines[(k * stride + LONGEST / 4) % LONGEST]; // -sin
      for (int a = k; a < size; a += 2 * half) {
        int b = a + half;
        float xr = re[b] * wr - im[b] * wi;
        float xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr; im[b] = im[a] - xi;
        re[a] += xr; im[a] += xi;
      }
    }
  }
}

/* ---------- Tonhöhennetz ---------- */
#define HOP 256
#define BANDS 128
#define WIDTH 12 // Kanäle je Band
#define EDGE 54 // so weit greift die weiteste Faltung über den Rand
#define ROW ((BANDS + 2 * EDGE) * WIDTH) // Werte je Zeitfenster
#define STEPS 95 // Tonhöhen am Ausgang
#define PARTIALS 24 // stärkste Teiltöne je Zeitfenster
#define VALUES (STEPS + 1 + 2 * PARTIALS)
#define CONTEXT 7 // Zeitfenster, die ein Ergebnis nach beiden Seiten braucht

static const struct { int size, entries; } SPECTRA[3] = { { 1024, 1032 }, { 2048, 2036 }, { 512, 539 } };
static float *weights, *layers[3];
static int capacity;

/** Einmal vor allem anderen: legt Platz für die Gewichte und für Stücke bis frames Zeitfenster an. */
EXPORT float *prepare(int count, int frames) {
  for (int i = 0; i < LONGEST; i++) cosines[i] = (float)cosinus(6.283185307179586 * i / LONGEST);
  capacity = frames;
  for (int i = 0; i < 3; i++) layers[i] = (float *)reserve((frames + 2) * ROW * sizeof(float)) + ROW + EDGE * WIDTH;
  return weights = reserve(count * sizeof(float));
}

/** in[Zeit][Band][from] -> out[Zeit][Band][WIDTH]; high x wide = Faltung über Bänder und Zeit, gap = Abstand der Bänder. */
static const float *convolve(const float *in, float *out, const float *w, int frames, int bands, int from, int high, int wide, int gap) {
  const float *bias = w + wide * high * from * WIDTH;
  const float *start = in - (wide / 2) * ROW - (high / 2) * gap * from;
  for (int t = 0; t < frames; t++) {
    for (int f = 0; f < bands; f += 4) {
      v128_t s[4][3];
      for (int p = 0; p < 4; p++) for (int v = 0; v < 3; v++) s[p][v] = wasm_v128_load(bias + 4 * v);
      const float *k = w;
      for (int a = 0; a < wide; a++) {
        for (int b = 0; b < high; b++) {
          const float *x = start + (t + a) * ROW + (f + b * gap) * from;
          for (int c = 0; c < from; c++, k += WIDTH, x++) {
            v128_t k0 = wasm_v128_load(k), k1 = wasm_v128_load(k + 4), k2 = wasm_v128_load(k + 8);
#define ADD(p) { v128_t v = wasm_v128_load32_splat(x + p * from); \
              s[p][0] = wasm_f32x4_add(s[p][0], wasm_f32x4_mul(v, k0)); \
              s[p][1] = wasm_f32x4_add(s[p][1], wasm_f32x4_mul(v, k1)); \
              s[p][2] = wasm_f32x4_add(s[p][2], wasm_f32x4_mul(v, k2)); }
            ADD(0) ADD(1) ADD(2) ADD(3)
          }
        }
      }
      for (int p = 0; p < 4; p++) for (int v = 0; v < 3; v++) wasm_v128_store(out + t * ROW + (f + p) * WIDTH + 4 * v, s[p][v]);
    }
  }
  return bias + WIDTH;
}

/** x = max(0, x + add) */
static void rectify(float *x, const float *add, int frames) {
  const v128_t zero = wasm_f32x4_splat(0);
  for (int t = 0; t < frames; t++) {
    for (int i = t * ROW; i < t * ROW + BANDS * WIDTH; i += 4) {
      v128_t v = wasm_v128_load(x + i);
      if (add) v = wasm_f32x4_add(v, wasm_v128_load(add + i));
      wasm_v128_store(x + i, wasm_f32x4_max(v, zero));
    }
  }
}

/** Die stärksten Spitzen eines Spektrums der Länge LONGEST als Paare aus Lage (in Bins) und Stärke, der Rest ist 0. */
static void partials(const float *re, const float *im, float *out) {
  static float power[LONGEST / 2];
  for (int i = 0; i < 2 * PARTIALS; i++) out[i] = 0;
  for (int i = 9; i < 706; i++) power[i] = __builtin_sqrtf(re[i] * re[i] + im[i] * im[i]);
  for (int i = 10; i < 705; i++) { // 78 bis 5500 Hz
    if (power[i] <= power[i - 1] || power[i] < power[i + 1] || power[i] < 1e-3f) continue;
    float level = __builtin_sqrtf(power[i]);
    int at = PARTIALS;
    while (at > 0 && out[2 * at - 1] < level) at--;
    if (at == PARTIALS) continue;
    __builtin_memmove(out + 2 * at + 2, out + 2 * at, (PARTIALS - 1 - at) * 2 * sizeof(float));
    double a = logarithmus(power[i - 1] + 1e-9), b = logarithmus(power[i]), c = logarithmus(power[i + 1] + 1e-9);
    double bend = a - 2 * b + c;
    out[2 * at] = (float)(i + (bend ? 0.5 * (a - c) / bend : 0));
    out[2 * at + 1] = level;
  }
}

/** Drei Spektren eines Zeitfensters auf 128 Bänder, logarithmisch, dazu die Teiltöne nach tops. Ergebnis: Mittelwert aller Bänder. */
static float hear(const float *sound, int length, int center, float *out, float *tops) {
  static float re[LONGEST], im[LONGEST], band[BANDS];
  const float *w = weights;
  double sum = 0;
  for (int s = 0; s < 3; s++) {
    int size = SPECTRA[s].size, entries = SPECTRA[s].entries;
    for (int i = 0, at = center - size / 2; i < size; i++, at++) {
      re[i] = at < 0 || at >= length ? 0 : sound[at] * w[i];
      im[i] = 0;
    }
    fft(re, im, size);
    if (size == LONGEST && tops) partials(re, im, tops);
    const float *bin = w + size, *target = bin + entries, *share = target + entries;
    for (int b = 0; b < BANDS; b++) band[b] = 0;
    for (int e = 0; e < entries; e++) {
      int b = (int)bin[e];
      band[(int)target[e]] += share[e] * __builtin_sqrtf(re[b] * re[b] + im[b] * im[b]);
    }
    for (int b = 0; b < BANDS; b++) sum += out[b * 3 + s] = (float)logarithmus(band[b] + 1e-8);
    w = share + entries;
  }
  return (float)(sum / (3 * BANDS));
}

/**
 * sound: Ton mit 16 kHz, first und count: Zeitfenster zu je 256 Proben, höchstens capacity - 14.
 * out bekommt je Zeitfenster 95 Tonhöhen (Logit), einen Wert, ob überhaupt ein Ton klingt (Logit), und 24 Teiltöne
 * (Lage in Bins zu 7,8125 Hz, Stärke).
 */
EXPORT void pitches(const float *sound, int length, int first, int count, float *out) {
  int total = (length + HOP - 1) / HOP;
  int lead = first < CONTEXT ? first : CONTEXT;
  int frames = lead + count + CONTEXT;
  if (frames > total - first + lead) frames = total - first + lead;
  float *a = layers[0], *b = layers[1], *c = layers[2];
  static float level[4096];

  // Zeile vor und nach dem Stück ist Stille
  for (int i = 0; i < 3; i++) {
    __builtin_memset(layers[i] - ROW - EDGE * WIDTH, 0, (frames + 2) * ROW * sizeof(float));
  }
  const float *w = weights;
  for (int s = 0; s < 3; s++) w += SPECTRA[s].size + 3 * SPECTRA[s].entries;
  for (int t = 0; t < frames; t++) {
    float *tops = t < lead || t >= lead + count ? 0 : out + (t - lead) * VALUES + STEPS + 1;
    level[t] = hear(sound, length, (first - lead + t) * HOP, b + t * ROW, tops);
  }
  w = convolve(b, a, w, frames, BANDS, 3, 3, 3, 1);
  rectify(a, 0, frames);
  // die drei Kanäle des Eingangs lagen dichter: Rand wieder leeren
  for (int t = 0; t < frames; t++) __builtin_memset(b + t * ROW, 0, BANDS * WIDTH * sizeof(float));

  static const int BLOCKS[6][3] = { { 7, 3, 1 }, { 7, 1, 17 }, { 5, 1, 27 }, { 3, 1, 40 }, { 3, 1, 48 }, { 7, 3, 2 } };
  for (int i = 0; i < 6; i++) {
    const int *n = BLOCKS[i];
    w = convolve(a, b, w, frames, BANDS, WIDTH, n[0], n[1], n[2]);
    rectify(b, 0, frames);
    w = convolve(b, c, w, frames, BANDS, WIDTH, n[0], n[1], n[2]);
    rectify(a, c, frames);
  }

  // Kopf: vier Kanäle, daraus Tonhöhen und Stimmhaftigkeit
  const float *mix = w, *mixBias = w + 3 * 3 * WIDTH * 4;
  const float *peak = mixBias + 4, *peakBias = peak + 5 * 4 * 4;
  const float *score = peakBias + 4, *scoreBias = score + 4;
  const float *look = scoreBias + 1, *lookBias = look + 3 * 5 * 16;
  const float *final = lookBias + 16;
  static float heads[4096][5];
  for (int t = 0; t < frames; t++) {
    float h[STEPS + 4][4]; // zwei leere Bänder an beiden Enden
    __builtin_memset(h, 0, sizeof h);
    for (int f = 0; f < STEPS; f++) {
      v128_t s = wasm_v128_load(mixBias);
      const float *k = mix;
      for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
        const float *x = a + (t + i) * ROW + (f + j) * WIDTH;
        for (int n = 0; n < WIDTH; n++, k += 4) s = wasm_f32x4_add(s, wasm_f32x4_mul(wasm_f32x4_splat(x[n]), wasm_v128_load(k)));
      }
      wasm_v128_store(h[f + 2], wasm_f32x4_max(s, wasm_f32x4_splat(0)));
    }
    v128_t most = wasm_f32x4_splat(-1e30f);
    for (int f = 0; f < STEPS; f++) {
      v128_t s = wasm_v128_load(peakBias);
      const float *k = peak;
      for (int j = 0; j < 5; j++) for (int n = 0; n < 4; n++, k += 4) s = wasm_f32x4_add(s, wasm_f32x4_mul(wasm_f32x4_splat(h[f + j][n]), wasm_v128_load(k)));
      most = wasm_f32x4_max(most, s);
    }
    wasm_v128_store(heads[t], most);
    heads[t][4] = level[t];
    if (t < lead || t >= lead + count) continue;
    for (int f = 0; f < STEPS; f++) {
      const float *x = h[f + 2];
      out[(t - lead) * VALUES + f] = scoreBias[0] + x[0] * score[0] + x[1] * score[1] + x[2] * score[2] + x[3] * score[3];
    }
  }
  for (int t = lead; t < lead + count && t < frames; t++) {
    float sum = final[16];
    for (int o = 0; o < 16; o++) {
      float s = lookBias[o];
      for (int i = 0; i < 3; i++) {
        int at = t + i - 1;
        if (at < 0 || at >= frames) continue;
        for (int n = 0; n < 5; n++) s += heads[at][n] * look[(i * 5 + n) * 16 + o];
      }
      if (s > 0) sum += s * final[o];
    }
    out[(t - lead) * VALUES + STEPS] = sum;
  }
}
