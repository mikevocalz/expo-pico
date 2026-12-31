/**
 * Speech-driven face animation. Implements GaussianExpo's
 * `ExpressionTimeline` contract — `sample(seconds)` returns one frame of
 * GNM expression coefficients on the shared media clock — so it slots
 * into `createPersonaDriver`/`createSpatialPersonaDriver` as the
 * `speech`/`audio` argument and merges with tracked channels
 * (`face[i] ?? speech.sample(seconds)[i]`).
 *
 * This is an energy-and-trajectory mouth model, not volume-driven open/
 * close: RMS energy with separate attack/release smoothing opens the
 * jaw, and the zero-crossing rate leans the frame between spread and
 * rounded mouth shapes. Proper phoneme/viseme inference ships with a
 * bundle that carries `face_tracks.bin`; this keeps the contract live
 * and deterministic until then. Pure, so it is unit tested.
 */

/** One rig channel target: bare index, or index + per-ref gain. */
export type ChannelRef = number | { index: number; gain?: number };

/** Channels of the target rig this sampler writes. Model-specific. */
export interface MouthChannels {
  /** Jaw opening, the main amplitude channel. */
  jaw: ChannelRef | ChannelRef[];
  /** Lip corner spread vs. rounding blend targets. */
  spread?: ChannelRef | ChannelRef[];
  pucker?: ChannelRef | ChannelRef[];
  /** Upper/lower lip emphasis, scaled with energy. */
  upperLip?: ChannelRef | ChannelRef[];
  lowerLip?: ChannelRef | ChannelRef[];
  /** Eyelid close for auto-blink (not energy-driven). */
  blink?: ChannelRef | ChannelRef[];
}

/**
 * Body v4's lower-face coefficients used by the GaussianExpo demo are at
 * 200/201 in the 383-channel rig; they are the default so a stock bundle
 * needs no mapping table.
 */
export const DEFAULT_MOUTH: MouthChannels = { jaw: 200, spread: 201 };

/**
 * GNM Head v4 OpenXR-68 rig, whose channels follow XR_ANDROID_face_tracking's
 * order: 24 jaw_drop, 42/43 lip_stretcher, 40/41 lip_pucker, 61/62
 * upper_lip_raiser, 51/52 lower_lip_depressor, 12/13 eyes_closed. On Mina's
 * rig 24 drops the jaw up to 32 mm, 61/62 lift the upper lip and 51/52 pull
 * the lower lip down, so a full-energy jaw stays a speaking opening.
 */
export const GNM68_MOUTH: MouthChannels = {
  jaw: { index: 24, gain: 0.55 },
  spread: [42, 43],
  pucker: [40, 41],
  upperLip: [61, 62],
  lowerLip: [51, 52],
  blink: [12, 13],
};

export interface SpeechAnimatorOptions {
  expressionCount: number;
  channels?: MouthChannels;
  /** Seconds. Attack is faster than release: mouths snap open, ease shut. */
  attack?: number;
  release?: number;
  /** Jaw coefficient written at full energy. */
  gain?: number;
  /** Silence after this gap decays the envelope even without a feed. */
  feedGap?: number;
}

export interface SpeechAnimator {
  /** Decoded mono PCM at `sampleRate`; `at` is media time — the play-head
   * position where this chunk finishes, on the same axis `sample` reads. */
  feed(samples: Float32Array, sampleRate: number, at: number): void;
  /**
   * A measured signal level instead of PCM: linear RMS-scale 0..1, such as
   * WebRTC's `audioLevel`. Drives the jaw only; the vowel shape holds.
   */
  feedLevel(level: number, at: number): void;
  /** Expression coefficients for clock time `seconds` (the timeline API). */
  sample(seconds: number): readonly number[];
  /** RMS envelope [0..1]; `> 0.05` reads as "currently speaking". */
  energy(): number;
  reset(): void;
}

const SPEAKING_THRESHOLD = 0.05;

