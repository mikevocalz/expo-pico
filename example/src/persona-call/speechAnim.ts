/**
 * Speech-driven face animation. Implements GaussianExpo's
 * `ExpressionTimeline` contract — `sample(seconds)` returns one frame of
 * GNM expression coefficients on the shared media clock — so it slots
 * into `createPersonaDriver`/`createSpatialPersonaDriver` as the
 * `speech`/`audio` argument and merges with tracked channels
 * (`face[i] ?? speech.sample(seconds)[i]`).
 *
 * The mouth is shaped by what the sound is, not only how loud it is. Each
 * 20 ms of audio is split into three bands: energy below about 700 Hz reads
 * as a rounded vowel or a nasal (oo, oh, m), energy above about 3 kHz as a
 * fricative (s, sh, f) said through nearly closed teeth, and the band
 * between as an open or wide vowel (ah, ee). Loudness is compressed, so a
 * quiet word still opens the mouth and a loud one does not gape. Each
 * channel follows its target through a critically damped spring, which eases
 * in and out the way a jaw does, and the target is read a little ahead of
 * the play-head: lips start a sound before it is heard. Pure, so it is unit
 * tested.
 *
 * With `visemes` the mouth forms the sounds themselves: see `visemes.ts` for
 * how they are read and `mouthShapes.ts` for the shapes. The bands then only
 * fill in where a sound is not known yet, or where there is a level and no
 * audio.
 */
import { MOUTH_PART_NAMES, MOUTH_PARTS, shapeMouth } from './mouthShapes';
import { createTranscriptLips } from './transcriptLips';
import { VISEMES, type VisemeFrame, type VisemeStream } from './visemes';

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
  /** Lip corners pulled up and back: the smile that comes and goes in talk. */
  smile?: ChannelRef | ChannelRef[];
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
  smile: [32, 33],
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
  /**
   * Reads the sounds in the audio, for a rig with GNM Head v4's 68 channels.
   * Without it the mouth follows three bands of energy.
   */
  visemes?: VisemeStream;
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
  /** The next words of the transcript of this voice, when there is one. */
  say(text: string): void;
  /**
   * Expression coefficients for media time `seconds` (the timeline API).
   * A play-head stops whenever its speaker pauses, and a face must not stop
   * with it: pass `live` so the mouth eases shut, the smile drifts and the
   * eyes blink on real time. `silent` says nothing is playing at `seconds`.
   */
  sample(seconds: number, live?: { now: number; silent?: boolean }): readonly number[];
  /** RMS envelope [0..1]; `> 0.05` reads as "currently speaking". */
  energy(): number;
  reset(): void;
}

const SPEAKING_THRESHOLD = 0.05;
/** How far ahead of the play-head the mouth aims, in seconds. */
const LEAD = 0.055;
const SPAN = 0.06;

/** Lip and tongue springs. The jaw is the heavier part. */
const LIP_OMEGA = 60;
const JAW_OMEGA = 42;
/** A closure this near, in seconds, already shuts the lips. */
const CLOSURE_REACH = 0.03;
/** Live sound cannot be seen coming, so its closures hold longer instead. */
const LIVE_REACH = 0.055;
/** The newest known sound holds this long: live sound is always a little behind. */
const VISEME_HOLD = 0.16;
/** Network steps (20 ms of audio each) per frame, and when the mouth is about to run out. */
const WORK = 1;
const WORK_BEHIND = 2;
/** How much of a band-driven part its rig channels take, as `GNM68_MOUTH` weighs them. */
const BAND_SHARE = { jaw: 0.55, spread: 1, pucker: 1, upper: 1, lower: 1, smile: 1 };
const PP = VISEMES.indexOf('PP');
const FF = VISEMES.indexOf('FF');

