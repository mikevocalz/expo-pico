/**
 * Placement maths for the immersive scenes. Metres and degrees, floor-level
 * origin, viewer at the origin looking down -Z. Pure, so it is unit tested.
 */

export type Vec3 = [number, number, number];

/** Seated-to-standing eye height the scenes are composed around. */
export const EYE_Y = 1.35;

export interface Pose {
  position: Vec3;
  /** Degrees about Y. Turns +Z, the side with content, towards the viewer. */
  yaw: number;
}

/** A point on the viewer's horizontal arc. Positive angles are to the right. */
export function onArc(angleDeg: number, distance: number, y: number = EYE_Y): Pose {
  const r = (angleDeg * Math.PI) / 180;
  return {
    position: [Math.sin(r) * distance, y, -Math.cos(r) * distance],
    yaw: -angleDeg,
  };
}

export interface ScreenPlacement {
  angle: number;
  distance: number;
  y: number;
  width: number;
}

export const SCREEN_ASPECT = 16 / 9;
export const SCREEN_WIDTH = { min: 1.2, max: 1.75 } as const;
export const SCREEN_DISTANCE = { min: 1.7, max: 4 } as const;
export const SCREEN_HOME: ScreenPlacement = { angle: 0, distance: 2, y: EYE_Y + 0.1, width: 1.6 };
/** Places the screen settles into, as angles on the arc. */
export const SCREEN_SLOTS = [-35, 0, 35] as const;
/** How near a slot a release has to be to settle into it. */
export const SNAP_RADIUS = 0.3;

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Width is the only stored size, so the screen cannot leave 16:9. */
export const screenHeight = (width: number): number => width / SCREEN_ASPECT;

const placementPose = (p: ScreenPlacement): Pose => onArc(p.angle, p.distance, p.y);

/** Puts a world-space centre back on the arc, inside the reachable range. */
export function placeAt(center: Vec3, width: number): ScreenPlacement {
  const [x, y, z] = center;
  return {
    angle: (Math.atan2(x, -z) * 180) / Math.PI,
    distance: clamp(Math.hypot(x, z), SCREEN_DISTANCE.min, SCREEN_DISTANCE.max),
    y: clamp(y, 0.8, 2.2),
    width,
  };
}

/** Moves the screen by a world-space offset, keeping its distance from the viewer. */
export function moveScreen(from: ScreenPlacement, offset: Vec3): ScreenPlacement {
  const { position } = placementPose(from);
  const moved = placeAt(
    [position[0] + offset[0], position[1] + offset[1], position[2] + offset[2]],
    from.width
  );
  return { ...moved, distance: from.distance };
}

export type Corner = readonly [sx: 1 | -1, sy: 1 | -1];

export const CORNERS: readonly Corner[] = [
  [-1, 1],
  [1, 1],
  [1, -1],
  [-1, -1],
];

/**
 * Resizes from one corner while the opposite corner stays put. `point` is the
 * dragged corner in world space, as a `ReportOnly` drag reports it. It is
 * projected onto the screen's own diagonal, so any drag direction gives a
 * 16:9 size.
 */
export function resizeScreen(from: ScreenPlacement, corner: Corner, point: Vec3): ScreenPlacement {
  const [sx, sy] = corner;
  const { position, yaw } = placementPose(from);
  const r = (yaw * Math.PI) / 180;
  const right: Vec3 = [Math.cos(r), 0, -Math.sin(r)];
  const localX = (point[0] - position[0]) * right[0] + (point[2] - position[2]) * right[2];
  const localY = point[1] - position[1];

  const oppositeX = (-sx * from.width) / 2;
  const oppositeY = (-sy * screenHeight(from.width)) / 2;
  const dx = sx * (localX - oppositeX);
  const dy = sy * (localY - oppositeY);
  const width = clamp(
    (dx + dy / SCREEN_ASPECT) / (1 + 1 / (SCREEN_ASPECT * SCREEN_ASPECT)),
    SCREEN_WIDTH.min,
    SCREEN_WIDTH.max
  );

  const cx = oppositeX + (sx * width) / 2;
  const cy = oppositeY + (sy * screenHeight(width)) / 2;
  return placeAt(
    [position[0] + right[0] * cx, position[1] + cy, position[2] + right[2] * cx],
    width
  );
}

/** The slot a released screen settles into, or the placement unchanged. */
export function snapScreen(from: ScreenPlacement): ScreenPlacement {
  const { position } = placementPose(from);
  for (const angle of SCREEN_SLOTS) {
    const slot = onArc(angle, from.distance, SCREEN_HOME.y);
    const gap = Math.hypot(
      slot.position[0] - position[0],
      slot.position[1] - position[1],
      slot.position[2] - position[2]
    );
    if (gap <= SNAP_RADIUS) return { ...from, angle, y: SCREEN_HOME.y };
  }
  return from;
}
