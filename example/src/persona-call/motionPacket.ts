/* eslint-disable no-bitwise -- a bit-packed wire format */
/**
 * The persona-motion packet: one participant's tracked face, head and hands
 * for one frame, as a fixed 319-byte little-endian datagram. Every packet
 * stands alone (no deltas), so a lost or reordered packet costs only its own
 * frame. Pure: encode/decode and the call-space conversions are unit tested.
 *
 * ## Call space
 *
 * Head and hand poses travel in one shared frame, the sender's seat frame:
 *
 * - Origin: the sender's viewer seat, `viewerSeat(anchor)` — the eye point
 *   `callSeats` places the viewer at (PERSONA_DISTANCE.home in front of the
 *   group centre, at its eye height). A sender sitting where the call put
 *   them has their head at (0, 0, 0).
 * - Axes: +Z is the way the seat faces (toward the call), +Y is world up,
 *   +X is the sender's left — the same axes as a persona's eye frame in
 *   handRig.ts, whose right is -X. Right-handed.
 * - Units: metres; rotations are unit quaternions (x, y, z, w) taking the
 *   call axes to the pose's own axes.
 * - Scale: life size. The receiver's renderer applies PERSONA_SCALE.
 *
 * The sender converts with `pointToCall`/`rotationToCall` (or `headToCall`,
 * `handToCall`) relative to its own viewer seat. The receiver places the
 * result with `pointFromCall`/`rotationFromCall` (or `headFromCall`,
 * `handFromCall`) relative to the seat the sender's persona occupies on its
 * device. Both are the same rigid yaw-and-translate map, so a right hand
 * raised in front of the sender is the persona's right hand raised in front
 * of the persona — which the remote viewer, facing the persona, sees on
 * their own left.
 *
 * ## Layout (little-endian, 319 bytes)
 *
 * | offset | bytes | field                                                     |
 * | -----: | ----: | --------------------------------------------------------- |
 * |      0 |     1 | version (1)                                               |
 * |      1 |     1 | flags: b0 head, b1 left hand, b2 right hand, b3 left      |
 * |        |       | wrist rotation, b4 right wrist rotation; b5-7 zero        |
 * |      2 |     4 | sender id, u32 (FNV-1a of the Fishjam peer id)            |
 * |      6 |     4 | session id, u32 (random per call join)                    |
 * |     10 |     4 | sequence, u32, wraps                                      |
 * |     14 |     4 | sender time, u32 ms of a monotonic clock, wraps           |
 * |     18 |    68 | face weights, u8 = round(w * 255), rig order              |
 * |     86 |     9 | face tracked mask, bit i = channel i; bits 68-71 zero     |
 * |     95 |     6 | head position, 3 x int16 mm                               |
 * |    101 |     4 | head rotation, smallest-three u32                         |
 * |    105 |   107 | left hand                                                 |
 * |    212 |   107 | right hand                                                |
 *
 * Hand block (107 bytes): wrist position 3 x int16 mm (6), wrist rotation
 * smallest-three (4), then a 776-bit LSB-first bitfield: a 26-bit joint mask
 * in XR_EXT_hand_tracking order (the wrist bit is always set: a hand without
 * a wrist is not sent), then 25 x 3 x 10-bit two's-complement offsets in mm
 * from the quantized wrist, for every joint except the wrist, in XR order.
 *
 * Smallest-three: bits 30-31 index of the dropped largest component (made
 * non-negative), then the other three in order at bits 20-29, 10-19, 0-9,
 * each mapping [0, 1023] onto [-1/sqrt2, 1/sqrt2]. Measured worst error 0.214deg
 * over 200,000 random rotations.
 *
 * Absent data is all zero bytes: untracked face weights, an absent head or
 * hand block, an absent joint's offset, an absent wrist rotation. `decode`
 * rejects a packet that breaks this, which catches most corruption.
 *
 * ## Trade-offs
 *
 * 26 joints x 2 hands with full rotations is 520 bytes at 10 bytes a joint,
 * so it cannot fit 320. Only the wrist carries a rotation; finger joints
 * carry position alone. That is what the receiver needs: `trackedHandPose`
 * retargets the rig from joint positions only, and a finger joint's
 * orientation follows from its bone direction and the palm. Joint radius is
 * not sent; the rig has its own. A joint more than 511 mm from its wrist is
 * anatomically impossible — a tracking glitch — and is sent as absent rather
 * than clamped. Head and wrist must lie within +/-32.767 m of the seat;
 * `encode` throws a RangeError otherwise, as it does for non-finite input.
 */

