/**
 * Lips that know the words. A live model sends the transcript of what it says,
 * so which sounds come is known and only when is not. This walks the words'
 * consonants along the viseme odds as they are read from the audio (a
 * left-to-right Viterbi search) and corrects the odds: a "b" the ear took for
 * a "d" closes the lips, and a vowel it half took for an "m" does not.
 *
 * The idea is Steve Darlow's Pocket Avatar's (Apache-2.0,
 * https://github.com/kerpopule/pocket-avatar, `src/lipsync/follow.ts`), which
 * scores raw loudness bands. Here the network's odds do that work, at a small
 * fraction of the cost, and only spelling is needed: vowels are left to the
 * ear, so there is no dictionary.
 *
 * Words may come before their sound or after it. Sound with no words yet waits
 * for them. When the two stop agreeing the ear goes on alone, but a transcript
 * of other words can pass for a while: give it only the voice's own.
 */
import { VISEMES, type VisemeFrame } from './visemes';

const index = (v: (typeof VISEMES)[number]) => VISEMES.indexOf(v);
const SIL = index('sil');
const PP = index('PP');
const FF = index('FF');
const TH = index('TH');
const DD = index('DD');
const KK = index('kk');
const CH = index('CH');
const SS = index('SS');
const RR = index('RR');
const OU = index('ou');
/** Any vowel: the ear says which. */
const VOWEL = -1;
const VOWELS = (['aa', 'E', 'ih', 'oh', 'ou'] as const).map(index);

/** English words whose lips the spelling rules get wrong, as they are said. */
const SAID: Record<string, string> = {
  of: 'uv',
  maybe: 'maybee',
  recipe: 'resipee',
  one: 'wun',
  once: 'wuns',
  comb: 'com',
  bomb: 'bom',
  tomb: 'toom',
  womb: 'woom',
  climb: 'clim',
  thumb: 'thum',
  dumb: 'dum',
  numb: 'num',
  lamb: 'lam',
  limb: 'lim',
  crumb: 'crum',
  plumber: 'plumer',
  doubt: 'dowt',
  debt: 'det',
  subtle: 'sutle',
  receipt: 'reseet',
  cupboard: 'cuberd',
  raspberry: 'razbery',
  corps: 'cor',
  laugh: 'laf',
  laughs: 'lafs',
  laughed: 'laft',
  laughing: 'lafing',
  laughter: 'lafter',
  enough: 'enuf',
  tough: 'tuf',
  rough: 'ruf',
  cough: 'cof',
  shepherd: 'sheperd',
  two: 'too',
  who: 'hoo',
  whose: 'hooz',
  whole: 'hole',
  answer: 'anser',
  sword: 'sord',
};
const DIGITS = 'zero one two three four five six seven eight nine'.split(' ');

/** What to look for in a word, longest first. */
const RULES: readonly (readonly [RegExp, readonly number[]])[] = [
  [/^(?:ps(?=y)|pn(?=e))/, [SS]],
  [/^(?:kn|gn)/, [DD]],
  [/^wr/, [RR]],
  [/^x/, [SS]],
  [/^(?:sch|tch|ch|sh)/, [CH]],
  [/^(?:ti|ci|si)(?=on|an|al|ous)/, [CH]],
  [/^(?:ph|ff|vv|f|v)/, [FF]],
  [/^th/, [TH]],
  [/^(?:pp|bb|mm|p|b|m)/, [PP]],
  [/^qu/, [KK, OU]],
  [/^wh?/, [OU]],
  [/^gh(?=t|$|s$|ed$)/, []],
  [/^c(?=[eiy])/, [SS]],
  [/^(?:ck|cc|kk|gg|c|k|q|g|ng)/, [KK]],
  [/^x/, [KK, SS]],
  [/^dge|^j/, [CH]],
  [/^(?:ss|zz|s|z)/, [SS]],
  [/^(?:tt|dd|nn|ll|t|d|n|l)/, [DD]],
  [/^(?:rr|r)/, [RR]],
  [/^h/, []],
  [/^e(?=$|s$|d$)/, []],
  [/^[aeiouy]+/, [VOWEL]],
];

/** The lips of a word, from how it is spelt. Unknown scripts give nothing. */
export function lipsOf(word: string): number[] {
  const plain = word
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[0-9]/g, (d) => ` ${DIGITS[Number(d)]} `);
  const out: number[] = [];
  for (const part of plain.split(/[^a-z]+/)) {
    let rest = SAID[part] ?? part;
    const start = out.length;
    let first = true;
    while (rest.length > 0) {
      // The first four rules hold only where a word begins.
      const rule = RULES.find(([re], i) => (first || i > 3) && re.test(rest));
      if (!rule) {
        rest = rest.slice(1);
        continue;
      }
      out.push(...rule[1]);
      rest = rest.slice(Math.max(1, rule[0].exec(rest)?.[0].length ?? 1));
      first = false;
    }
    // "the", "me", "be": the only vowel is not silent.
    if (part.length > 0 && !out.slice(start).includes(VOWEL)) out.push(VOWEL);
  }
  return out;
}

const FLOOR = 0.015;
/** Log cost of moving on, of leaving one sound out, and of a pause between words. */
const GO = -0.35;
const STAY = -0.25;
const SKIP = -4.5;
/** Furthest jump: past one closure and the pause beside it. */
const REACH = 4;
/** How far the search looks either side of the best place. */
const SPAN = 40;
/** Frames the search may still change its mind about: 0.3 s. */
const REVISE = 15;
/** Sound that waits for its words, in frames: 4 s. */
const WAIT = 200;
/** Agreement below this leaves the ear alone; real words stay above 0.5. */
const AGREE = 0.48;
/** How firmly the words overrule the ear. */
const TRUST = 0.85;

