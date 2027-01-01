/**
 * What the mouth is saying, read from the sound alone and as it arrives.
 *
 * Audio is resampled to 16 kHz and cut into 10 ms steps of 24 mel bands. A
 * small recurrent network (`visemeModel.ts`, about 18k weights) turns each
 * pair of steps into the odds of 14 mouth shapes, 50 times a second. It
 * decides `VISEME_LOOKAHEAD` seconds late, because a "b" is only a "b" once
 * its burst is heard. Audio from a live model arrives ahead of playback, so
 * there the wait costs nothing.
 *
 * A live model sends seconds of audio at once. `feed` only queues it, and
 * `work` runs a bounded number of steps, so a burst never holds up a frame.
 * Pure, so it is unit tested.
 */
import { VISEME_MODEL, type VisemeModel } from './visemeModel';

export const VISEMES = [
  'sil',
  'PP',
  'FF',
  'TH',
  'DD',
  'kk',
  'CH',
  'SS',
  'RR',
  'aa',
  'E',
  'ih',
  'oh',
  'ou',
] as const;
export type Viseme = (typeof VISEMES)[number];

const RATE = 16000;
const WINDOW = 512;
const HALF = WINDOW / 2;
const HOP = 160;
const BANDS = 24;
/** Two 10 ms hops make one network step. */
const STEP_SECONDS = (2 * HOP) / RATE;
const FEATURES = 2 * (BANDS + 1);
/** Chunks whose stamps disagree by less than this are one unbroken stream. */
const JITTER = 0.15;
/** Samples this small are silence: -60 dB. */
const QUIET = 0.001;
const SILENCE = Float32Array.from(VISEMES, (v) => (v === 'sil' ? 1 : 0));
/** Frames kept behind the newest read, so a second reader can look back. */
const KEEP = 0.2;

/** Time from a sound being heard to its shape being known. */
export const VISEME_LOOKAHEAD = VISEME_MODEL.lookahead * STEP_SECONDS + (WINDOW / 2 + HOP) / RATE;

export interface VisemeFrame {
  /** Media time of the sound this frame describes. */
  t: number;
  /** Odds of each of `VISEMES`; they sum to 1. */
  odds: Float32Array;
}

export interface VisemeStream {
  /** Mono PCM; `at` is the media time at which this chunk ends. */
  feed(samples: Float32Array, sampleRate: number, at: number): void;
  /** Runs at most `steps` network steps (20 ms of audio each). Returns how many ran. */
  work(steps: number): number;
  /** Frames in time order. Reading at `from` lets everything well before it go. */
  frames(from: number): readonly VisemeFrame[];
  /** Media time up to which frames are known. */
  readyUntil(): number;
  reset(): void;
}

// --- tables ---------------------------------------------------------------

const HANN = new Float32Array(WINDOW);
for (let i = 0; i < WINDOW; i += 1) HANN[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WINDOW);
const COS = new Float32Array(HALF);
const SIN = new Float32Array(HALF);
for (let i = 0; i < HALF; i += 1) {
  COS[i] = Math.cos((2 * Math.PI * i) / WINDOW);
  SIN[i] = Math.sin((2 * Math.PI * i) / WINDOW);
}
const REVERSED = new Uint16Array(HALF);
for (let i = 1; i < HALF; i += 1) REVERSED[i] = (REVERSED[i >> 1] >> 1) | (i & 1 ? HALF >> 1 : 0);

