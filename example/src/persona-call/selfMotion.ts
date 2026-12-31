/**
 * The user's own persona, driven by the user: the headset's pose turns its
 * head and the eye-gaze ray's hit point aims its eyes. Both read in the
 * user's viewer seat (`viewerSeat(anchor)`, +Z toward the personas), the same
 * call space the motion channel sends, so the self persona moves as the
 * remote side sees it move.
 */
import type { EyeDirection, GazeSample, PoseSample } from 'gaussianexpo';

import type { HeadPose, PersonaPlacement, Vec3 } from './layout';
import { headToCall, viewerSeat } from './motionPacket';
import { scaledAxis } from './remoteMotion';

/** A gaze hit older than this, in seconds, no longer aims the eyes. */
export const GAZE_STALE_S = 0.35;
/** Eye limits, radians: GaussianExpo clamps too, this keeps rest smooth. */
const EYE_YAW = 0.6;
const EYE_PITCH = 0.45;

export interface GazeHit {
  point: Vec3;
  at: number;
}

export interface SelfDriveInput {
  pose?: PoseSample;
  gaze?: GazeSample;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));

/**
 * Eye direction in the head's frame toward `point`: positive yaw turns
 * toward the head's left (+X of a persona facing +Z), positive pitch looks up.
 */
export function eyeDirectionTo(head: HeadPose, point: Vec3): EyeDirection | null {
  const d = sub(point, head.position);
  const left = cross(head.up, head.forward);
  const z = dot(d, head.forward);
  if (!(z > 0.05)) return null;
  const x = dot(d, left);
  const y = dot(d, head.up);
  return {
    yawRadians: clamp(Math.atan2(x, z), EYE_YAW),
    pitchRadians: clamp(Math.atan2(y, Math.hypot(x, z)), EYE_PITCH),
  };
}

/**
 * Driver input from the user's head and gaze. A missing head leaves the
 * pose untracked (idle motion fills it); a missing or stale gaze hit leaves
 * the eyes to the pose and the caller's look direction.
 */
export function selfDriveInput(
  head: HeadPose | null,
  gaze: GazeHit | null,
  now: number,
  anchor: PersonaPlacement,
  rig: { jointNames: readonly string[] }
): SelfDriveInput {
  const out: SelfDriveInput = {};
  if (!head) return out;
  const headJoint = rig.jointNames.indexOf('head');
  if (headJoint >= 0) {
    const rotations = new Float32Array(rig.jointNames.length * 3);
    rotations.set(scaledAxis(headToCall(viewerSeat(anchor), head).rotation, 1), headJoint * 3);
    out.pose = { rotations: rotations.buffer };
  }
  if (gaze && now - gaze.at <= GAZE_STALE_S) {
    const eye = eyeDirectionTo(head, gaze.point);
    if (eye) out.gaze = { left: eye, right: eye };
  }
  return out;
}
