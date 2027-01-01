/**
 * The one face a persona shows: speech, emotion and the small movements that
 * go with talking, merged the way Natalie's face bus does it.
 *
 *   - Speech owns the mouth. With Audio2Face frames in hand they are the whole
 *     face; the change to and from them eases over a tenth of a second.
 *   - Emotion sits underneath by per-channel maximum. While she speaks, it may
 *     not pull the lips apart: a "b" has to close whatever she feels.
 *   - A smile reaches the cheeks, the eyes and the dimples, a little stronger
 *     on one side. One that stops at the mouth is what looks painted on.
 *   - The brows lift as a phrase starts and on its loudest words.
 *
 * Channels nobody moves stay untracked, so GaussianExpo's idle motion keeps
 * the blinks, the eyes and the resting face.
 */
import type { FaceSample } from 'gaussianexpo';

import { raiseShape, RIG_CHANNELS } from './arkit';
import { createEmotionState, NEUTRAL, type Emotion } from './emotion';
import { MOUTH_PARTS } from './mouthShapes';

/** From Natalie's idle config: how far a smile carries. */
const CHEEK = 0.55;
const DUCHENNE = 0.42;
const DIMPLE = 0.35;
const ASYMMETRY = 0.12;
/** The GNM head's smile and brows travel less per weight than Natalie's. */
const RIG_GAIN = 1.25;
/** Audio2Face eases in and out over about this long, in seconds. */
const HANDOVER_S = 0.1;

const SMILE = [32, 33] as const;
const CHEEKS = [4, 5] as const;
const LIDS = [28, 29] as const;
const DIMPLES = [10, 11] as const;
const INNER_BROW = [22, 23] as const;
const OUTER_BROW = [57, 58] as const;
/** Channels that part the lips, which emotion leaves to speech. */
const PARTS_LIPS = [24, 51, 52, 61, 62] as const;
const PRESS = MOUTH_PARTS.press;

export interface PersonaFaceInput {
  /** Seconds on a clock that never stops. */
  now: number;
  /** The lip sync's own weights and the channels it writes. */
  mouth: readonly number[];
  mouthChannels: readonly number[];
  /** Audio2Face's weights for this moment, when it has them. */
  performance?: Float32Array | null;
  emotion?: Emotion;
  speaking: boolean;
  /** Loudness of the voice, 0 to 1. */
  energy: number;
}

export interface PersonaFace {
  step(input: PersonaFaceInput): FaceSample;
  /** The last step's weights and tracked channels, for sending. */
  readonly weights: Float32Array;
  readonly tracked: Uint8Array;
  reset(): void;
}

const ease = (from: number, to: number, dt: number, seconds: number) =>
  from + (to - from) * (1 - Math.exp(-dt / seconds));

export function createPersonaFace(): PersonaFace {
  const feeling = createEmotionState();
  const weights = new Float32Array(RIG_CHANNELS);
  const tracked = new Uint8Array(RIG_CHANNELS);
  const feel = new Float32Array(RIG_CHANNELS);
  let last: number | null = null;
  let a2f = 0;
  const kept = new Float32Array(RIG_CHANNELS);
  let talk = 0;
  let average = 0;
  let accent = 0;
  let onset = 0;
  let was = false;

  return {
    weights,
    tracked,
    step(input) {
      const dt = last === null ? 0 : Math.min(0.25, Math.max(0, input.now - last));
      last = input.now;
      weights.fill(0);
      tracked.fill(0);

      for (const c of input.mouthChannels) {
        if (c < 0 || c >= RIG_CHANNELS) continue;
        weights[c] = input.mouth[c] ?? 0;
        tracked[c] = 1;
      }

      if (input.performance) {
        kept.set(input.performance);
        a2f = Math.min(1, a2f + dt / HANDOVER_S);
      } else {
        a2f = Math.max(0, a2f - dt / HANDOVER_S);
      }
      if (a2f > 0)
        for (let c = 0; c < RIG_CHANNELS; c += 1) weights[c] += (kept[c] - weights[c]) * a2f;

      talk = ease(talk, input.speaking ? 1 : 0, dt, 0.12);
      feeling.set(input.emotion ?? NEUTRAL);
      feel.fill(0);
      // Audio2Face has put the feeling in its frames already.
      raiseShape(feel, feeling.step(dt), RIG_GAIN * (1 - 0.7 * a2f));
      for (const c of PARTS_LIPS) feel[c] *= 1 - talk;
      // Lips pressed for m, b and p hold back a grin as well.
      const pressed = Math.min(1, Math.max(weights[PRESS[0]], weights[PRESS[1]]) / 0.35);
      for (const c of SMILE) feel[c] *= 1 - 0.35 * pressed;
      for (let c = 0; c < RIG_CHANNELS; c += 1) if (feel[c] > weights[c]) weights[c] = feel[c];

      weights[SMILE[1]] *= 1 - ASYMMETRY;
      for (const side of [0, 1] as const) {
        const smile = weights[SMILE[side]];
        weights[CHEEKS[side]] = Math.max(weights[CHEEKS[side]], smile * CHEEK);
        weights[LIDS[side]] = Math.max(weights[LIDS[side]], smile * DUCHENNE);
        weights[DIMPLES[side]] = Math.max(weights[DIMPLES[side]], smile * DIMPLE);
      }

      // Emphasis: how far the voice stands above its own recent level.
      average = ease(average, input.speaking ? input.energy : 0, dt, 1.2);
      const stress = input.speaking
        ? Math.min(1, Math.max(0, input.energy - average - 0.12) / 0.4)
        : 0;
      if (input.speaking && !was) onset = 1;
      was = input.speaking;
      onset *= Math.exp(-dt / 0.35);
      accent = ease(accent, Math.max(stress, 0.7 * onset * talk), dt, 0.09);
      for (const c of INNER_BROW) weights[c] = Math.max(weights[c], 0.2 * accent * (1 - a2f));
      for (const c of OUTER_BROW) weights[c] = Math.max(weights[c], 0.12 * accent * (1 - a2f));

      for (let c = 0; c < RIG_CHANNELS; c += 1) {
        weights[c] = Math.min(1, Math.max(0, weights[c]));
        if (weights[c] > 0.004) tracked[c] = 1;
      }
      return {
        weights: new Float32Array(weights).buffer,
        trackedChannels: new Uint8Array(tracked).buffer,
      };
    },
    reset() {
      feeling.reset();
      weights.fill(0);
      tracked.fill(0);
      kept.fill(0);
      last = null;
      a2f = talk = average = accent = onset = 0;
      was = false;
    },
  };
}