/** Triangular mel bands, 80 Hz to 7.6 kHz, as [first bin, weights]. */
const bands: { first: number; weights: Float32Array }[] = [];
{
  const mel = (hz: number) => 2595 * Math.log10(1 + hz / 700);
  const hz = (m: number) => 700 * (Math.pow(10, m / 2595) - 1);
  const edge = (i: number) =>
    (hz(mel(80) + ((mel(7600) - mel(80)) * i) / (BANDS + 1)) / RATE) * WINDOW;
  for (let b = 0; b < BANDS; b += 1) {
    const [lo, mid, hi] = [edge(b), edge(b + 1), edge(b + 2)];
    const first = Math.ceil(lo);
    const weights: number[] = [];
    for (let k = first; k < hi; k += 1)
      weights.push(Math.max(0, Math.min((k - lo) / (mid - lo), (hi - k) / (hi - mid))));
    bands.push({ first, weights: Float32Array.from(weights) });
  }
}

// --- weights --------------------------------------------------------------

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function bytesOf(base64: string): Int8Array {
  const lookup = new Uint8Array(128);
  for (let i = 0; i < 64; i += 1) lookup[ALPHABET.charCodeAt(i)] = i;
  const length = base64.replace(/=+$/, '').length;
  const out = new Int8Array(Math.floor((length * 3) / 4));
  let bits = 0;
  let have = 0;
  let o = 0;
  for (let i = 0; i < length; i += 1) {
    bits = ((bits << 6) | lookup[base64.charCodeAt(i)]) & 0xffffff;
    have += 6;
    if (have >= 8) {
      have -= 8;
      out[o++] = (bits >> have) & 0xff;
    }
  }
  return out;
}

interface Net {
  hidden: number;
  mean: Float32Array;
  scale: Float32Array;
  inW: Float32Array;
  inB: Float32Array;
  /** GRU, rows in reset, update, candidate order. */
  xW: Float32Array;
  hW: Float32Array;
  gB: Float32Array;
  outW: Float32Array;
  outB: Float32Array;
}

function unpack(model: VisemeModel): Net {
  // Each row was scaled to int8 by its own largest weight.
  const matrix = (m: { data: string; scale: readonly number[] }): Float32Array => {
    const q = bytesOf(m.data);
    const cols = q.length / m.scale.length;
    const out = new Float32Array(q.length);
    for (let i = 0; i < q.length; i += 1) out[i] = q[i] * m.scale[Math.floor(i / cols)];
    return out;
  };
  return {
    hidden: model.hidden,
    mean: Float32Array.from(model.mean),
    scale: Float32Array.from(model.std, (s) => 1 / s),
    inW: matrix(model.inW),
    inB: Float32Array.from(model.inB),
    xW: matrix(model.xW),
    hW: matrix(model.hW),
    gB: Float32Array.from(model.gB),
    outW: matrix(model.outW),
    outB: Float32Array.from(model.outB),
  };
}

let shared: Net | null = null;

// --- stream ---------------------------------------------------------------

const POWER = new Float32Array(HALF + 1);
/** Read as locals: a module-level name costs more per read when interpreted. */
const fft = {
  re: new Float32Array(HALF),
  im: new Float32Array(HALF),
  power: POWER,
  hann: HANN,
  cos: COS,
  sin: SIN,
  reversed: REVERSED,
};

