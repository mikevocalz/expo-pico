import {
  CORNERS,
  EYE_Y,
  moveScreen,
  onArc,
  resizeScreen,
  SCREEN_ASPECT,
  SCREEN_HOME,
  SCREEN_WIDTH,
  screenHeight,
  snapScreen,
  type Corner,
  type ScreenPlacement,
  type Vec3,
} from '../layout';

const cornerOf = (p: ScreenPlacement, [sx, sy]: Corner): Vec3 => {
  const { position, yaw } = onArc(p.angle, p.distance, p.y);
  const r = (yaw * Math.PI) / 180;
  const x = (sx * p.width) / 2;
  return [
    position[0] + Math.cos(r) * x,
    p.y + (sy * screenHeight(p.width)) / 2,
    position[2] - Math.sin(r) * x,
  ];
};
it('puts positive angles on the right, turned back to the viewer', () => {
  const { position, yaw } = onArc(90, 2);
  expect(position[0]).toBeCloseTo(2);
  expect(position[1]).toBe(EYE_Y);
  expect(position[2]).toBeCloseTo(0);
  expect(yaw).toBe(-90);
});

// Turned as well as straight ahead, so a mistake in the screen's own axes shows.
describe.each([0, 35])('resizing a screen at %i degrees', (angle) => {
  const start = { ...SCREEN_HOME, angle };

  it.each(CORNERS.map((corner) => [corner]))('follows a diagonal drag of corner %j', (corner) => {
    const { position } = onArc(start.angle, start.distance, start.y);
    const grabbed = cornerOf(start, corner);
    const t = 1.4 / start.width;
    const point = position.map((p, i) => p + (grabbed[i]! - p) * t) as Vec3;
    expect(resizeScreen(start, corner, point).width).toBeCloseTo(start.width * t);
  });

  it('keeps the centre put at both size limits', () => {
    for (const corner of CORNERS) {
      const { position } = onArc(start.angle, start.distance, start.y);
      const grabbed = cornerOf(start, corner);
      for (const t of [0.1, 3]) {
        const point = position.map((p, i) => p + (grabbed[i]! - p) * t) as Vec3;
        const next = resizeScreen(start, corner, point);
        expect(next.angle).toBe(start.angle);
        expect(next.distance).toBe(start.distance);
        expect(next.y).toBe(start.y);
      }
    }
  });
});

it('stays 16:9 and inside its size limits whatever the drag', () => {
  const points: Vec3[] = [
    [9, 9, -2],
    [-9, -9, 3],
    [0, 5, -2],
    [5, 0, -2],
  ];
  for (const point of points) {
    const { width } = resizeScreen(SCREEN_HOME, [1, 1], point);
    expect(width).toBeGreaterThanOrEqual(SCREEN_WIDTH.min);
    expect(width).toBeLessThanOrEqual(SCREEN_WIDTH.max);
    expect(width / screenHeight(width)).toBeCloseTo(SCREEN_ASPECT);
  }
});

it('keeps size and distance when the screen is moved', () => {
  const next = moveScreen(SCREEN_HOME, [0.8, 0.2, 0.3]);
  expect(next.distance).toBe(SCREEN_HOME.distance);
  expect(next.width).toBe(SCREEN_HOME.width);
  expect(next.angle).toBeGreaterThan(0);
});

it('settles into a slot only when released near one', () => {
  expect(snapScreen({ ...SCREEN_HOME, angle: 33 }).angle).toBe(35);
  const between = { ...SCREEN_HOME, angle: 17 };
  expect(snapScreen(between)).toBe(between);
});
