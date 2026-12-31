import {
  CALL_PAIR,
  callSeats,
  clampPersona,
  MOUTH_BELOW_EYE,
  mouthPosition,
  PERSONA_DISTANCE,
  personaDistance,
  placePersona,
  recenterPersona,
  selfPreviewPose,
  spawnPersona,
  yawTowards,
} from '../layout';
import { EYE_Y } from '../../showcase/layout';

const headAt = (position: [number, number, number], forward: [number, number, number]) => ({
  position,
  forward,
  up: [0, 1, 0] as [number, number, number],
});

it('spawns 1.5 m ahead at eye height, facing the viewer', () => {
  const p = spawnPersona(headAt([0, 1.6, 0], [0, 0, -1]));
  expect(p.position[0]).toBeCloseTo(0);
  expect(p.position[1]).toBeCloseTo(1.6);
  expect(p.position[2]).toBeCloseTo(-1.5);
  expect(p.yaw).toBeCloseTo(0);
});

it('falls back to the composition eye height with no camera pose yet', () => {
  const p = spawnPersona(null);
  expect(p.position).toEqual([0, EYE_Y, -PERSONA_DISTANCE.home]);
});

it('follows a turned head horizontally, not vertically', () => {
  // Looking right and slightly up: she stays on the horizontal plane.
  const p = spawnPersona(headAt([0, 1.5, 0], [1, 0.5, 0]));
  expect(personaDistance(p, [0, 0, 0])).toBeCloseTo(1.5);
  expect(p.position[1]).toBeCloseTo(1.5);
});

it('clamps drags into the 0.8–3 m comfort band', () => {
  const viewer: [number, number, number] = [0, 1.5, 0];
  const near = clampPersona([0, 1.5, -0.2], viewer);
  expect(Math.hypot(near[0], near[2])).toBeCloseTo(PERSONA_DISTANCE.min);
  const far = clampPersona([0, 1.5, -20], viewer);
  expect(Math.hypot(far[0], far[2])).toBeCloseTo(PERSONA_DISTANCE.max);
});

it('keeps her eye point inside the comfortable height band', () => {
  const viewer: [number, number, number] = [0, 1.5, 0];
  expect(clampPersona([0, 3.5, -1.5], viewer)[1]).toBeLessThanOrEqual(2.2);
  expect(clampPersona([0, 0.2, -1.5], viewer)[1]).toBeGreaterThanOrEqual(0.9);
});

it('pushes her to the minimum when dragged onto the viewer', () => {
  const p = clampPersona([0, 1.5, 0], [0, 1.5, 0]);
  expect(Math.hypot(p[0], p[2])).toBeCloseTo(PERSONA_DISTANCE.min);
});

it('drag placement still faces the viewer', () => {
  const p = placePersona([1, 1.4, -1], [0, 1.5, 0]);
  expect(p.yaw).toBeCloseTo(yawTowards(p.position, [0, 1.5, 0]));
});

it('recentering is a fresh spawn at the current head pose', () => {
  const head = headAt([2, 1.4, 0], [0, 0, 1]);
  expect(recenterPersona(head)).toEqual(spawnPersona(head));
});

it('the voice leaves her mouth, just under the eyes', () => {
  const m = mouthPosition({ position: [1, 1.6, -1.5], yaw: 0 });
  expect(m).toEqual([1, 1.6 - MOUTH_BELOW_EYE, -1.5]);
});

it('self-preview sits near, below and facing the viewer', () => {
  const p = selfPreviewPose(headAt([0, 1.5, 0], [0, 0, -1]));
  expect(p.position[2]).toBeCloseTo(-0.9);
  expect(p.position[1]).toBeCloseTo(1.5 - 0.26);
  expect(p.yaw).toBeCloseTo(0);
});

describe('callSeats', () => {
  const anchor = { position: [0, 1.4, -1.5] as [number, number, number], yaw: 0 };

  it('seats the remote persona on the viewer’s left and the self on the right, at eye height', () => {
    const { remote, self } = callSeats(anchor);
    expect(remote.position[0]).toBeCloseTo(-CALL_PAIR.half);
    expect(self.position[0]).toBeCloseTo(CALL_PAIR.half);
    expect(remote.position[1]).toBe(1.4);
    expect(self.position[1]).toBe(1.4);
    expect(remote.position[2]).toBeCloseTo(-1.5 + CALL_PAIR.nearer);
  });

  it('turns each participant inward, between the viewer and the other', () => {
    const { remote, self } = callSeats(anchor);
    expect(remote.yaw).toBeGreaterThan(0);
    expect(remote.yaw).toBeLessThan(yawTowards(remote.position, self.position));
    expect(self.yaw).toBeCloseTo(-remote.yaw);
  });

  it('follows the anchor’s yaw so the pair stays world-anchored', () => {
    const turned = callSeats({ position: [1.5, 1.4, 0], yaw: -90 });
    // Facing -X, the viewer's left is -Z.
    expect(turned.remote.position[2]).toBeCloseTo(-CALL_PAIR.half);
    expect(turned.self.position[2]).toBeCloseTo(CALL_PAIR.half);
    expect(turned.remote.position[0]).toBeCloseTo(1.5 - CALL_PAIR.nearer);
  });
});
