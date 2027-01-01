/**
 * What a persona's face says while it talks, ported from Natalie.
 *
 * Her presets are BEAT's eight categories as ARKit weights, and a change of
 * emotion eases over 0.4 s, because an instant one reads as a glitch. Two
 * things pick the emotion here:
 *   - Audio2Face's own reading of the voice, already inside its frames; or
 *   - without it, the words being said: `emotionOfWords`, from the live
 *     model's transcript. Only the AI's words are read. Nobody guesses how a
 *     person in the call feels; their face shows what they did.
 */
import type { ArkitShape } from './arkit';

export type EmotionCategory =
  'neutral' | 'happiness' | 'anger' | 'sadness' | 'contempt' | 'surprise' | 'fear' | 'disgust';

/** From moyolearn `packages/avatar/src/emotion.ts`; `eyesWide` is split per eye. */
export const EMOTION_PRESETS: Record<EmotionCategory, ArkitShape> = {
  neutral: {},
  happiness: {
    mouthSmileLeft: 0.55,
    mouthSmileRight: 0.55,
    eyeSquintLeft: 0.25,
    eyeSquintRight: 0.25,
    browInnerUp: 0.1,
  },
  anger: {
    browDownLeft: 0.7,
    browDownRight: 0.7,
    eyeSquintLeft: 0.35,
    eyeSquintRight: 0.35,
    mouthShrugUpper: 0.2,
  },
  sadness: {
    browInnerUp: 0.6,
    mouthLowerDownLeft: 0.25,
    mouthLowerDownRight: 0.25,
  },
  contempt: { mouthSmileLeft: 0.35, browDownRight: 0.3, eyeSquintRight: 0.25 },
  surprise: {
    browInnerUp: 0.7,
    browOuterUpLeft: 0.6,
    browOuterUpRight: 0.6,
    eyeWideLeft: 0.6,
    eyeWideRight: 0.6,
    jawOpen: 0.15,
  },
  fear: {
    browInnerUp: 0.8,
    eyeWideLeft: 0.7,
    eyeWideRight: 0.7,
    mouthShrugUpper: 0.15,
    mouthLowerDownLeft: 0.15,
    mouthLowerDownRight: 0.15,
  },
  disgust: {
    browDownLeft: 0.5,
    browDownRight: 0.5,
    mouthShrugUpper: 0.5,
    eyeSquintLeft: 0.4,
    eyeSquintRight: 0.4,
  },
};

export interface Emotion {
  category: EmotionCategory;
  /** 0 to 1. */
  intensity: number;
}
export const NEUTRAL: Emotion = { category: 'neutral', intensity: 0 };

const TRANSITION_S = 0.4;

export interface EmotionState {
  set(emotion: Emotion): void;
  /** Moves the eased change on by `dt` seconds and returns the weights. */
  step(dt: number): ArkitShape;
  reset(): void;
}

export function createEmotionState(): EmotionState {
  let current: Record<string, number> = {};
  let from: Record<string, number> = {};
  let target: Record<string, number> = {};
  let held: Emotion = NEUTRAL;
  let t = 1;
  return {
    set(emotion) {
      if (emotion.category === held.category && emotion.intensity === held.intensity) return;
      held = emotion;
      from = current;
      target = {};
      const amount = Math.min(1, Math.max(0, emotion.intensity));
      for (const [name, w] of Object.entries(EMOTION_PRESETS[emotion.category]))
        target[name] = w * amount;
      t = 0;
    },
    step(dt) {
      if (t >= 1) return current;
      t = Math.min(1, t + Math.max(0, dt) / TRANSITION_S);
      const e = t * t * (3 - 2 * t);
      const next: Record<string, number> = {};
      for (const name of new Set([...Object.keys(from), ...Object.keys(target)])) {
        const w = (from[name] ?? 0) * (1 - e) + (target[name] ?? 0) * e;
        if (w > 1e-4) next[name] = w;
      }
      current = next;
      return current;
    },
    reset() {
      current = {};
      from = {};
      target = {};
      held = NEUTRAL;
      t = 1;
    },
  };
}

// --- from the words -------------------------------------------------------

const LAUGH = /\b(?:ha(?:ha)+|hehe\w*|lol)\b/i;
const DELIGHT =
  /\b(?:love|amazing|awesome|wonderful|fantastic|congrat\w*|yay|excited|brilliant|perfect|incredible)\b/i;
const WARM =
  /\b(?:hi|hey|hello|welcome|glad|happy|great|good to (?:see|hear|meet)|nice|thanks?|thank you|fun|cool|enjoy\w*|sweet)\b/i;
const SURPRISE = /\b(?:wow|whoa|no way|really\?|seriously\?|oh my|what\?!?|unbelievable)/i;
const SORRY =
  /\b(?:sorry|unfortunately|sad|sadly|rough|tough|hard time|miss(?:ed|ing)? (?:you|them|him|her)|lost|passed away|that hurts?|terrible|awful)\b/i;
/** "not great", "wasn't fun": the warm word is taken back. */
const NEGATED = /\b(?:not|never|no|isn't|wasn't|aren't|don't|didn't|can't|won't)\b[^.!?,]{0,18}$/i;

/**
 * The face for a stretch of the AI's own transcript. Concern wins over
 * warmth, so "I'm sorry, that's a great question" does not beam. The
 * order is Natalie's tone table's, low in talk and high only for real delight;
 * the amounts were set on renders of the GNM head, which needs more than hers.
 */
export function emotionOfWords(text: string): Emotion {
  const warm = (re: RegExp) => {
    const m = re.exec(text);
    return m !== null && !NEGATED.test(text.slice(0, m.index));
  };
  if (SORRY.test(text)) return { category: 'sadness', intensity: 0.45 };
  if (LAUGH.test(text)) return { category: 'happiness', intensity: 1 };
  // "Wow" lifts the brows; the "amazing" after it smiles.
  if (warm(DELIGHT)) return { category: 'happiness', intensity: 0.9 };
  if (SURPRISE.test(text)) return { category: 'surprise', intensity: 0.6 };
  if (warm(WARM)) return { category: 'happiness', intensity: 0.6 };
  return NEUTRAL;
}
