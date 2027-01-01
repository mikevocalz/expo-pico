/**
 * The mouth each sound makes on the GNM Head v4 OpenXR-68 rig, and the
 * movement between them.
 *
 * The weights were set by measuring the rig, not by eye. `gap` is the opening
 * between the inner lips at the midline (closed is -0.5 mm), `width` and
 * `out` are the change in mouth width and lip push, all in mm on the
 * template head:
 *
 *   PP gap -1.3               lips pressed shut: m, b, p
 *   FF gap  0.6  out  -3.1    lower lip tucked under the teeth: f, v
 *   SS gap  3.3  width +2.3   teeth together: s, z
 *   CH gap  4.6  width -5.1   sh, ch, j
 *   ou gap  4.9  width -9.9   out +5.7
 *   oh gap 11.2  width -7.0
 *   ih gap  6.2,  E gap 10.0,  aa gap 14.4
 */
import { VISEMES, type Viseme } from './visemes';

/** Groups of rig channels that move together. */
export const MOUTH_PARTS = {
  jaw: [24],
  spread: [42, 43],
  pucker: [40, 41],
  upper: [61, 62],
  lower: [51, 52],
  funnel: [34, 35, 36, 37],
  /** Lips meet without the jaw closing. */
  toward: [50],
  press: [38, 39],
  /** The lower lip rolls in under the upper teeth. */
  tuck: [44, 46],
  tongueOut: [63],
  tongueUp: [66],
} as const satisfies Record<string, readonly number[]>;
export type MouthPart = keyof typeof MOUTH_PARTS;
export type MouthShape = Partial<Record<MouthPart, number>>;

export const MOUTH_SHAPES: Record<Viseme, MouthShape> = {
  sil: {},
  PP: { jaw: 0.12, toward: 0.13, press: 0.35 },
  FF: { jaw: 0.12, tuck: 0.45, upper: 0.14, toward: 0.1 },
  TH: { jaw: 0.17, lower: 0.08, upper: 0.03, tongueOut: 0.3 },
  DD: { jaw: 0.16, lower: 0.09, upper: 0.03, spread: 0.08, tongueUp: 0.4 },
  kk: { jaw: 0.19, lower: 0.06, upper: 0.03 },
  CH: { jaw: 0.12, funnel: 0.4, pucker: 0.15, toward: 0.2 },
  SS: { jaw: 0.07, spread: 0.28, lower: 0.12, upper: 0.05 },
  RR: { jaw: 0.17, pucker: 0.35, funnel: 0.14, toward: 0.08 },
  aa: { jaw: 0.46, lower: 0.12, upper: 0.05 },
  E: { jaw: 0.3, spread: 0.22, lower: 0.12, upper: 0.06 },
  ih: { jaw: 0.18, spread: 0.28, lower: 0.1, upper: 0.05 },
  oh: { jaw: 0.38, funnel: 0.24, pucker: 0.3, toward: 0.14 },
  ou: { jaw: 0.16, pucker: 0.65, funnel: 0.2, toward: 0.14 },
};

export const MOUTH_PART_NAMES = Object.keys(MOUTH_PARTS) as MouthPart[];
/** `MOUTH_SHAPES` as rows of `VISEMES` by columns of `MOUTH_PART_NAMES`. */
const TABLE = VISEMES.map((v) => MOUTH_PART_NAMES.map((part) => MOUTH_SHAPES[v][part] ?? 0));
const VOWEL = VISEMES.map((v) => ['aa', 'E', 'ih', 'oh', 'ou'].includes(v));
const PP = VISEMES.indexOf('PP');
const FF = VISEMES.indexOf('FF');

const SHARPEN = 1.5;

const smooth = (v: number, from: number, to: number) => {
  const x = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

/**
 * The shape for one moment, into `out` in `MOUTH_PART_NAMES` order.
 *
 * `odds` are the sound's odds now, and `closing` the highest odds of [PP, FF]
 * within a few hundredths of a second. An averaged mouth never quite shuts,
 * and lips that miss a "b" are what reads as dubbed, so those two take over
 * rather than blend in. `loud` (0 to 1) opens vowels wider.
 */
export function shapeMouth(
  odds: ArrayLike<number>,
  closing: readonly [number, number],
  loud: number,
  out: Float32Array
): void {
  out.fill(0);
  const open = 0.75 + 0.45 * loud;
  // Between two likely sounds the mouth picks a side: an even mix mumbles.
  let sum = 0;
  for (let v = 0; v < TABLE.length; v += 1) sum += Math.pow(odds[v], SHARPEN);
  for (let v = 0; v < TABLE.length; v += 1) {
    const w = (Math.pow(odds[v], SHARPEN) / sum) * (VOWEL[v] ? open : 1);
    if (w < 0.004) continue;
    const row = TABLE[v];
    for (let i = 0; i < row.length; i += 1) out[i] += w * row[i];
  }
  const shut = smooth(closing[0], 0.18, 0.5);
  const tuck = smooth(closing[1], 0.25, 0.6) * (1 - shut);
  if (shut + tuck <= 0) return;
  for (let i = 0; i < out.length; i += 1)
    out[i] = out[i] * (1 - shut - tuck) + shut * TABLE[PP][i] + tuck * TABLE[FF][i];
}