import { XR_HAND_JOINTS } from './gaussianPersona';
import { PERSONA_DISTANCE, type HeadPose, type PersonaPlacement, type Vec3 } from './layout';
import { MOUTH_PARTS } from './mouthShapes';
import { GNM68_MOUTH } from './speechAnim';
import type { HandFrame, JointSample } from './tracking';

export type Quat = [number, number, number, number];

export interface Pose {
  position: Vec3;
  rotation: Quat;
}

export interface HandMotion {
  /** 26 call-space positions in XR order; null where untracked. The wrist (index 1) is required. */
  joints: (Vec3 | null)[];
  /** The wrist's call-space rotation, null when tracking gave none. */
  wristRotation: Quat | null;
}

export interface FaceMotion {
  /** FACE_CHANNELS weights in [0, 1], head-v4 rig order (XR_ANDROID_face_tracking). */
  weights: Float32Array;
  /** One byte per channel; 1 = tracked. Untracked weights are 0. */
  tracked: Uint8Array;
}

export interface MotionFrame {
  sender: number;
  session: number;
  sequence: number;
  senderTimeMs: number;
  face: FaceMotion;
  head: Pose | null;
  left: HandMotion | null;
  right: HandMotion | null;
}

export const MOTION_PACKET_VERSION = 1;
export const MOTION_PACKET_BYTES = 319;
export const FACE_CHANNELS = 68;
export const HAND_JOINTS = XR_HAND_JOINTS.length;
export const WRIST = XR_HAND_JOINTS.indexOf('wrist');

const FLAG_HEAD = 1;
const FLAG_LEFT = 2;
const FLAG_RIGHT = 4;
const FLAG_LEFT_ROT = 8;
const FLAG_RIGHT_ROT = 16;
const FLAG_RESERVED = 0xe0;

const OFF_FACE = 18;
const OFF_MASK = OFF_FACE + FACE_CHANNELS;
const MASK_BYTES = Math.ceil(FACE_CHANNELS / 8);
const OFF_HEAD = OFF_MASK + MASK_BYTES;
const OFF_LEFT = OFF_HEAD + 10;
const HAND_BYTES = 107;
const OFF_RIGHT = OFF_LEFT + HAND_BYTES;

const OFFSET_BITS = 10;
const OFFSET_MAX = (1 << (OFFSET_BITS - 1)) - 1;
const POS_LIMIT = 32.767;

const SMALLEST_RANGE = Math.SQRT1_2;
const SMALLEST_STEPS = 1023;
/** Two quantization steps: a reconstructed largest may trail the others by rounding alone. */
const LARGEST_SLACK = (4 * SMALLEST_RANGE) / SMALLEST_STEPS;

/** GNM68 channels the speech mouth writes, as `driveGaussianPersonas` marks them tracked. */
export const SPEECH_MOUTH_CHANNELS: readonly number[] = [
  GNM68_MOUTH.jaw,
  GNM68_MOUTH.spread,
  GNM68_MOUTH.pucker,
  GNM68_MOUTH.upperLip,
  GNM68_MOUTH.lowerLip,
  GNM68_MOUTH.smile,
]
  .flatMap((refs) => (refs === undefined ? [] : Array.isArray(refs) ? refs : [refs]))
  .map((ref) => (typeof ref === 'number' ? ref : ref.index))
  .concat(Object.values(MOUTH_PARTS).flat())
  .filter((channel, i, all) => all.indexOf(channel) === i);

/**
 * The face to send without face tracking: only the audio-derived mouth
 * channels are tracked, so the receiver's idle motion drives the rest.
 */
