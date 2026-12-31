/**
 * Persona hands: the pose a hand rig (hand-rig.json beside hand-rig.bin) is
 * drawn in, from tracking when the user's hands are tracked and from
 * conversational gestures otherwise. The splat pass skins the rig natively;
 * this module solves the bones and packs the pose it takes.
 *
 * Frames: a hand is posed in its persona's eye frame, in metres at life size
 * (the pass's persona-to-world matrix adds the persona's scale). The eye
 * frame faces +Z, so the persona's right is -X. Each hand is solved as a
 * right hand; the left hand is the mirror image (x -> -x) of a right-hand
 * pose, which is how the rig, a right hand, draws it.
 *
 * The finger model, chain composition and 0.875 rig scale follow the rig's
 * own gesture.py.
 */
import { HAND_POSE_FLOATS } from '@viro-external/splat-pass';

import type { HeadPose, PersonaPlacement, Vec3 } from './layout';
import type { HandFrame } from './tracking';

/** Row-major 3x3. */
export type Mat3 = readonly number[];

export interface HandRigJoints {
  /** 22 joints in millimetres: elbow, wrist, then thumb, index, middle, ring and little, 4 each. */
  joints: readonly Vec3[];
}

export interface HandPose {
  /** 0 hides the hand; 1 draws it fully. */
  opacity: number;
  /** Wrist in the persona's eye frame, metres, in the hand's own right-hand space. */
  wrist: Vec3;
  /** Rest rig to posed rig. */
  hand: Mat3;
  /** Forearm rotation; the rig blends to it below the wrist. */
  arm: Mat3;
  /** Each bone's posed rotation, in rig space. */
  bones: readonly Mat3[];
}

/** The rig's model scale, millimetres to metres (gesture.py draws it at 0.875). */
export const HAND_RIG_SCALE = 0.875 * 0.001;
const BONES = 20;
const DIGITS = 5;

export const IDENTITY: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const MIRROR_X: Mat3 = [-1, 0, 0, 0, 1, 0, 0, 0, 1];

export function parseHandRigJoints(json: unknown): HandRigJoints {
  const joints = (json as { joints?: unknown })?.joints;
  if (
    !Array.isArray(joints) ||
    joints.length !== 22 ||
    !joints.every((j) => Array.isArray(j) && j.length === 3 && j.every((v) => Number.isFinite(v)))
  ) {
    throw new Error('hand rig joints must be 22 [x, y, z] millimetre triples');
  }
  return { joints: joints as Vec3[] };
}

// --- small linear algebra -------------------------------------------------

export function mul(a: Mat3, b: Mat3): Mat3 {
  const out = new Array<number>(9);
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      out[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    }
  }
  return out;
}

export function apply(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

const transpose = (m: Mat3): Mat3 => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
const smooth = (x: number): number => {
  const y = Math.min(1, Math.max(0, x));
  return y * y * (3 - 2 * y);
};

/** scipy's `Rotation.from_euler('xyz', [x, y, z], degrees=True)`: extrinsic X, then Y, then Z. */
export function rotXYZ(x: number, y: number, z: number): Mat3 {
  const [a, b, c] = [x, y, z].map((d) => (d * Math.PI) / 180);
  const rx: Mat3 = [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
  const ry: Mat3 = [Math.cos(b), 0, Math.sin(b), 0, 1, 0, -Math.sin(b), 0, Math.cos(b)];
  const rz: Mat3 = [Math.cos(c), -Math.sin(c), 0, Math.sin(c), Math.cos(c), 0, 0, 0, 1];
  return mul(rz, mul(ry, rx));
}

/** The rotation taking unit direction `a` onto unit direction `b`, with no twist about them. */
export function rotBetween(a: Vec3, b: Vec3): Mat3 {
  const v = cross(a, b);
  const c = dot(a, b);
  if (c < -0.999999) {
    // Opposite: half a turn about any axis perpendicular to `a`.
    const axis = norm(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]));
    const [x, y, z] = axis;
    return [
      2 * x * x - 1,
      2 * x * y,
      2 * x * z,
      2 * x * y,
      2 * y * y - 1,
      2 * y * z,
      2 * x * z,
      2 * y * z,
      2 * z * z - 1,
    ];
  }
  const k = 1 / (1 + c);
  return [
    v[0] * v[0] * k + c,
    v[0] * v[1] * k - v[2],
    v[0] * v[2] * k + v[1],
    v[1] * v[0] * k + v[2],
    v[1] * v[1] * k + c,
    v[1] * v[2] * k - v[0],
    v[2] * v[0] * k - v[1],
    v[2] * v[1] * k + v[0],
    v[2] * v[2] * k + c,
  ];
}

