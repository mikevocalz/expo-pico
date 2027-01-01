/**
 * Placement maths for Spatial Persona Calling. Metres and degrees,
 * floor-level origin, viewer looking down -Z. Mirrors the Vision Pro
 * spatial-call geometry: the remote persona is world-anchored, never
 * head-locked, and starts at conversational distance. Pure, so it is
 * unit tested.
 */

import { EYE_Y, clamp } from '../showcase/layout';

export type Vec3 = [number, number, number];

/** Latest camera pose the scene saw; written per frame, read on demand. */
export interface HeadPose {
  position: Vec3;
  forward: Vec3;
  up: Vec3;
}

/**
 * Where the remote persona stands. `position` is her eye point — the head,
 * not the feet — because eye level is what makes a call feel natural.
 */
export interface PersonaPlacement {
  position: Vec3;
  /** Degrees about Y. Yaw 0 faces +Z. */
  yaw: number;
}

/** Distance limits from the viewer, per the experience contract. */
export const PERSONA_DISTANCE = { min: 0.8, home: 1.5, max: 3.0 } as const;
/** Eye-point heights that stay comfortable seated or standing. */
export const PERSONA_EYE = { min: 0.9, max: 2.2 } as const;
/** Her mouth sits ~12 cm under her eyes; that is where the voice leaves. */
export const MOUTH_BELOW_EYE = 0.12;
/** The optional self-preview hangs near and slightly below eye height. */
export const SELF_PREVIEW = { distance: 0.9, drop: 0.26 } as const;

const EPSILON = 1e-4;

/** Yaw that turns a persona standing at `from` to look at `to`, in degrees. */
export function yawTowards(from: Vec3, to: Vec3): number {
  return (Math.atan2(to[0] - from[0], to[2] - from[2]) * 180) / Math.PI;
}

/** Horizontal unit vector of `forward`; looking straight up falls back to -Z. */
function facing(forward: Vec3): Vec3 {
  const len = Math.hypot(forward[0], forward[2]);
  return len < EPSILON ? [0, 0, -1] : [forward[0] / len, 0, forward[2] / len];
}

/**
 * The opening placement: PERSONA_DISTANCE.home metres along the horizontal
 * gaze, eyes at the viewer's eye height, already turned to face them. With
 * no camera pose yet (first frames) the composition default is straight
 * ahead at the scene's design eye height.
 */
export function spawnPersona(head: HeadPose | null): PersonaPlacement {
  if (!head) return { position: [0, EYE_Y, -PERSONA_DISTANCE.home], yaw: 0 };
  const f = facing(head.forward);
  const position: Vec3 = [
    head.position[0] + f[0] * PERSONA_DISTANCE.home,
    clamp(head.position[1], PERSONA_EYE.min, PERSONA_EYE.max),
    head.position[2] + f[2] * PERSONA_DISTANCE.home,
  ];
  return { position, yaw: yawTowards(position, head.position) };
}

/**
 * Keeps a dragged eye point inside the comfort volume: between the
 * minimum and maximum distance from the viewer and inside the eye band.
 * A point the viewer is standing on is pushed back to the minimum.
 */
export function clampPersona(center: Vec3, viewer: Vec3): Vec3 {
  let dx = center[0] - viewer[0];
  let dz = center[2] - viewer[2];
  let d = Math.hypot(dx, dz);
  if (d < EPSILON) {
    dx = 0;
    dz = -PERSONA_DISTANCE.min;
    d = PERSONA_DISTANCE.min;
  }
  const d2 = clamp(d, PERSONA_DISTANCE.min, PERSONA_DISTANCE.max);
  return [
    viewer[0] + (dx * d2) / d,
    clamp(center[1], PERSONA_EYE.min, PERSONA_EYE.max),
    viewer[2] + (dz * d2) / d,
  ];
}

/** A drag report becomes a clamped placement that still faces the viewer. */
export function placePersona(center: Vec3, viewer: Vec3): PersonaPlacement {
  const position = clampPersona(center, viewer);
  return { position, yaw: yawTowards(position, viewer) };
}

/** Re-anchoring puts her back at conversational distance ahead of the user. */
export const recenterPersona = spawnPersona;

/** XZ distance from the viewer's feet to the persona, for the readout. */
export function personaDistance(p: PersonaPlacement, viewer: Vec3): number {
  return Math.hypot(p.position[0] - viewer[0], p.position[2] - viewer[2]);
}

/** World-space point her voice is emitted from. */
export function mouthPosition(p: PersonaPlacement): Vec3 {
  return [p.position[0], p.position[1] - MOUTH_BELOW_EYE, p.position[2]];
}

/**
 * The self-preview is a small look at your own avatar: near, a touch low,
 * and angled up at your face — a compact mirror, not a second participant.
 */