export function speechOnlyFace(
  expression: readonly number[],
  channels: readonly number[] = SPEECH_MOUTH_CHANNELS
): FaceMotion {
  const weights = new Float32Array(FACE_CHANNELS);
  const tracked = new Uint8Array(FACE_CHANNELS);
  for (const c of channels) {
    if (!Number.isInteger(c) || c < 0 || c >= FACE_CHANNELS) continue;
    weights[c] = expression[c] ?? 0;
    tracked[c] = 1;
  }
  return { weights, tracked };
}

/** 32-bit FNV-1a over UTF-16 code units: a Fishjam peer id as the packet's sender id. */
export function peerHash(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// --- call space -----------------------------------------------------------

const rotateY = (v: Vec3, yaw: number): Vec3 => {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
};

const radians = (deg: number): number => (deg * Math.PI) / 180;

const yawQuat = (deg: number): Quat => {
  const half = radians(deg) / 2;
  return [0, Math.sin(half), 0, Math.cos(half)];
};

function qmul(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

const conj = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];

/** Rotates `v` by unit quaternion `q`. */
export function rotateByQuat(q: Quat, v: Vec3): Vec3 {
  const r = qmul(qmul(q, [v[0], v[1], v[2], 0]), conj(q));
  return [r[0], r[1], r[2]];
}

/**
 * The local user's seat: where `callSeats(anchor)` puts the viewer, facing
 * the group centre. The origin and axes of the call space this user sends in.
 */
export function viewerSeat(anchor: PersonaPlacement): PersonaPlacement {
  const yaw = radians(anchor.yaw);
  return {
    position: [
      anchor.position[0] + Math.sin(yaw) * PERSONA_DISTANCE.home,
      anchor.position[1],
      anchor.position[2] + Math.cos(yaw) * PERSONA_DISTANCE.home,
    ],
    yaw: anchor.yaw + 180,
  };
}

export function pointToCall(seat: PersonaPlacement, world: Vec3): Vec3 {
  return rotateY(
    [world[0] - seat.position[0], world[1] - seat.position[1], world[2] - seat.position[2]],
    -radians(seat.yaw)
  );
}

export function pointFromCall(seat: PersonaPlacement, call: Vec3): Vec3 {
  const d = rotateY(call, radians(seat.yaw));
  return [seat.position[0] + d[0], seat.position[1] + d[1], seat.position[2] + d[2]];
}

export function rotationToCall(seat: PersonaPlacement, world: Quat): Quat {
  return qmul(conj(yawQuat(seat.yaw)), world);
}

export function rotationFromCall(seat: PersonaPlacement, call: Quat): Quat {
  return qmul(yawQuat(seat.yaw), call);
}

const normalize3 = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** Rotation whose +Z is `forward` and +Y is `up` (orthonormalized). */
function lookRotation(forward: Vec3, up: Vec3): Quat {
  const z = normalize3(forward);
  const x = normalize3(cross(up, z));
  const y = cross(z, x);
  const [m00, m01, m02] = [x[0], y[0], z[0]];
  const [m10, m11, m12] = [x[1], y[1], z[1]];
  const [m20, m21, m22] = [x[2], y[2], z[2]];
  const trace = m00 + m11 + m22;
  let q: Quat;
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4];
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s];
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s];
  }
  return q;
}

/** A Viro camera pose as a call-space head pose; identity looks along +Z. */
export function headToCall(seat: PersonaPlacement, head: HeadPose): Pose {
  return {
    position: pointToCall(seat, head.position),
    rotation: rotationToCall(seat, lookRotation(head.forward, head.up)),
  };
}

/** A call-space head placed at `seat`, as the HeadPose `trackedHandPose` reads. */
export function headFromCall(seat: PersonaPlacement, head: Pose): HeadPose {
  const q = rotationFromCall(seat, head.rotation);
  return {
    position: pointFromCall(seat, head.position),
    forward: rotateByQuat(q, [0, 0, 1]),
    up: rotateByQuat(q, [0, 1, 0]),
  };
}

/** Viro's `ViroHandJoints` key for an OpenXR joint: `index-tip` → `indexTip`. */
const viroJointName = (joint: string): string =>
  joint.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