/** A rotation whose columns are the rig's x (thumb side), y (fingers) and z (palm normal). */
export function frameFrom(fingers: Vec3, palm: Vec3): Mat3 {
  const y = norm(fingers);
  const z = norm(sub(palm, [y[0] * dot(palm, y), y[1] * dot(palm, y), y[2] * dot(palm, y)]));
  const x = cross(y, z);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

type Quat = [number, number, number, number];

function toQuat(m: Mat3): Quat {
  const t = m[0] + m[4] + m[8];
  let q: Quat;
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    q = [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4];
  } else if (m[0] > m[4] && m[0] > m[8]) {
    const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2;
    q = [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s];
  } else if (m[4] > m[8]) {
    const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2;
    q = [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s];
  } else {
    const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2;
    q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s];
  }
  return q;
}

function fromQuat([x, y, z, w]: Quat): Mat3 {
  return [
    1 - 2 * (y * y + z * z),
    2 * (x * y - z * w),
    2 * (x * z + y * w),
    2 * (x * y + z * w),
    1 - 2 * (x * x + z * z),
    2 * (y * z - x * w),
    2 * (x * z - y * w),
    2 * (y * z + x * w),
    1 - 2 * (x * x + y * y),
  ];
}

/** Shortest-path blend between two rotations. */
export function slerp(a: Mat3, b: Mat3, t: number): Mat3 {
  const qa = toQuat(a);
  let qb = toQuat(b);
  let d = qa[0] * qb[0] + qa[1] * qb[1] + qa[2] * qb[2] + qa[3] * qb[3];
  if (d < 0) {
    qb = [-qb[0], -qb[1], -qb[2], -qb[3]];
    d = -d;
  }
  if (d > 0.9995) {
    const q = qa.map((v, i) => lerp(v, qb[i], t)) as Quat;
    const l = Math.hypot(...q);
    return fromQuat(q.map((v) => v / l) as Quat);
  }
  const th = Math.acos(d);
  const sa = Math.sin((1 - t) * th) / Math.sin(th);
  const sb = Math.sin(t * th) / Math.sin(th);
  return fromQuat(qa.map((v, i) => v * sa + qb[i] * sb) as Quat);
}

// --- the rig ---------------------------------------------------------------

/** Pivot joint of bone `k` (digit * 4 + segment). */
const pivotOf = (rig: HandRigJoints, k: number): Vec3 => rig.joints[k + 2];

/**
 * Bone transforms for posed bone rotations, as gesture.py chains them: each
 * bone turns about its pivot, which its parent has already moved.
 * Returns [rotation, offset (mm)] per bone.
 */
export function chainBones(
  rig: HandRigJoints,
  hand: Mat3,
  bones: readonly Mat3[]
): Array<[Mat3, Vec3]> {
  const out: Array<[Mat3, Vec3]> = [];
  for (let digit = 0; digit < DIGITS; digit += 1) {
    let parent = hand;
    let offset: Vec3 = [0, 0, 0];
    for (let seg = 0; seg < 4; seg += 1) {
      const k = digit * 4 + seg;
      const pivot = pivotOf(rig, k);
      const moved = apply(parent, pivot);
      const anchor: Vec3 = [moved[0] + offset[0], moved[1] + offset[1], moved[2] + offset[2]];
      const R = bones[k];
      const turned = apply(R, pivot);
      offset = [anchor[0] - turned[0], anchor[1] - turned[1], anchor[2] - turned[2]];
      out.push([R, offset]);
      parent = R;
    }
  }
  return out;
}