export interface TranscriptLips {
  /** The next piece of the transcript; a word may be split between two. */
  say(text: string): void;
  /** Takes frames not seen yet, in time order, and corrects their odds in place. */
  follow(frames: readonly VisemeFrame[]): void;
  /** Whether the words and the sound currently agree. */
  readonly agrees: boolean;
  /** How well they have agreed lately, 0 to 1. */
  readonly fit: number;
  reset(): void;
}

export function createTranscriptLips(): TranscriptLips {
  // The road: every sound to come, with an optional pause after each word.
  let road: number[] = [SIL];
  let score: number[] = [0];
  let best = 0;
  let spare = '';
  let waiting: { frame: VisemeFrame; heard: Float32Array }[] = [];
  let steps: { frame: VisemeFrame; heard: Float32Array; lo: number; from: Int16Array }[] = [];
  let seen = -Infinity;
  let fit = 0.6;

  const heardAs = (heard: Float32Array, sound: number): number => {
    if (sound !== VOWEL) return Math.log(heard[sound] + FLOOR);
    let sum = FLOOR;
    for (const v of VOWELS) sum += heard[v];
    return Math.log(sum);
  };

  const correct = (frame: VisemeFrame, heard: Float32Array, sound: number) => {
    const { odds } = frame;
    odds.set(heard);
    if (fit < AGREE) return;
    if (sound === SIL) return;
    let sum = 0;
    for (let v = 0; v < odds.length; v += 1) {
      const right = sound === VOWEL ? VOWELS.includes(v) : v === sound;
      if (!right) odds[v] *= 1 - TRUST;
      sum += odds[v];
    }
    if (sound === VOWEL) {
      for (let v = 0; v < odds.length; v += 1) odds[v] /= sum;
    } else {
      // What the ear gave to other sounds goes to the one it must be.
      odds[sound] += 1 - sum;
    }
  };

  const step = (frame: VisemeFrame, heard: Float32Array) => {
    const lo = Math.max(0, best - SPAN);
    const hi = Math.min(road.length - 1, best + SPAN);
    const from = new Int16Array(hi - lo + 1);
    let top = -Infinity;
    let at = lo;
    for (let i = hi; i >= lo; i -= 1) {
      // Backwards, so the places before still hold the last step.
      let value = score[i] + STAY;
      let source = 0;
      for (let back = 1; back <= REACH && i - back >= lo; back += 1) {
        let cost = GO;
        for (let k = i - back + 1; k < i; k += 1) cost += road[k] === SIL ? 0 : SKIP;
        const v = score[i - back] + cost;
        if (v > value) {
          value = v;
          source = back;
        }
      }
      from[i - lo] = source;
      score[i] = value + heardAs(heard, road[i]);
      if (score[i] > top) {
        top = score[i];
        at = i;
      }
    }
    for (let i = 0; i < lo; i += 1) score[i] = -Infinity;
    for (let i = lo; i <= hi; i += 1) score[i] -= top;
    best = at;
    steps.push({ frame, heard, lo, from });
    if (steps.length > REVISE) steps.shift();
    fit += (Math.exp(heardAs(heard, road[best])) - fit) * 0.04;
  };

  return {
    get agrees() {
      return fit >= AGREE;
    },

    get fit() {
      return fit;
    },

    say(text) {
      const words = (spare + text).split(/([^\p{L}\p{N}'\u2019]+)/u);
      // The last word may go on in the next piece.
      spare = words.length % 2 === 1 ? (words.pop() ?? '') : '';
      for (let i = 0; i < words.length; i += 2) {
        const lips = lipsOf(words[i].replace(/['\u2019]/g, ''));
        if (lips.length === 0) continue;
        // Lips take time to meet: a closure lasts two frames at the least.
        for (const sound of lips)
          for (let k = sound === PP || sound === FF ? 2 : 1; k > 0; k -= 1) road.push(sound);
        road.push(SIL);
      }
      while (score.length < road.length) score.push(-Infinity);
      const queue = waiting;
      waiting = [];
      for (const w of queue) {
        if (best >= road.length - 1) waiting.push(w);
        else step(w.frame, w.heard);
      }
    },

    follow(frames) {
      let fresh = false;
      for (const frame of frames) {
        if (frame.t <= seen) continue;
        seen = frame.t;
        const heard = new Float32Array(frame.odds);
        // Past the last word there is nothing to follow: keep the sound for later.
        if (best >= road.length - 1) {
          waiting.push({ frame, heard });
          if (waiting.length > WAIT) waiting.shift();
          continue;
        }
        step(frame, heard);
        fresh = true;
      }
      if (fresh) {
        let i = best;
        for (let s = steps.length - 1; s >= 0; s -= 1) {
          const { frame, heard, lo, from } = steps[s];
          if (i < lo || i >= lo + from.length) break;
          correct(frame, heard, road[i]);
          i -= from[i - lo];
        }
      }
      if (best > 400) {
        const cut = best - 100;
        road = road.slice(cut);
        score = score.slice(cut);
        best -= cut;
        steps = [];
      }
    },

    reset() {
      road = [SIL];
      score = [0];
      best = 0;
      spare = '';
      waiting = [];
      steps = [];
      seen = -Infinity;
      fit = 0.6;
    },
  };
}