export function createSpeechAnimator(opts: SpeechAnimatorOptions): SpeechAnimator {
  const count = opts.expressionCount;
  const channels = opts.channels ?? DEFAULT_MOUTH;
  const attack = opts.attack ?? 0.03;
  const release = opts.release ?? 0.14;
  const gain = opts.gain ?? 0.85;
  const feedGap = opts.feedGap ?? 0.25;

  let env = 0;
  let blend = 0.5; // spread vs. pucker, from zero-crossing rate
  let lastT = 0;
  // Audio arrives faster than it plays (a live model sends a sentence in
  // about a second), so loudness is kept per 20 ms window on the media axis
  // and read back at the moment that window is heard.
  let windows: { start: number; end: number; level: number; zcr: number }[] = [];
  let out: number[] = new Array(count).fill(0);

  // Deterministic blink schedule — a seeded LCG so tests are repeatable.
  let rng = 0x2f6e2b1;
  const nextRand = () => {
    rng = (rng * 1103515245 + 12345) & 0x7fffffff;
    return rng / 0x7fffffff;
  };
  let nextBlinkAt = 1.8 + nextRand() * 1.6;

  const write = (index: number | undefined, value: number) => {
    if (index !== undefined && index >= 0 && index < count) out[index] = value;
  };
  const writeRef = (ref: ChannelRef, value: number) => {
    const r = typeof ref === 'number' ? { index: ref } : ref;
    write(r.index, value * (r.gain ?? 1));
  };
  const writeAll = (refs: ChannelRef | ChannelRef[] | undefined, value: number) => {
    if (refs === undefined) return;
    for (const r of Array.isArray(refs) ? refs : [refs]) writeRef(r, value);
  };

  return {
    feed(samples, sampleRate, at) {
      if (samples.length === 0 || sampleRate <= 0) return;
      const start = at - samples.length / sampleRate;
      const step = Math.max(1, Math.round(sampleRate * 0.02));
      for (let from = 0; from < samples.length; from += step) {
        const to = Math.min(samples.length, from + step);
        let sumSq = 0;
        let crossings = 0;
        for (let i = from; i < to; i += 1) {
          sumSq += samples[i] * samples[i];
          if (i > from && samples[i - 1] * samples[i] < 0) crossings += 1;
        }
        // Speech full-scale RMS sits far below 1; ~0.08 reads as a loud voice
        // on the Gemini Live downlink (its PCM runs quieter than mic speech).
        windows.push({
          start: start + from / sampleRate,
          end: start + to / sampleRate,
          level: Math.min(1, Math.sqrt(sumSq / (to - from)) / 0.08),
          zcr: crossings / (to - from),
        });
      }
      if (
        windows.length > 1 &&
        windows[windows.length - 1].start < windows[windows.length - 2].start
      ) {
        windows.sort((a, b) => a.start - b.start);
      }
    },

    feedLevel(level, at) {
      if (!Number.isFinite(level)) return;
      // A measured level is heard as it is stamped and holds for the feed gap.
      windows.push({
        start: at,
        end: at,
        level: Math.min(1, Math.max(0, level) / 0.08),
        zcr: 0.04,
      });
    },

    sample(seconds) {
      const dt = Math.max(0, seconds - lastT);
      lastT = seconds;
      // Windows wholly past are dropped; the newest is kept so live audio,
      // stamped as it ends, still reads until the feed gap runs out.
      let keep = 0;
      while (keep < windows.length - 1 && windows[keep].end <= seconds) keep += 1;
      if (keep > 0) windows = windows.slice(keep);
      const w = windows[0];
      const heard = w !== undefined && w.start <= seconds && seconds - w.end <= feedGap ? w : null;
      const want = heard ? heard.level : 0;
      // Low ZCR ≈ rounded vowels (oo), high ≈ spread fricatives/ee.
      if (heard) blend = blend * 0.7 + Math.min(1, heard.zcr / 0.08) * 0.3;
      const tau = want > env ? attack : release;
      env += (want - env) * (1 - Math.exp(-dt / tau));
      if (env < 1e-4) env = 0;

      out = new Array(count).fill(0);
      writeAll(channels.jaw, env * gain);
      writeAll(channels.spread, env * gain * 0.45 * blend);
      writeAll(channels.pucker, env * gain * 0.45 * (1 - blend));
      writeAll(channels.upperLip, env * gain * 0.3);
      writeAll(channels.lowerLip, env * gain * 0.35);
      // ~140ms eyelid pulse every 2.5-4.5s — alive even mid-silence.
      while (seconds > nextBlinkAt + 0.14) nextBlinkAt += 2.5 + nextRand() * 2;
      writeAll(channels.blink, Math.exp(-(((seconds - nextBlinkAt) / 0.06) ** 2)) * 0.95);
      return out;
    },

    energy: () => env,
    reset: () => {
      env = 0;
      blend = 0.5;
      windows = [];
      out = new Array(count).fill(0);
      nextBlinkAt = lastT + 1.8 + nextRand() * 1.6;
    },
  };
}

/** Whether the envelope currently reads as speech (for UI + gesture gates). */
export function isSpeaking(animator: SpeechAnimator): boolean {
  return animator.energy() > SPEAKING_THRESHOLD;
}
