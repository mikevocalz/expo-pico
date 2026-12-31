/**
 * Per-frame tracking feeds, held in module singletons rather than the
 * Zustand store: the camera pose arrives every rendered frame and hand
 * joints arrive per tracked frame, and routing them through React state
 * would re-render at XR rates. The scene writes, the animation seam and
 * placement actions read. `useShowcase`-facing components never see this.
 */

import type { HeadPose, Vec3 } from './layout';

export interface JointSample {
  position: Vec3;
  orientation?: [number, number, number, number];
  radius: number;
}

export interface HandFrame {
  /** OpenXR joint name → sample; from Viro's ViroHandJoints. */
  joints: Record<string, JointSample>;
  /** Media-clock seconds this frame was sampled at. */
  at: number;
}

/** Camera pose, freshest first. `null` until the first transform event. */
export const headBus: { pose: HeadPose | null } = { pose: null };

/** Tracked hands, freshest first. A hand entry is null when untracked. */
export const handBus: { left: HandFrame | null; right: HandFrame | null } = {
  left: null,
  right: null,
};

/** Where the eye-gaze ray last hit the scene, on the driver clock. */
export const gazeBus: { hit: { point: Vec3; at: number } | null } = { hit: null };

export function writeGazeHit(point: Vec3, at: number): void {
  gazeBus.hit = { point, at };
}

export function writeHeadPose(position: Vec3, forward: Vec3, up: Vec3): void {
  headBus.pose = { position, forward, up };
}

/** `event.left`/`event.right` are Viro's `ViroHandJoints | null` payloads. */
export function writeHandFrame(
  side: 'left' | 'right',
  joints: Record<string, { position: Vec3; orientation?: number[]; radius: number }> | null,
  at: number
): void {
  if (!joints) {
    handBus[side] = null;
    return;
  }
  const out: Record<string, JointSample> = {};
  for (const [name, j] of Object.entries(joints)) {
    out[name] = {
      position: j.position,
      orientation:
        Array.isArray(j.orientation) && j.orientation.length === 4
          ? (j.orientation as [number, number, number, number])
          : undefined,
      radius: j.radius ?? 0,
    };
  }
  handBus[side] = { joints: out, at };
}