/** Power spectrum of one windowed frame, as a half-length complex FFT. */
function spectrum(x: Float32Array, at: number): void {
  const { re, im, power, hann, cos, sin, reversed } = fft;
  for (let i = 0; i < HALF; i += 1) {
    const r = reversed[i];
    re[i] = x[at + 2 * r] * hann[2 * r];
    im[i] = x[at + 2 * r + 1] * hann[2 * r + 1];
  }
  for (let size = 1; size < HALF; size *= 2) {
    const stride = HALF / size;
    for (let k = 0; k < size; k += 1) {
      const c = cos[k * stride];
      const s = sin[k * stride];
      for (let a = k; a < HALF; a += 2 * size) {
        const b = a + size;
        const tr = re[b] * c + im[b] * s;
        const ti = im[b] * c - re[b] * s;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
  power[0] = (re[0] + im[0]) ** 2;
  power[HALF] = (re[0] - im[0]) ** 2;
  for (let k = 1; k < HALF; k += 1) {
    const j = HALF - k;
    const er = (re[k] + re[j]) / 2;
    const ei = (im[k] - im[j]) / 2;
    const or = (im[k] + im[j]) / 2;
    const oi = (re[j] - re[k]) / 2;
    const xr = er + or * cos[k] + oi * sin[k];
    const xi = ei + oi * cos[k] - or * sin[k];
    power[k] = xr * xr + xi * xi;
  }
}

export function createVisemeStream(model: VisemeModel = VISEME_MODEL): VisemeStream {
  const net = model === VISEME_MODEL ? (shared ??= unpack(model)) : unpack(model);
  const H = net.hidden;
  const classes = VISEMES.length;

  /** One unbroken run of audio: 16 kHz samples from `start` on. */
  interface Run {
    /** Media time of the run's first sample. */
    start: number;
    /** Samples already let go from the front of `data`. */
    dropped: number;
    data: Float32Array;
    length: number;
    /** Resampler: position of the next output sample, in input samples of the next chunk. */
    phase: number;
    last: number;
  }
  let runs: Run[] = [];
  let out: VisemeFrame[] = [];
  let hop = 0;
  let peak = -9;
  let stillFor = 0;
  let rested = 0;
  const state = new Float32Array(H);
  const next = new Float32Array(H);
  const x = new Float32Array(FEATURES);
  const hidden = new Float32Array(H);
  const gate = new Float32Array(2 * H);

  const restart = () => {
    hop = 0;
    peak = -9;
    stillFor = 0;
    state.fill(0);
  };

  /** Features of the hop starting at sample `at`, into `x` from `to`. */
  const measure = (data: Float32Array, at: number, to: number) => {
    spectrum(data, at);
    let mean = 0;
    for (let b = 0; b < BANDS; b += 1) {
      const { first, weights } = bands[b];
      let sum = 1e-7;
      for (let i = 0; i < weights.length; i += 1) sum += POWER[first + i] * weights[i];
      const v = Math.log10(sum);
      x[to + b] = v;
      mean += v;
    }
    mean /= BANDS;
    peak = Math.max(mean, peak - 0.004);
    for (let b = 0; b < BANDS; b += 1) x[to + b] -= mean;
    x[to + BANDS] = Math.max(mean - peak, -3);
  };

  // Hermes interprets this, so the loops read locals and take four at a time.
  const { mean, scale, inW, inB, xW, hW, gB, outW, outB } = net;
  /** Row `row` of `w` times `v`. Every width used is a multiple of 4, bar the features. */
  const dot = (w: Float32Array, row: number, v: Float32Array, n: number): number => {
    let sum = 0;
    let o = row * n;
    let j = 0;
    for (const whole = n - 3; j < whole; j += 4, o += 4)
      sum += w[o] * v[j] + w[o + 1] * v[j + 1] + w[o + 2] * v[j + 2] + w[o + 3] * v[j + 3];
    for (; j < n; j += 1, o += 1) sum += w[o] * v[j];
    return sum;
  };

  const think = (): Float32Array => {
    for (let i = 0; i < FEATURES; i += 1) x[i] = (x[i] - mean[i]) * scale[i];
    for (let i = 0; i < H; i += 1) hidden[i] = Math.max(0, inB[i] + dot(inW, i, x, FEATURES));
    for (let i = 0; i < 2 * H; i += 1)
      gate[i] = 1 / (1 + Math.exp(-gB[i] - dot(xW, i, hidden, H) - dot(hW, i, state, H)));
    for (let i = 0; i < H; i += 1) {
      const fresh = gB[2 * H + i] + dot(xW, 2 * H + i, hidden, H);
      const kept = gB[3 * H + i] + dot(hW, 2 * H + i, state, H);
      const z = gate[H + i];
      next[i] = (1 - z) * Math.tanh(fresh + gate[i] * kept) + z * state[i];
    }
    state.set(next);
    const odds = new Float32Array(classes);
    let top = -Infinity;
    for (let i = 0; i < classes; i += 1) {
      const v = outB[i] + dot(outW, i, state, H);
      odds[i] = v;
      if (v > top) top = v;
    }
    let sum = 0;
    for (let i = 0; i < classes; i += 1) sum += odds[i] = Math.exp(odds[i] - top);
    for (let i = 0; i < classes; i += 1) odds[i] /= sum;
    return odds;
  };

  /** Nothing to hear in the step at `at`, nor soon after it: skip the sums. */
  const still = (data: Float32Array, at: number): boolean => {
    for (let i = at; i < at + HOP + WINDOW; i += 3)
      if (data[i] > QUIET || data[i] < -QUIET) return false;
    return true;
  };

  return {
    feed(samples, sampleRate, at) {
      if (samples.length === 0 || !(sampleRate > 0) || !Number.isFinite(at)) return;
      const begins = at - samples.length / sampleRate;
      let run = runs[runs.length - 1];
      const ends = run ? run.start + (run.dropped + run.length) / RATE : 0;
      if (!run || Math.abs(begins - ends) > JITTER) {
        run = {
          start: begins,
          dropped: 0,
          data: new Float32Array(RATE / 4),
          length: 0,
          phase: 0,
          last: samples[0],
        };
        runs.push(run);
      } else {
        // Live stamps wobble and clocks drift: lean towards the stamp.
        run.start += (begins - ends) * 0.05;
      }
      const ratio = sampleRate / RATE;
      const room = run.length + Math.ceil(samples.length / ratio) + 2;
      if (room > run.data.length) {
        const grown = new Float32Array(Math.max(room, run.data.length * 2));
        grown.set(run.data.subarray(0, run.length));
        run.data = grown;
      }
      // `phase` counts from the last sample of the chunk before this one.
      let p = run.phase;
      for (; p < samples.length - 1; p += ratio) {
        const i = Math.floor(p);
        const a = i < 0 ? run.last : samples[i];
        run.data[run.length++] = a + (samples[i + 1] - a) * (p - i);
      }
      run.phase = p - samples.length;
      run.last = samples[samples.length - 1];
    },

    work(steps) {
      let done = 0;
      while (done < steps && runs.length > 0) {
        const run = runs[0];
        const at = 2 * hop * HOP - run.dropped;
        if (at + HOP + WINDOW > run.length) {
          if (runs.length === 1) break;
          runs.shift();
          restart();
          continue;
        }
        let odds: Float32Array = SILENCE;
        stillFor = still(run.data, at) ? stillFor + 1 : 0;
        // The network hears the first half second of a silence, and rests after.
        if (stillFor < 25) {
          measure(run.data, at, 0);
          measure(run.data, at + HOP, BANDS + 1);
          odds = think();
          done += 1;
        } else {
          rested += 1;
          if (rested % 8 === 0) done += 1;
        }
        const about = hop - model.lookahead;
        if (about >= 0) {
          const t = run.start + (2 * about * HOP + WINDOW / 2) / RATE;
          // A re-stamped stream may overlap what is known: the newer reading wins.
          while (out.length > 0 && out[out.length - 1].t >= t) out.pop();
          out.push({ t, odds });
        }
        hop += 1;
        // Let go of heard samples a second at a time.
        const used = 2 * hop * HOP - run.dropped;
        if (used > RATE) {
          run.data.copyWithin(0, used, run.length);
          run.length -= used;
          run.dropped += used;
        }
      }
      return done;
    },

    frames(from) {
      let old = 0;
      while (old < out.length - 1 && out[old + 1].t < from - KEEP) old += 1;
      if (old > 32) out = out.slice(old);
      return out;
    },

    readyUntil: () => (out.length > 0 ? out[out.length - 1].t : -Infinity),

    reset() {
      runs = [];
      out = [];
      restart();
    },
  };
}
