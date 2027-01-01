/**
 * Named ARKit face weights onto the persona's 68 OpenXR face channels.
 *
 * Audio2Face-3D and Natalie's emotion presets both speak ARKit names. The
 * pairs are GaussianExpo's own (`sidecar/ace/bake.py`): a mapping by meaning,
 * not a fitted one. Weights are looked up by name and never by index, because
 * Audio2Face's order and its set of shapes are its own.
 */
import { FACE_CHANNELS } from './motionPacket';

/** A sparse set of named ARKit weights, 0 to 1. */
export type ArkitShape = Readonly<Record<string, number>>;

const PAIRED: Record<string, readonly [left: number, right: number]> = {
  browDown: [0, 1],
  cheekSquint: [4, 5],
  mouthDimple: [10, 11],
  eyeBlink: [12, 13],
  eyeSquint: [28, 29],
  mouthFrown: [30, 31],
  mouthSmile: [32, 33],
  mouthPress: [38, 39],
  mouthStretch: [42, 43],
  mouthLowerDown: [51, 52],
  noseSneer: [55, 56],
  browOuterUp: [57, 58],
  eyeWide: [59, 60],
  mouthUpperUp: [61, 62],
};
const SINGLE: Record<string, readonly number[]> = {
  cheekPuff: [2, 3],
  mouthShrugLower: [8],
  mouthShrugUpper: [9],
  browInnerUp: [22, 23],
  jawOpen: [24],
  jawLeft: [25],
  jawRight: [26],
  jawForward: [27],
  mouthFunnel: [34, 35, 36, 37],
  mouthPucker: [40, 41],
  mouthRollLower: [44, 46],
  mouthRollUpper: [45, 47],
  mouthClose: [50],
  mouthLeft: [53],
  mouthRight: [54],
  tongueOut: [63],
};

const BY_NAME = new Map<string, readonly number[]>();
for (const [name, channels] of Object.entries(SINGLE)) BY_NAME.set(name.toLowerCase(), channels);
for (const [name, [left, right]] of Object.entries(PAIRED)) {
  BY_NAME.set(`${name}Left`.toLowerCase(), [left]);
  BY_NAME.set(`${name}Right`.toLowerCase(), [right]);
}

const NONE: readonly number[] = [];

/** The rig channels an ARKit name moves; empty for one the rig has no answer to. */
export function channelsFor(name: string): readonly number[] {
  return BY_NAME.get(name.toLowerCase()) ?? NONE;
}

/** Raises `out` to at least `shape`, channel by channel. */
export function raiseShape(out: Float32Array, shape: ArkitShape, scale = 1): void {
  for (const name in shape) {
    const w = shape[name] * scale;
    if (!(w > 0)) continue;
    for (const c of channelsFor(name)) if (w > out[c]) out[c] = Math.min(1, w);
  }
}

export const RIG_CHANNELS = FACE_CHANNELS;