export function selfPreviewPose(head: HeadPose | null): PersonaPlacement {
  const at: HeadPose = head ?? { position: [0, EYE_Y, 0], forward: [0, 0, -1], up: [0, 1, 0] };
  const f = facing(at.forward);
  const position: Vec3 = [
    at.position[0] + f[0] * SELF_PREVIEW.distance,
    at.position[1] - SELF_PREVIEW.drop,
    at.position[2] + f[2] * SELF_PREVIEW.distance,
  ];
  return { position, yaw: yawTowards(position, at.position) };
}

/**
 * A spatial call's participants sit side by side at eye height, turned
 * between the viewer and each other, the way Vision Pro seats them: about
 * 1.4 m away, drawn at 1.6x so a head-and-shoulders bust reads at the size a
 * Vision Pro persona does, and 74 cm apart so the crewneck busts (about 62 cm
 * across at that scale) keep a gap between their shoulders.
 */
export const CALL_PAIR = { half: 0.37, nearer: 0.08 } as const;
/** Uniform scale each persona is drawn at in a call. */
export const PERSONA_SCALE = 1.6;

export interface CallSeats {
  /** The remote participant, on the viewer's left. */
  remote: PersonaPlacement;
  /** The local participant, on the viewer's right. */
  self: PersonaPlacement;
}

/**
 * Both seats from the group's centre `anchor`, which faces the viewer. Uses
 * the anchor alone, so the pair stays world-anchored while the viewer moves.
 */
export function callSeats(anchor: PersonaPlacement): CallSeats {
  const yaw = (anchor.yaw * Math.PI) / 180;
  const f: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  const right: Vec3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const seat = (side: number): Vec3 => [
    anchor.position[0] + right[0] * side * CALL_PAIR.half + f[0] * CALL_PAIR.nearer,
    anchor.position[1],
    anchor.position[2] + right[2] * side * CALL_PAIR.half + f[2] * CALL_PAIR.nearer,
  ];
  const viewer: Vec3 = [
    anchor.position[0] + f[0] * PERSONA_DISTANCE.home,
    anchor.position[1],
    anchor.position[2] + f[2] * PERSONA_DISTANCE.home,
  ];
  const left = seat(-1);
  const rightSeat = seat(1);
  const between = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2];
  return {
    remote: { position: left, yaw: yawTowards(left, between(viewer, rightSeat)) },
    self: { position: rightSeat, yaw: yawTowards(rightSeat, between(viewer, left)) },
  };
}

/** Remote seats in a group, in the order people fill them. */
export const REMOTE_IDS = ['remote', 'remote2', 'remote3'] as const;
export type RemoteId = (typeof REMOTE_IDS)[number];

/**
 * How a group sits: on an arc around the viewer, shoulder to shoulder with
 * the same gap a pair keeps, further back as it grows so all of it stays in
 * view. Personas are drawn one after another with no sorting between them, so
 * no seat may stand in front of another.
 */
export const GROUP_RADIUS: Record<number, number> = { 3: 1.5, 4: 1.75 };

/**
 * Seats for the taken remote seats and the local participant, left to right
 * with the local one on the right. Two people sit exactly as `callSeats`.
 */
export function groupSeats(
  anchor: PersonaPlacement,
  taken: readonly RemoteId[]
): Map<RemoteId | 'self', PersonaPlacement> {
  const seats = new Map<RemoteId | 'self', PersonaPlacement>();
  const remotes = REMOTE_IDS.filter((id) => taken.includes(id));
  if (remotes.length <= 1) {
    const pair = callSeats(anchor);
    seats.set(remotes[0] ?? 'remote', pair.remote);
    seats.set('self', pair.self);
    return seats;
  }
  const people: (RemoteId | 'self')[] = [...remotes, 'self'];
  const radius = GROUP_RADIUS[people.length];
  const step = 2 * Math.asin(CALL_PAIR.half / radius);
  const yaw = (anchor.yaw * Math.PI) / 180;
  const f: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  const right: Vec3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const viewer: Vec3 = [
    anchor.position[0] + f[0] * PERSONA_DISTANCE.home,
    anchor.position[1],
    anchor.position[2] + f[2] * PERSONA_DISTANCE.home,
  ];
  const at = people.map((_, i): Vec3 => {
    const a = (i - (people.length - 1) / 2) * step;
    const [across, ahead] = [Math.sin(a) * radius, Math.cos(a) * radius];
    return [
      viewer[0] + right[0] * across - f[0] * ahead,
      viewer[1],
      viewer[2] + right[2] * across - f[2] * ahead,
    ];
  });
  people.forEach((id, i) => {
    // Turned between the viewer and the middle of the others.
    const others = at.filter((_, j) => j !== i);
    const middle = (k: 0 | 2) => others.reduce((sum, p) => sum + p[k], 0) / others.length;
    const target: Vec3 = [(viewer[0] + middle(0)) / 2, viewer[1], (viewer[2] + middle(2)) / 2];
    seats.set(id, { position: at[i], yaw: yawTowards(at[i], target) });
  });
  return seats;
}