/**
 * Bone rotations from gesture.py's finger model: `opening` 0 (curled) to 1
 * (open), `flutter` seconds for its small living motion, `spreadScale` for
 * how far the fingers fan.
 */
export function gestureBones(
  hand: Mat3,
  opening: number,
  flutter: number,
  spreadScale = 1
): Mat3[] {
  const bones: Mat3[] = [];
  const digits: Array<[number, number]> = [
    [0, 0],
    [-13, 1],
    [-6, 3],
    [1, 8],
    [7, 14],
  ];
  digits.forEach(([spread, bias], digit) => {
    const t = flutter - 0.029 * digit;
    const curl = bias + 28 * (1 - opening) + 1.9 * (1 + Math.sin(t * 7.1 + digit * 0.63));
    let R = hand;
    for (let seg = 0; seg < 4; seg += 1) {
      let local: [number, number, number];
      if (digit === 0) {
        local = (
          [
            [2, 11 * opening, opening],
            [1, 3 + 10 * (1 - opening), -5],
            [2, 8 * (1 - opening), -1],
            [0, 0, 0],
          ] as Array<[number, number, number]>
        )[seg];
      } else {
        local = (
          [
            [0.6 * curl, 0, spread * spreadScale * (0.36 + 0.64 * opening)],
            [0.87 * curl, 0, 0],
            [0.53 * curl, 0, 0],
            [0, 0, 0],
          ] as Array<[number, number, number]>
        )[seg];
      }
      R = mul(R, rotXYZ(...local));
      bones.push(R);
    }
  });
  return bones;
}

// --- tracking ----------------------------------------------------------------

/** OpenXR joints (Viro's camelCase names) matching each rig bone's pivot, then its tip. */
const TRACKED_CHAINS: readonly (readonly string[])[] = [
  ['thumbMetacarpal', 'thumbProximal', 'thumbDistal', 'thumbTip'],
  ['indexProximal', 'indexIntermediate', 'indexDistal', 'indexTip'],
  ['middleProximal', 'middleIntermediate', 'middleDistal', 'middleTip'],
  ['ringProximal', 'ringIntermediate', 'ringDistal', 'ringTip'],
  ['littleProximal', 'littleIntermediate', 'littleDistal', 'littleTip'],
];

/**
 * A world point in the user's body frame mapped onto a persona's eye frame:
 * relative to the user's eyes, turned with their heading (not their pitch),
 * so a hand held in front of the user is held in front of the persona.
 */
export function userToPersona(head: HeadPose, world: Vec3): Vec3 {
  const f = norm([head.forward[0], 0, head.forward[2]]);
  const up: Vec3 = [0, 1, 0];
  const right = cross(f, up);
  const d = sub(world, head.position);
  // The persona faces +Z, so its right is -X.
  return [-dot(d, right), dot(d, up), dot(d, f)];
}

/**
 * A tracked hand retargeted onto the rig: the wrist where the user's is, the
 * palm turned as theirs is (from joint positions, so it holds for either
 * hand) and each bone pointing along the user's. Null when a needed joint is
 * missing. `side` 'left' mirrors the hand into right-hand space.
 */