/** A tracked Viro hand in call space; null when untracked or without a wrist. */
export function handToCall(seat: PersonaPlacement, frame: HandFrame | null): HandMotion | null {
  if (!frame) return null;
  const wrist = frame.joints[viroJointName('wrist')];
  if (!wrist) return null;
  return {
    joints: XR_HAND_JOINTS.map((joint) => {
      const j = frame.joints[viroJointName(joint)];
      return j ? pointToCall(seat, j.position) : null;
    }),
    wristRotation: wrist.orientation ? rotationToCall(seat, wrist.orientation) : null,
  };
}

/**
 * A call-space hand placed at `seat`, as the Viro-named HandFrame
 * `trackedHandPose` reads. Only the wrist carries an orientation; radius is
 * not sent and reads 0.
 */
export function handFromCall(seat: PersonaPlacement, hand: HandMotion, at: number): HandFrame {
  const joints: Record<string, JointSample> = {};
  XR_HAND_JOINTS.forEach((joint, i) => {
    const p = hand.joints[i];
    if (!p) return;
    joints[viroJointName(joint)] = {
      position: pointFromCall(seat, p),
      orientation:
        i === WRIST && hand.wristRotation ? rotationFromCall(seat, hand.wristRotation) : undefined,
      radius: 0,
    };
  });
  return { joints, at };
}

// --- encoding -------------------------------------------------------------

function finite(...values: number[]): void {
  for (const v of values) {
    if (!Number.isFinite(v)) throw new RangeError('motion packet: non-finite value');
  }
}

function writePosition(view: DataView, at: number, p: Vec3): void {
  finite(p[0], p[1], p[2]);
  for (let i = 0; i < 3; i += 1) {
    if (Math.abs(p[i]) > POS_LIMIT) {
      throw new RangeError(`motion packet: position ${p[i]} m is outside +/-${POS_LIMIT} m`);
    }
    view.setInt16(at + i * 2, Math.round(p[i] * 1000), true);
  }
}

const readPosition = (view: DataView, at: number): Vec3 => [
  view.getInt16(at, true) / 1000,
  view.getInt16(at + 2, true) / 1000,
  view.getInt16(at + 4, true) / 1000,
];

function smallestThree(q: Quat): number {
  finite(q[0], q[1], q[2], q[3]);
  const len = Math.hypot(q[0], q[1], q[2], q[3]);
  if (len < 1e-6) throw new RangeError('motion packet: zero-length quaternion');
  let largest = 0;
  for (let i = 1; i < 4; i += 1) if (Math.abs(q[i]) > Math.abs(q[largest])) largest = i;
  const sign = q[largest] < 0 ? -1 : 1;
  let packed = largest << 30;
  let shift = 20;
  for (let i = 0; i < 4; i += 1) {
    if (i === largest) continue;
    const c = (sign * q[i]) / len;
    const u = Math.round(((c / SMALLEST_RANGE + 1) / 2) * SMALLEST_STEPS);
    packed |= Math.min(SMALLEST_STEPS, Math.max(0, u)) << shift;
    shift -= 10;
  }
  return packed >>> 0;
}

/** Null when the three components cannot be the small ones of a unit quaternion. */
function fromSmallestThree(packed: number): Quat | null {
  const largest = packed >>> 30;
  const small = [(packed >>> 20) & 1023, (packed >>> 10) & 1023, packed & 1023].map(
    (u) => ((u / SMALLEST_STEPS) * 2 - 1) * SMALLEST_RANGE
  );
  const sumSq = small[0] ** 2 + small[1] ** 2 + small[2] ** 2;
  if (sumSq > 1) return null;
  const big = Math.sqrt(1 - sumSq);
  if (big + LARGEST_SLACK < Math.max(...small.map(Math.abs))) return null;
  const q: number[] = [];
  let k = 0;
  for (let i = 0; i < 4; i += 1) q.push(i === largest ? big : small[k++]);
  const len = Math.hypot(q[0], q[1], q[2], q[3]);
  return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
}

function writeBits(bytes: Uint8Array, base: number, bit: number, value: number, n: number): void {
  for (let i = 0; i < n; i += 1) {
    if ((value >>> i) & 1) bytes[base + ((bit + i) >> 3)] |= 1 << ((bit + i) & 7);
  }
}

