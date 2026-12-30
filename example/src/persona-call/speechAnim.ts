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

/** Channels of the target rig this sampler writes. Model-specific. */
export interface MouthChannels {
  /** Jaw opening, the main amplitude channel. */
  jaw: number;
  /** Lip corner spread vs. rounding blend targets. */
  spread?: number;
  pucker?: number;
  /** Upper/lower lip emphasis, scaled with energy. */
  upperLip?: number;
  lowerLip?: number;
}

/**
 * Body v4's lower-face coefficients used by the GaussianExpo demo are at
 * 200/201 in the 383-channel rig; they are the default so a stock bundle
 * needs no mapping table.
 */
export const DEFAULT_MOUTH: MouthChannels = { jaw: 200, spread: 201 };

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
  /** Decoded mono PCM at `sampleRate` arriving at clock time `at`. */
  feed(samples: Float32Array, sampleRate: number, at: number): void;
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
  let target = 0;
  let blend = 0.5; // spread vs. pucker, from zero-crossing rate
  let lastT = 0;
  let lastFeed = -Infinity;
  let out: number[] = new Array(count).fill(0);

  return {
    feed(samples, sampleRate, at) {
      if (samples.length === 0 || sampleRate <= 0) return;
      let sumSq = 0;
      let crossings = 0;
      for (let i = 0; i < samples.length; i += 1) {
        sumSq += samples[i] * samples[i];
        if (i > 0 && samples[i - 1] * samples[i] < 0) crossings += 1;
      }
      const rms = Math.sqrt(sumSq / samples.length);
      // Speech full-scale RMS sits far below 1; ~0.12 reads as a loud voice.
      target = Math.min(1, rms / 0.12);
      const zcr = crossings / samples.length;
      // Low ZCR ≈ rounded vowels (oo), high ≈ spread fricatives/ee.
      blend = blend * 0.7 + Math.min(1, zcr / 0.08) * 0.3;
      lastFeed = at;
    },

    sample(seconds) {
      const dt = Math.max(0, seconds - lastT);
      lastT = seconds;
      const want = seconds - lastFeed > feedGap ? 0 : target;
      const tau = want > env ? attack : release;
      env += (want - env) * (1 - Math.exp(-dt / tau));
      if (env < 1e-4) env = 0;

      out = new Array(count).fill(0);
      const write = (index: number | undefined, value: number) => {
        if (index !== undefined && index >= 0 && index < count) out[index] = value;
      };
      write(channels.jaw, env * gain);
      write(channels.spread, env * gain * 0.45 * blend);
      write(channels.pucker, env * gain * 0.45 * (1 - blend));
      write(channels.upperLip, env * gain * 0.3);
      write(channels.lowerLip, env * gain * 0.35);
      return out;
    },

    energy: () => env,
    reset: () => {
      env = 0;
      target = 0;
      blend = 0.5;
      lastFeed = -Infinity;
      out = new Array(count).fill(0);
    },
  };
}

/** Whether the envelope currently reads as speech (for UI + gesture gates). */
export function isSpeaking(animator: SpeechAnimator): boolean {
  return animator.energy() > SPEAKING_THRESHOLD;
}