export function trackedHandPose(
  rig: HandRigJoints,
  frame: HandFrame,
  head: HeadPose,
  side: 'right' | 'left'
): HandPose | null {
  const at = (name: string): Vec3 | null => {
    const j = frame.joints[name];
    if (!j) return null;
    const p = userToPersona(head, j.position);
    return side === 'left' ? [-p[0], p[1], p[2]] : p;
  };
  const wrist = at('wrist');
  const middle = at('middleProximal');
  const index = at('indexProximal');
  const little = at('littleProximal');
  if (!wrist || !middle || !index || !little) return null;

  const restFrame = frameFrom(
    sub(pivotOf(rig, 8), rig.joints[1]),
    cross(sub(pivotOf(rig, 4), pivotOf(rig, 16)), sub(pivotOf(rig, 8), rig.joints[1]))
  );
  const trackedFrame = frameFrom(sub(middle, wrist), cross(sub(index, little), sub(middle, wrist)));
  const hand = mul(trackedFrame, transpose(restFrame));

  const bones: Mat3[] = [];
  for (let digit = 0; digit < DIGITS; digit += 1) {
    const chain = TRACKED_CHAINS[digit].map(at);
    let parent = hand;
    for (let seg = 0; seg < 4; seg += 1) {
      const k = digit * 4 + seg;
      const from = chain[seg];
      const to = seg < 3 ? chain[seg + 1] : null;
      if (seg < 3 && from && to) {
        const rest = norm(apply(parent, sub(pivotOf(rig, k + 1), pivotOf(rig, k))));
        parent = mul(rotBetween(rest, norm(sub(to, from))), parent);
      }
      bones.push(parent);
    }
  }
  return { opacity: 1, wrist, hand, arm: hand, bones };
}

// --- gestures ----------------------------------------------------------------

export interface GestureInput {
  /** Media-clock seconds. */
  t: number;
  /** Whether this persona is talking. */
  speaking: boolean;
  /** Speech envelope, 0..1. */
  energy: number;
}

export interface HandGestures {
  sample(input: GestureInput): { right: HandPose; left: HandPose };
}

type Phrase = {
  start: number;
  end: number;
  right: boolean;
  left: boolean;
  lift: number;
  reach: number;
};

/** Hands out of view, hanging below the bust. */
const REST_WRIST: Vec3 = [-0.17, -0.66, 0.1];
/** Where explaining hands rise to: in front of the chest, where the bust fades. */
const GESTURE_WRIST: Vec3 = [-0.12, -0.2, 0.15];
/** Hanging, palm toward the body. */
const REST_HAND = frameFrom([0, -1, 0.15], [1, 0, 0]);
/** Open and offering: fingers forward and out, palm up and in. */
const GESTURE_HAND = frameFrom([-0.5, 0.45, 0.65], [0.35, 0.9, -0.25]);

/**
 * Conversational hand gestures for a persona nobody tracks. While it talks,
 * both hands, or one in turn, rise into view for a phrase of two to three seconds, open
 * as if explaining, and beat with the speech's stresses; between phrases and
 * while it listens they rest out of view. Deterministic for a seed.
 */