function readBits(bytes: Uint8Array, base: number, bit: number, n: number): number {
  let v = 0;
  for (let i = 0; i < n; i += 1) {
    if ((bytes[base + ((bit + i) >> 3)] >> ((bit + i) & 7)) & 1) v |= 1 << i;
  }
  return v >>> 0;
}

const HAND_BITS_AT = 10;
const OFFSETS_BIT = HAND_JOINTS;

function writeHand(bytes: Uint8Array, view: DataView, at: number, hand: HandMotion): void {
  if (hand.joints.length !== HAND_JOINTS) {
    throw new RangeError(`motion packet: a hand has ${HAND_JOINTS} joints`);
  }
  const wrist = hand.joints[WRIST];
  if (!wrist) throw new RangeError('motion packet: a sent hand needs its wrist');
  writePosition(view, at, wrist);
  if (hand.wristRotation) view.setUint32(at + 6, smallestThree(hand.wristRotation), true);
  const q = readPosition(view, at);
  const base = at + HAND_BITS_AT;
  writeBits(bytes, base, WRIST, 1, 1);
  let slot = 0;
  for (let j = 0; j < HAND_JOINTS; j += 1) {
    if (j === WRIST) continue;
    const p = hand.joints[j];
    if (p) {
      finite(p[0], p[1], p[2]);
      const d = [0, 1, 2].map((i) => Math.round((p[i] - q[i]) * 1000));
      if (d.every((v) => Math.abs(v) <= OFFSET_MAX)) {
        writeBits(bytes, base, j, 1, 1);
        d.forEach((v, i) =>
          writeBits(bytes, base, OFFSETS_BIT + (slot * 3 + i) * OFFSET_BITS, v, OFFSET_BITS)
        );
      }
    }
    slot += 1;
  }
}

/** One frame as a MOTION_PACKET_BYTES packet. Throws RangeError on input that cannot be sent. */
export function encode(frame: MotionFrame): Uint8Array {
  const bytes = new Uint8Array(MOTION_PACKET_BYTES);
  const view = new DataView(bytes.buffer);
  finite(frame.sender, frame.session, frame.sequence, frame.senderTimeMs);
  let flags = 0;
  if (frame.head) flags |= FLAG_HEAD;
  if (frame.left) flags |= FLAG_LEFT | (frame.left.wristRotation ? FLAG_LEFT_ROT : 0);
  if (frame.right) flags |= FLAG_RIGHT | (frame.right.wristRotation ? FLAG_RIGHT_ROT : 0);
  bytes[0] = MOTION_PACKET_VERSION;
  bytes[1] = flags;
  view.setUint32(2, frame.sender >>> 0, true);
  view.setUint32(6, frame.session >>> 0, true);
  view.setUint32(10, frame.sequence >>> 0, true);
  view.setUint32(14, Math.round(frame.senderTimeMs) >>> 0, true);

  const { weights, tracked } = frame.face;
  if (weights.length !== FACE_CHANNELS || tracked.length !== FACE_CHANNELS) {
    throw new RangeError(`motion packet: a face has ${FACE_CHANNELS} channels`);
  }
  for (let c = 0; c < FACE_CHANNELS; c += 1) {
    if (!tracked[c]) continue;
    finite(weights[c]);
    bytes[OFF_FACE + c] = Math.round(Math.min(1, Math.max(0, weights[c])) * 255);
    bytes[OFF_MASK + (c >> 3)] |= 1 << (c & 7);
  }

  if (frame.head) {
    writePosition(view, OFF_HEAD, frame.head.position);
    view.setUint32(OFF_HEAD + 6, smallestThree(frame.head.rotation), true);
  }
  if (frame.left) writeHand(bytes, view, OFF_LEFT, frame.left);
  if (frame.right) writeHand(bytes, view, OFF_RIGHT, frame.right);
  return bytes;
}

// --- decoding -------------------------------------------------------------

const allZero = (bytes: Uint8Array, from: number, length: number): boolean => {
  for (let i = from; i < from + length; i += 1) if (bytes[i] !== 0) return false;
  return true;
};

