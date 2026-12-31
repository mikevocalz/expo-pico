import { eyeDirectionTo, GAZE_STALE_S, selfDriveInput } from '../selfMotion';
import type { HeadPose, PersonaPlacement } from '../layout';

const rig = { jointNames: ['root', 'neck', 'head', 'left_eye', 'right_eye'] };
// The group 1.5 m ahead of a viewer at the origin who faces -Z.
const anchor: PersonaPlacement = { position: [0, 1.4, -1.5], yaw: 0 };
const ahead: HeadPose = { position: [0, 1.4, 0], forward: [0, 0, -1], up: [0, 1, 0] };
const turned = (deg: number): HeadPose => {
  const r = (deg * Math.PI) / 180;
  // Positive deg turns the user to their left (toward -X when facing -Z).
  return { position: [0, 1.4, 0], forward: [-Math.sin(r), 0, -Math.cos(r)], up: [0, 1, 0] };
};
const headAxis = (head: HeadPose) => {
  const out = selfDriveInput(head, null, 0, anchor, rig);
  return Array.from(new Float32Array(out.pose!.rotations!)).slice(6, 9);
};

it('leaves the head at rest while the user looks at the personas', () => {
  for (const v of headAxis(ahead)) expect(Math.abs(v)).toBeLessThan(1e-6);
});

it("turns the persona's head toward its own left when the user turns left", () => {
  const [x, y, z] = headAxis(turned(30));
  expect(y).toBeCloseTo((30 * Math.PI) / 180, 4);
  expect(Math.abs(x) + Math.abs(z)).toBeLessThan(1e-5);
  expect(headAxis(turned(-30))[1]).toBeCloseTo((-30 * Math.PI) / 180, 4);
});

it('writes only the head joint', () => {
  const r = Array.from(
    new Float32Array(selfDriveInput(turned(20), null, 0, anchor, rig).pose!.rotations!)
  );
  expect(r.filter((v, i) => (i < 6 || i > 8) && v !== 0)).toEqual([]);
});

it('aims the eyes at the gaze hit, left positive and up positive', () => {
  const left = eyeDirectionTo(ahead, [-1, 1.4, -2])!;
  expect(left.yawRadians).toBeCloseTo(Math.atan2(1, 2), 5);
  expect(left.pitchRadians).toBeCloseTo(0, 5);
  const up = eyeDirectionTo(ahead, [0, 2.0, -2])!;
  expect(up.pitchRadians).toBeCloseTo(Math.atan2(0.6, 2), 5);
  expect(eyeDirectionTo(ahead, [0, 1.4, 2])).toBeNull();
});

it('drops a stale gaze hit and needs a head', () => {
  const hit = { point: [0.5, 1.4, -2] as [number, number, number], at: 10 };
  expect(selfDriveInput(ahead, hit, 10.1, anchor, rig).gaze?.left?.yawRadians).toBeLessThan(0);
  expect(selfDriveInput(ahead, hit, 10 + GAZE_STALE_S + 0.01, anchor, rig).gaze).toBeUndefined();
  expect(selfDriveInput(null, hit, 10, anchor, rig)).toEqual({});
});