export function createHandGestures(rig: HandRigJoints, seed: number): HandGestures {
  let rng = (seed * 2654435761) >>> 0 || 1;
  const random = () => {
    rng = (Math.imul(rng, 1103515245) + 12345) >>> 0;
    return (rng >>> 8) / 0x1000000;
  };
  let phrase: Phrase | null = null;
  let single: 'right' | 'left' = random() < 0.5 ? 'right' : 'left';
  let nextAt = 0.6 + random();
  let energy = 0;
  let lastT: number | null = null;

  const hand = (
    t: number,
    raised: number,
    beat: number,
    mirrorSeed: number,
    p: Phrase | null
  ): HandPose => {
    const sway = Math.sin(t * 0.9 + mirrorSeed) * 6;
    const target: Vec3 = [
      GESTURE_WRIST[0] + (p ? p.reach : 0),
      GESTURE_WRIST[1] + (p ? p.lift : 0) - 0.025 * beat,
      GESTURE_WRIST[2],
    ];
    const wrist = lerp3(REST_WRIST, target, raised);
    const pose = mul(rotXYZ(-10 * beat, sway * raised, 0), slerp(REST_HAND, GESTURE_HAND, raised));
    const opening = lerp(0.35, 0.75 + 0.25 * beat, raised);
    const bones = gestureBones(pose, opening, t + mirrorSeed);
    return { opacity: smooth(raised * 2.2 - 0.15), wrist, hand: pose, arm: pose, bones };
  };

  return {
    sample({ t, speaking, energy: e }) {
      const dt = lastT === null ? 0 : Math.max(0, Math.min(0.1, t - lastT));
      lastT = t;
      // Beats follow rises in the envelope, with a fast attack and slow release.
      const prev = energy;
      energy += (e - energy) * (e > energy ? Math.min(1, dt * 18) : Math.min(1, dt * 4));
      const beat = Math.min(1, Math.max(0, (energy - prev) * 25 + energy * 0.6));

      if (phrase && t >= phrase.end) phrase = null;
      if (phrase && !speaking && t < phrase.end - 0.5 && t > phrase.start + 0.8) {
        phrase.end = t + 0.5;
      }
      if (!phrase && speaking && t >= nextAt) {
        const kind = random();
        if (kind >= 0.6) single = single === 'right' ? 'left' : 'right';
        phrase = {
          start: t,
          end: t + 1.8 + random() * 1.4,
          // Mostly both hands; a one-handed phrase takes the hand that sat out last.
          right: kind < 0.6 || single === 'right',
          left: kind < 0.6 || single === 'left',
          lift: (random() - 0.5) * 0.08,
          reach: (random() - 0.5) * 0.06,
        };
        nextAt = phrase.end + 0.8 + random() * 1.7;
      }
      const raised = phrase
        ? smooth((t - phrase.start) / 0.45) * (1 - smooth((t - (phrase.end - 0.5)) / 0.5))
        : 0;
      return {
        right: hand(t, phrase?.right ? raised : 0, beat, 0, phrase),
        left: hand(t, phrase?.left ? raised : 0, beat * 0.8, 1.7, phrase),
      };
    },
  };
}

// --- packing -----------------------------------------------------------------

/** Persona eye frame to world: the persona's yaw and scale, at its eye point. */
export function personaToWorld(p: PersonaPlacement, scale: number): number[] {
  const yaw = (p.yaw * Math.PI) / 180;
  const c = Math.cos(yaw) * scale;
  const s = Math.sin(yaw) * scale;
  return [c, 0, s, p.position[0], 0, scale, 0, p.position[1], -s, 0, c, p.position[2]];
}

/**
 * One `setSplatHandPose` pose for both hands. `bodyOffset` moves the head
 * bundle's space into the persona frame (minus its eye anchor), where the
 * rig's body splats are drawn.
 */
export function packHandPose(
  rig: HandRigJoints,
  toWorld: readonly number[],
  bodyOffset: readonly [number, number, number],
  right: HandPose,
  left: HandPose
): Float32Array {
  const out = new Float32Array(HAND_POSE_FLOATS);
  out.set(toWorld, 0);
  out.set(bodyOffset, 12);
  let at = 15;
  (
    [
      [right, IDENTITY],
      [left, MIRROR_X],
    ] as Array<[HandPose, Mat3]>
  ).forEach(([pose, mirror]) => {
    out[at] = pose.opacity;
    const wrist = apply(mirror, pose.wrist);
    for (let r = 0; r < 3; r += 1) {
      out[at + 1 + r * 4] = mirror[r * 3] * HAND_RIG_SCALE;
      out[at + 2 + r * 4] = mirror[r * 3 + 1] * HAND_RIG_SCALE;
      out[at + 3 + r * 4] = mirror[r * 3 + 2] * HAND_RIG_SCALE;
      out[at + 4 + r * 4] = wrist[r];
    }
    out.set(pose.hand, at + 13);
    out.set(pose.arm, at + 22);
    chainBones(rig, pose.hand, pose.bones).forEach(([R, o], k) => {
      out.set(R, at + 31 + k * 12);
      out.set(o, at + 31 + k * 12 + 9);
    });
    at += 1 + 12 + 9 + 9 + BONES * 12;
  });
  return out;
}