const signed = (v: number): number => (v > OFFSET_MAX ? v - (1 << OFFSET_BITS) : v);

function readHand(
  bytes: Uint8Array,
  view: DataView,
  at: number,
  hasRotation: boolean
): HandMotion | null {
  const base = at + HAND_BITS_AT;
  if (!readBits(bytes, base, WRIST, 1)) return null;
  const wrist = readPosition(view, at);
  const packed = view.getUint32(at + 6, true);
  let wristRotation: Quat | null = null;
  if (hasRotation) {
    wristRotation = fromSmallestThree(packed);
    if (!wristRotation) return null;
  } else if (packed !== 0) {
    return null;
  }
  const joints: (Vec3 | null)[] = [];
  let slot = 0;
  for (let j = 0; j < HAND_JOINTS; j += 1) {
    if (j === WRIST) {
      joints.push(wrist);
      continue;
    }
    const raw = [0, 1, 2].map((i) =>
      readBits(bytes, base, OFFSETS_BIT + (slot * 3 + i) * OFFSET_BITS, OFFSET_BITS)
    );
    slot += 1;
    if (!readBits(bytes, base, j, 1)) {
      if (raw.some((v) => v !== 0)) return null;
      joints.push(null);
      continue;
    }
    joints.push([
      wrist[0] + signed(raw[0]) / 1000,
      wrist[1] + signed(raw[1]) / 1000,
      wrist[2] + signed(raw[2]) / 1000,
    ]);
  }
  return { joints, wristRotation };
}

/**
 * A packet back as a frame, or null when it is not a well-formed packet of
 * this version. Never throws. The sender id is not checked against the room
 * here; the caller does that.
 */
export function decode(bytes: Uint8Array): MotionFrame | null {
  if (!(bytes instanceof Uint8Array) || bytes.length !== MOTION_PACKET_BYTES) return null;
  if (bytes[0] !== MOTION_PACKET_VERSION) return null;
  const flags = bytes[1];
  if (flags & FLAG_RESERVED) return null;
  if (flags & FLAG_LEFT_ROT && !(flags & FLAG_LEFT)) return null;
  if (flags & FLAG_RIGHT_ROT && !(flags & FLAG_RIGHT)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  const lastMaskBits = FACE_CHANNELS & 7;
  if (lastMaskBits && bytes[OFF_MASK + MASK_BYTES - 1] >> lastMaskBits) return null;
  const weights = new Float32Array(FACE_CHANNELS);
  const tracked = new Uint8Array(FACE_CHANNELS);
  for (let c = 0; c < FACE_CHANNELS; c += 1) {
    const on = (bytes[OFF_MASK + (c >> 3)] >> (c & 7)) & 1;
    const w = bytes[OFF_FACE + c];
    if (!on) {
      if (w !== 0) return null;
      continue;
    }
    tracked[c] = 1;
    weights[c] = w / 255;
  }

  let head: Pose | null = null;
  if (flags & FLAG_HEAD) {
    const rotation = fromSmallestThree(view.getUint32(OFF_HEAD + 6, true));
    if (!rotation) return null;
    head = { position: readPosition(view, OFF_HEAD), rotation };
  } else if (!allZero(bytes, OFF_HEAD, 10)) {
    return null;
  }

  const hand = (flag: number, rotFlag: number, at: number): HandMotion | null | undefined => {
    if (!(flags & flag)) return allZero(bytes, at, HAND_BYTES) ? null : undefined;
    return readHand(bytes, view, at, (flags & rotFlag) !== 0) ?? undefined;
  };
  const left = hand(FLAG_LEFT, FLAG_LEFT_ROT, OFF_LEFT);
  const right = hand(FLAG_RIGHT, FLAG_RIGHT_ROT, OFF_RIGHT);
  if (left === undefined || right === undefined) return null;

  return {
    sender: view.getUint32(2, true),
    session: view.getUint32(6, true),
    sequence: view.getUint32(10, true),
    senderTimeMs: view.getUint32(14, true),
    face: { weights, tracked },
    head,
    left,
    right,
  };
}
