/**
 * Both ends of the persona-motion channel as pure functions. The sender turns
 * the local user's real tracking into one `LocalMotion` per tick; the
 * receiver turns a motion buffer sample into GaussianExpo driver input and
 * splat hand poses for the persona of the peer who sent it.
 */

import type { FaceSample, PoseSample } from 'gaussianexpo';

import { slerp as slerpMat, trackedHandPose, type HandPose, type HandRigJoints } from './handRig';
import type { HeadPose, PersonaPlacement } from './layout';
import type { LocalMotion } from './motionChannel';
import type { MotionHandPose, MotionSample, Quat } from './motionBuffer';
import {
  FACE_CHANNELS,
  handFromCall,
  handToCall,
  headFromCall,
  headToCall,
  speechOnlyFace,
  viewerSeat,
  type FaceMotion,
} from './motionPacket';
import type { HandFrame } from './tracking';

export const MOTION_SEND_HZ = 30;

/** Paces a send to `hz` on average from a faster frame loop; skips rather than bursts after a stall. */
export function createMotionPacer(hz = MOTION_SEND_HZ): { due(nowMs: number): boolean } {
  const period = 1000 / hz;
  let next: number | null = null;
  return {
    due(nowMs) {
      if (next === null || nowMs - next >= period) {
        next = nowMs + period;
        return true;
      }
      if (nowMs < next) return false;
      next += period;
      return true;
    },
  };
}

/**
 * The face to send. No face tracker feeds this app, so the only real face
 * signal is the mouth derived from the local mic: with it, only the mouth
 * channels are tracked; without it, nothing is. `face`, when given, is that
 * mouth with the smile and brows that go with it.
 */
export function localFace(
  micMouth: readonly number[] | null,
  face?: { weights: Float32Array; tracked: Uint8Array }
): FaceMotion {
  if (micMouth && face)
    return { weights: new Float32Array(face.weights), tracked: new Uint8Array(face.tracked) };
  return micMouth
    ? speechOnlyFace(micMouth)
    : { weights: new Float32Array(FACE_CHANNELS), tracked: new Uint8Array(FACE_CHANNELS) };
}

/** The local user's tracked head and hands in call space, relative to their viewer seat. */
export function localMotion(input: {
  anchor: PersonaPlacement;
  head: HeadPose | null;
  left: HandFrame | null;
  right: HandFrame | null;
  face: FaceMotion;
}): LocalMotion {
  const seat = viewerSeat(input.anchor);
  return {
    face: input.face,
    head: input.head ? headToCall(seat, input.head) : null,
    left: handToCall(seat, input.left),
    right: handToCall(seat, input.right),
  };
}

const IDENTITY: Quat = [0, 0, 0, 1];

/**
 * `q` eased from identity by `weight`, as a scaled axis (axis times angle,
 * radians) on the shorter arc.
 */
export function scaledAxis(q: Quat, weight: number): [number, number, number] {
  const sign = q[3] < 0 ? -1 : 1;
  const v = [q[0] * sign, q[1] * sign, q[2] * sign];
  const s = Math.hypot(v[0], v[1], v[2]);
  if (s < 1e-9 || weight <= 0) return [0, 0, 0];
  const angle = 2 * Math.atan2(s, q[3] * sign) * Math.min(1, weight);
  return [(v[0] / s) * angle, (v[1] / s) * angle, (v[2] / s) * angle];
}

export interface RemoteDriveInput {
  face?: FaceSample;
  pose?: PoseSample;
  /** How much the sender's tracked head leads, 0..1; idle gaze rest yields to it. */
  headWeight: number;
}

/**
 * Driver input from a motion sample. Face channels the sender tracked win;
 * the rest stay untracked so idle motion fills them, and the buffer has
 * already eased a lost face to neutral before untracking it. The tracked
 * head turns the rig's `head` joint, eased toward rest by its part weight,
 * and idle head motion composes on top of it in the driver. Call space and
 * the head joint share axes (+Y up, +Z forward), as GaussianExpo's own idle
 * head rotation assumes.
 */
export function remoteDriveInput(
  sample: MotionSample,
  rig: { jointNames: readonly string[]; expressionCount: number }
): RemoteDriveInput {
  const frame = sample.frame;
  if (!frame || sample.weight <= 0) return { headWeight: 0 };
  const out: RemoteDriveInput = { headWeight: 0 };
  const { weights, tracked } = frame.face;
  if (rig.expressionCount === weights.length && tracked.some((t) => t !== 0)) {
    out.face = {
      weights: new Float32Array(weights).buffer,
      trackedChannels: new Uint8Array(tracked).buffer,
    };
  }
  const headJoint = rig.jointNames.indexOf('head');
  if (frame.head && headJoint >= 0) {
    const rotations = new Float32Array(rig.jointNames.length * 3);
    rotations.set(scaledAxis(frame.head.rotation, frame.head.weight), headJoint * 3);
    out.pose = { rotations: rotations.buffer };
    out.headWeight = frame.head.weight;
  }
  return out;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** `a` toward `b` by `t`: wrist and opacity lerp, rotations slerp. */
export function blendHandPose(a: HandPose, b: HandPose, t: number): HandPose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  return {
    opacity: lerp(a.opacity, b.opacity, t),
    wrist: [
      lerp(a.wrist[0], b.wrist[0], t),
      lerp(a.wrist[1], b.wrist[1], t),
      lerp(a.wrist[2], b.wrist[2], t),
    ],
    hand: slerpMat(a.hand, b.hand, t),
    arm: slerpMat(a.arm, b.arm, t),
    bones: b.bones.map((bone, k) => slerpMat(a.bones[k] ?? bone, bone, t)),
  };
}

/**
 * The remote persona's hands: each tracked hand retargeted at `seat`,
 * relative to the sender's head heading as the self persona's are, and
 * blended with its idle gesture by the hand's presence. An untracked hand
 * is the gesture alone.
 */
export function remoteHandPoses(
  sample: MotionSample,
  rig: HandRigJoints,
  seat: PersonaPlacement,
  atSeconds: number,
  gestured: { right: HandPose; left: HandPose }
): { right: HandPose; left: HandPose } {
  const frame = sample.frame;
  if (!frame) return gestured;
  const head = headFromCall(seat, {
    position: frame.head?.position ?? [0, 0, 0],
    rotation: frame.head?.rotation ?? IDENTITY,
  });
  const side = (which: 'right' | 'left', hand: MotionHandPose | null): HandPose => {
    if (!hand || hand.weight <= 0) return gestured[which];
    const tracked = trackedHandPose(
      rig,
      handFromCall(seat, { joints: hand.joints, wristRotation: hand.wristRotation }, atSeconds),
      head,
      which
    );
    return tracked ? blendHandPose(gestured[which], tracked, hand.weight) : gestured[which];
  };
  return { right: side('right', frame.right), left: side('left', frame.left) };
}