export function createSpeechAnimator(opts: SpeechAnimatorOptions): SpeechAnimator {
  const count = opts.expressionCount;
  const channels = opts.channels ?? DEFAULT_MOUTH;
  const attack = opts.attack ?? 0.03;
  const release = opts.release ?? 0.14;
  const gain = opts.gain ?? 0.85;
  const feedGap = opts.feedGap ?? 0.25;

  let env = 0;
  let lastT = 0;
  // One-pole filter states carried across feeds: below ~700 Hz and below ~3 kHz.
  let low = 0;
  let mid = 0;
  // Spring state per mouth part: position and velocity.
  const parts = {
    jaw: [0, 0],
    spread: [0, 0],
    pucker: [0, 0],
    upper: [0, 0],
    lower: [0, 0],
    smile: [0, 0],
  };
  // Nobody tracks the face, so the smile is the one people wear in talk: a
  // faint one throughout, warmer as they start to speak and as they finish.
  let heardAny = false;
  let wasSpeaking = false;
  let quietFor = 0;
  let warmth = 0;
  type Part = keyof typeof parts;
  const spring = (state: number[], target: number, dt: number, omega: number) => {
    // Critically damped, in steps short enough to stay stable at any frame rate.
    for (let left = dt; left > 1e-6; left -= 0.008) {
      const h = Math.min(0.008, left);
      state[1] += (omega * omega * (target - state[0]) - 2 * omega * state[1]) * h;
      state[0] += state[1] * h;
    }
    if (target === 0 && Math.abs(state[0]) < 1e-4 && Math.abs(state[1]) < 1e-3)
      state[0] = state[1] = 0;
    return Math.max(0, state[0]);
  };
  const follow = (part: Part, target: number, dt: number, omega: number) =>
    spring(parts[part], target, dt, omega);
  // Audio arrives faster than it plays (a live model sends a sentence in
  // about a second), so loudness is kept per 20 ms window on the media axis
  // and read back at the moment that window is heard.
  let windows: {
    start: number;
    end: number;
    level: number;
    /** Share of the energy below ~700 Hz, and above ~3 kHz. */
    round: number;
    hiss: number;
  }[] = [];
  let out: number[] = new Array(count).fill(0);

  const { visemes } = opts;
  const words = createTranscriptLips();
  let hasWords = false;
  const lips = MOUTH_PART_NAMES.map(() => [0, 0] as [number, number]);
  const lipTargets = new Float32Array(MOUTH_PART_NAMES.length);
  const jawTargets = new Float32Array(MOUTH_PART_NAMES.length);
  const odds = new Float32Array(VISEMES.length);

  /**
   * The shape for the sound at media time `t`, into `target`. False when that
   * sound is not known.
   */
  const shapeAt = (
    frames: readonly VisemeFrame[],
    t: number,
    loud: number,
    target: Float32Array
  ): boolean => {
    let i = frames.length - 1;
    if (i < 0 || t - frames[i].t > VISEME_HOLD) return false;
    // Past the newest frame, read it as it is: that is live sound.
    const at = Math.min(t, frames[i].t);
    while (i > 0 && frames[i].t > at) i -= 1;
    const a = frames[i];
    const b = frames[Math.min(frames.length - 1, i + 1)];
    if (a.t - at > 0.04) return false;
    const mix = b.t > a.t ? Math.min(1, Math.max(0, (at - a.t) / (b.t - a.t))) : 0;
    // Across a gap in the audio neither side says anything of the middle.
    if (b.t - a.t > 0.1 && at - a.t > 0.04 && b.t - at > 0.04) return false;
    for (let v = 0; v < odds.length; v += 1) odds[v] = a.odds[v] * (1 - mix) + b.odds[v] * mix;
    const back = t > at ? LIVE_REACH : CLOSURE_REACH;
    let shut = odds[PP];
    let tuck = odds[FF];
    for (let j = i; j >= 0 && at - frames[j].t <= back; j -= 1) {
      shut = Math.max(shut, frames[j].odds[PP]);
      tuck = Math.max(tuck, frames[j].odds[FF]);
    }
    for (let j = i + 1; j < frames.length && frames[j].t - at <= CLOSURE_REACH; j += 1) {
      shut = Math.max(shut, frames[j].odds[PP]);
      tuck = Math.max(tuck, frames[j].odds[FF]);
    }
    shapeMouth(odds, [shut, tuck], loud, target);
    return true;
  };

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
      visemes?.feed(samples, sampleRate, at);
      const start = at - samples.length / sampleRate;
      const step = Math.max(1, Math.round(sampleRate * 0.02));
      for (let from = 0; from < samples.length; from += step) {
        const to = Math.min(samples.length, from + step);
        let sumSq = 0;
        let lowSq = 0;
        let highSq = 0;
        const kLow = 1 - Math.exp((-2 * Math.PI * 700) / sampleRate);
        const kMid = 1 - Math.exp((-2 * Math.PI * 3000) / sampleRate);
        for (let i = from; i < to; i += 1) {
          const x = samples[i];
          low += (x - low) * kLow;
          mid += (x - mid) * kMid;
          sumSq += x * x;
          lowSq += low * low;
          highSq += (x - mid) * (x - mid);
        }
        // Speech full-scale RMS sits far below 1; ~0.08 reads as a loud voice
        // on the Gemini Live downlink (its PCM runs quieter than mic speech).
        windows.push({
          start: start + from / sampleRate,
          end: start + to / sampleRate,
          level: Math.min(1, Math.sqrt(sumSq / (to - from)) / 0.08),
          round: sumSq > 0 ? Math.min(1, lowSq / sumSq) : 0,
          hiss: sumSq > 0 ? Math.min(1, highSq / sumSq) : 0,
        });
      }
      if (
        windows.length > 1 &&
        windows[windows.length - 1].start < windows[windows.length - 2].start
      ) {
        windows.sort((a, b) => a.start - b.start);
      }
    },

    say(text) {
      hasWords = true;
      words.say(text);
    },

    feedLevel(level, at) {
      if (!Number.isFinite(level)) return;
      // A measured level is heard as it is stamped and holds for the feed gap.
      windows.push({
        start: at,
        end: at,
        level: Math.min(1, Math.max(0, level) / 0.08),
        // A level says nothing of the sound: a plain open vowel.
        round: 0.3,
        hiss: 0.05,
      });
    },

    sample(seconds, live) {
      const clock = live ? live.now : seconds;
      const dt = Math.min(2, Math.max(0, clock - lastT));
      lastT = clock;
      // Windows wholly past are dropped; the newest is kept so live audio,
      // stamped as it ends, still reads until the feed gap runs out.
      let keep = 0;
      while (keep < windows.length - 1 && windows[keep].end <= seconds) keep += 1;
      if (keep > 0) windows = windows.slice(keep);
      const w = windows[0];
      const heard =
        !live?.silent && w !== undefined && w.start <= seconds && seconds - w.end <= feedGap
          ? w
          : null;
      const tau = (heard ? heard.level : 0) > env ? attack : release;
      env += ((heard ? heard.level : 0) - env) * (1 - Math.exp(-dt / tau));
      if (env < 1e-4) env = 0;

      // The mouth aims at the sound LEAD seconds ahead, averaged over SPAN,
      // so it is about half way there as the sound starts once the springs
      // have caught up. Time with no audio in the span counts as silence.
      const from = seconds + LEAD - SPAN / 2;
      let covered = 0;
      let level = 0;
      let round = 0;
      let hiss = 0;
      for (const ahead of live?.silent ? [] : windows) {
        if (ahead.start >= from + SPAN) break;
        const overlap = Math.min(ahead.end, from + SPAN) - Math.max(ahead.start, from);
        if (overlap <= 0) continue;
        covered += overlap;
        level += ahead.level * overlap;
        round += ahead.round * overlap;
        hiss += ahead.hiss * overlap;
      }
      if (covered > 0) {
        level /= SPAN;
        round /= covered;
        hiss /= covered;
      } else if (heard) {
        // Live sound (a microphone, a measured level) is stamped as it ends,
        // so nothing lies ahead of it: the mouth follows what is heard.
        ({ level, round, hiss } = heard);
      }

      // Loudness compressed: quiet speech still opens, loud speech does not gape.
      const open = level > 0 ? Math.pow(level, 0.6) : 0;
      const ramp = (v: number, from: number, span: number) =>
        Math.min(1, Math.max(0, (v - from) / span));
      const fricative = ramp(hiss, 0.15, 0.2);
      const rounded = ramp(round, 0.55, 0.3) * (1 - fricative);
      const wide = ramp(1 - round - hiss, 0.3, 0.35) * (1 - fricative);

      const jaw = follow('jaw', open * (1 - 0.75 * fricative) * (1 - 0.35 * rounded), dt, 30);
      const spread = follow('spread', open * (0.25 * wide + 0.5 * fricative), dt, 45);
      const pucker = follow('pucker', open * 0.7 * rounded, dt, 45);
      const upper = follow('upper', open * (0.2 + 0.25 * fricative), dt, 45);
      const lower = follow('lower', open * (0.3 + 0.2 * wide) * (1 - 0.5 * rounded), dt, 45);

      const speaking = env > SPEAKING_THRESHOLD;
      if (heard) heardAny = true;
      if (speaking && !wasSpeaking && quietFor > 0.6) warmth = 1;
      if (!speaking && wasSpeaking) warmth = Math.max(warmth, 0.7);
      quietFor = speaking ? 0 : quietFor + dt;
      wasSpeaking = speaking;
      warmth *= Math.exp(-dt / 1.4);
      const drift = 0.5 + 0.5 * Math.sin(clock * 0.9 + 1.3) * Math.sin(clock * 0.37);
      // A wide jaw or pursed lips flatten a smile.
      const smile = follow(
        'smile',
        heardAny ? (0.1 + 0.08 * drift + 0.3 * warmth) * (1 - 0.5 * jaw) * (1 - pucker) : 0,
        dt,
        7
      );

      out = new Array(count).fill(0);
      writeAll(channels.smile, smile);
      if (visemes) {
        // The play-head can be read twice in one frame; the work is done once.
        if (dt > 0) visemes.work(visemes.readyUntil() < seconds + 0.2 ? WORK_BEHIND : WORK);
        // Hiss and hum too quiet to be a voice move nothing, but the silence
        // inside a "b" belongs to the word around it.
        const voiced = live?.silent ? 0 : ramp(Math.max(level, env), 0.02, 0.05);
        const frames = visemes.frames(seconds);
        if (hasWords) words.follow(frames);
        // A critically damped spring trails its target by 2 / omega.
        const known =
          voiced > 0 &&
          shapeAt(frames, seconds + 2 / LIP_OMEGA, open, lipTargets) &&
          shapeAt(frames, seconds + 2 / JAW_OMEGA, open, jawTargets);
        MOUTH_PART_NAMES.forEach((part, i) => {
          let target = 0;
          if (known) target = voiced * (part === 'jaw' ? jawTargets[i] : lipTargets[i]);
          else if (part in parts) target = parts[part as Part][0] * gain * BAND_SHARE[part as Part];
          const state = lips[i];
          const omega = part === 'jaw' ? JAW_OMEGA : LIP_OMEGA;
          const value = spring(state, target, dt, omega);
          for (const c of MOUTH_PARTS[part]) write(c, value);
        });
      } else {
        writeAll(channels.jaw, jaw * gain);
        writeAll(channels.spread, spread * gain);
        writeAll(channels.pucker, pucker * gain);
        writeAll(channels.upperLip, upper * gain);
        writeAll(channels.lowerLip, lower * gain);
      }
      // ~140ms eyelid pulse every 2.5-4.5s — alive even mid-silence.
      while (clock > nextBlinkAt + 0.14) nextBlinkAt += 2.5 + nextRand() * 2;
      writeAll(channels.blink, Math.exp(-(((clock - nextBlinkAt) / 0.06) ** 2)) * 0.95);
      return out;
    },

    energy: () => env,
    reset: () => {
      env = 0;
      low = 0;
      mid = 0;
      for (const state of [...Object.values(parts), ...lips]) state[0] = state[1] = 0;
      visemes?.reset();
      words.reset();
      hasWords = false;
      heardAny = false;
      wasSpeaking = false;
      quietFor = 0;
      warmth = 0;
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
