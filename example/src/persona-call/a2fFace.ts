/**
 * Audio2Face-3D for a persona's voice, over Natalie's contract (moyolearn
 * ADR-112): `POST {host}/v1/face` with the audio, answered by
 * `{ fps, names, frames, emotion }`.
 *
 * A live voice has no sentences to send whole, so it goes in stretches cut at
 * quiet points. The voice plays on without waiting: until a stretch's frames
 * are back, `sample` returns null and the persona keeps its own lip sync. Every
 * failure reads the same way, so a slow or absent host costs detail, never the
 * face. Only the audio the persona itself speaks is ever sent.
 */
import { channelsFor, RIG_CHANNELS } from './arkit';

export interface A2fPerformance {
  fps: number;
  names: readonly string[];
  frames: readonly (readonly number[])[];
  emotion?: string | null;
}

export interface A2fTrack {
  /** Mono PCM; `at` is the media time at which this chunk ends. */
  feed(samples: Float32Array, sampleRate: number, at: number): void;
  /** Rig weights at media time `seconds`, or null when that moment has no frames. */
  sample(seconds: number): Float32Array | null;
  reset(): void;
}

export interface A2fOptions {
  url: string;
  /** Sent as a bearer. Ships inside the app: development only. */
  token?: string | null;
  fetcher?: typeof fetch;
  /** Shortest and longest stretch sent, in seconds. */
  shortest?: number;
  longest?: number;
  timeoutMs?: number;
}

/** A quiet point: RMS under this over 20 ms. */
const QUIET = 0.012;
/** Never more than this many requests out at once; later audio keeps the plain lip sync. */
const MAX_PENDING = 3;

interface Stretch {
  start: number;
  end: number;
  fps: number;
  frames: Float32Array[];
}

export function isPerformance(value: unknown): value is A2fPerformance {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<A2fPerformance>;
  return (
    typeof v.fps === 'number' &&
    v.fps > 0 &&
    v.fps <= 120 &&
    Array.isArray(v.names) &&
    v.names.every((n) => typeof n === 'string') &&
    Array.isArray(v.frames) &&
    v.frames.length > 0 &&
    v.frames.every(
      (f) => Array.isArray(f) && f.length === v.names?.length && f.every((x) => Number.isFinite(x))
    )
  );
}

/** Audio2Face frames as rig weights. Blinks and gaze stay with idle motion. */
export function toRigFrames(p: A2fPerformance): Float32Array[] {
  const targets = p.names.map((name) =>
    /^eye(?:Blink|Look)/i.test(name) ? [] : channelsFor(name)
  );
  return p.frames.map((frame) => {
    const out = new Float32Array(RIG_CHANNELS);
    frame.forEach((w, i) => {
      for (const c of targets[i]) out[c] = Math.min(1, Math.max(out[c], w, 0));
    });
    return out;
  });
}

function toInt16(chunks: readonly Float32Array[], length: number): Int16Array {
  const out = new Int16Array(length);
  let o = 0;
  for (const chunk of chunks)
    for (let i = 0; i < chunk.length; i += 1)
      out[o++] = Math.max(-32768, Math.min(32767, Math.round(chunk[i] * 32767)));
  return out;
}

export function createA2fTrack(opts: A2fOptions): A2fTrack {
  const fetcher = opts.fetcher ?? fetch;
  const shortest = opts.shortest ?? 0.6;
  const longest = opts.longest ?? 1.6;
  const timeoutMs = opts.timeoutMs ?? 2500;
  const endpoint = `${opts.url.replace(/\/+$/, '')}/v1/face`;

  let chunks: Float32Array[] = [];
  let length = 0;
  let start = 0;
  let rate = 0;
  let stretches: Stretch[] = [];
  let generation = 0;
  const pending = new Set<AbortController>();
  let failures = 0;
  const row = new Float32Array(RIG_CHANNELS);

  const send = () => {
    const [body, from, r, mine] = [toInt16(chunks, length), start, rate, generation];
    chunks = [];
    length = 0;
    if (pending.size >= MAX_PENDING) return;
    const control = new AbortController();
    pending.add(control);
    const timer = setTimeout(() => control.abort(), timeoutMs);
    const headers: Record<string, string> = {
      'content-type': `audio/L16; rate=${r}; channels=1`,
    };
    if (opts.token) headers.authorization = `Bearer ${opts.token}`;
    fetcher(endpoint, {
      method: 'POST',
      headers,
      body: body.buffer as ArrayBuffer,
      signal: control.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const answer: unknown = await res.json();
        if (!isPerformance(answer)) throw new Error('unexpected answer');
        if (mine !== generation) return;
        stretches.push({
          start: from,
          end: from + body.length / r,
          fps: answer.fps,
          frames: toRigFrames(answer),
        });
        stretches.sort((a, b) => a.start - b.start);
      })
      .catch((e: unknown) => {
        if (mine === generation && failures++ % 20 === 0)
          console.warn(`[persona] Audio2Face: ${e instanceof Error ? e.message : String(e)}`);
      })
      .finally(() => {
        clearTimeout(timer);
        pending.delete(control);
      });
  };

  const quietAtEnd = (samples: Float32Array, sampleRate: number) => {
    const n = Math.min(samples.length, Math.round(sampleRate * 0.02));
    let sum = 0;
    for (let i = samples.length - n; i < samples.length; i += 1) sum += samples[i] * samples[i];
    return Math.sqrt(sum / Math.max(1, n)) < QUIET;
  };

  return {
    feed(samples, sampleRate, at) {
      if (samples.length === 0 || !(sampleRate > 0) || !Number.isFinite(at)) return;
      const begins = at - samples.length / sampleRate;
      const ends = start + length / (rate || 1);
      if (length > 0 && (sampleRate !== rate || Math.abs(begins - ends) > 0.15)) send();
      if (length === 0) {
        start = begins;
        rate = sampleRate;
      }
      // Sliced so a burst of seconds still goes in stretches.
      const step = Math.round(sampleRate * 0.1);
      for (let i = 0; i < samples.length; i += step) {
        const part = samples.slice(i, i + step);
        if (length === 0) start = begins + i / sampleRate;
        chunks.push(part);
        length += part.length;
        const seconds = length / sampleRate;
        if (seconds >= longest || (seconds >= shortest && quietAtEnd(part, sampleRate))) send();
      }
    },

    sample(seconds) {
      while (stretches.length > 1 && stretches[0].end < seconds - 0.5) stretches.shift();
      const s = stretches.find((x) => seconds >= x.start && seconds < x.end);
      if (!s) return null;
      const f = (seconds - s.start) * s.fps;
      const i = Math.min(s.frames.length - 1, Math.floor(f));
      const a = s.frames[i];
      const b = s.frames[Math.min(s.frames.length - 1, i + 1)];
      const mix = Math.min(1, f - i);
      for (let c = 0; c < row.length; c += 1) row[c] = a[c] + (b[c] - a[c]) * mix;
      return row;
    },

    reset() {
      generation += 1;
      for (const c of pending) c.abort();
      pending.clear();
      chunks = [];
      length = 0;
      stretches = [];
    },
  };
}
