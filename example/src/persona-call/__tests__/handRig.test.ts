import { HAND_POSE_FLOATS } from '@viro-external/splat-pass';

import {
  HAND_RIG_SCALE,
  IDENTITY,
  apply,
  chainBones,
  createHandGestures,
  frameFrom,
  gestureBones,
  packHandPose,
  parseHandRigJoints,
  personaToWorld,
  rotBetween,
  rotXYZ,
  trackedHandPose,
  userToPersona,
  type HandRigJoints,
  type Mat3,
} from '../handRig';
import type { HeadPose, Vec3 } from '../layout';
import type { HandFrame } from '../tracking';

// A synthetic right hand, in millimetres: wrist at the origin, fingers up
// +Y, thumb toward +X, palm facing +Z.
const RIG: HandRigJoints = parseHandRigJoints({
  joints: [
    [20, -240, 5],
    [0, 0, 0],
    [10, 15, 10],
    [38, 50, 32],
    [48, 70, 46],
    [58, 92, 60],
    [19, 86, 2],
    [16, 119, 4],
    [14, 140, 6],
    [12, 160, 7],
    [0, 85, 0],
    [-3, 118, 1],
    [-6, 149, 2],
    [-8, 170, 3],
    [-19, 78, 0],
    [-23, 107, 1],
    [-27, 136, 3],
    [-29, 156, 4],
    [-34, 69, 2],
    [-38, 92, 4],
    [-42, 113, 5],
    [-45, 130, 7],
  ],
});

const near = (a: readonly number[], b: readonly number[], eps = 1e-6) =>
  a.forEach((v, i) => expect(v).toBeCloseTo(b[i], -Math.log10(eps)));

// The user stands at the origin with eyes at 1.6 m, looking down -Z.
const HEAD: HeadPose = { position: [0, 1.6, 0], forward: [0, 0, -1], up: [0, 1, 0] };

const TRACKED_NAMES = [
  'wrist',
  'thumbMetacarpal',
  'thumbProximal',
  'thumbDistal',
  'thumbTip',
  'indexProximal',
  'indexIntermediate',
  'indexDistal',
  'indexTip',
  'middleProximal',
  'middleIntermediate',
  'middleDistal',
  'middleTip',
  'ringProximal',
  'ringIntermediate',
  'ringDistal',
  'ringTip',
  'littleProximal',
  'littleIntermediate',
  'littleDistal',
  'littleTip',
];

/** The rig's rest joints as a tracked hand, persona-frame point `at` for the wrist, in world space. */
function restHandAsTracked(at: Vec3, mirror: boolean): HandFrame {
  const joints: HandFrame['joints'] = {};
  TRACKED_NAMES.forEach((name, i) => {
    const mm = RIG.joints[i + 1];
    // Persona frame: +Z toward the user, right is -X. Back to the user's
    // world: x_world = -x_persona, z_world = -z_persona.
    const px = (mirror ? -mm[0] : mm[0]) * 0.001 + at[0];
    const py = mm[1] * 0.001 + at[1];
    const pz = mm[2] * 0.001 + at[2];
    joints[name] = { position: [-px, 1.6 + py, -pz], radius: 0.01 };
  });
  return { joints, at: 0 };
}

describe('handRig rotations', () => {
  it('composes extrinsic XYZ like scipy, so 90° about X turns +Y onto +Z', () => {
    near(apply(rotXYZ(90, 0, 0), [0, 1, 0]), [0, 0, 1]);
    near(apply(rotXYZ(0, 0, 90), [1, 0, 0]), [0, 1, 0]);
  });

  it('rotates one direction onto another, including opposite ones', () => {
    near(apply(rotBetween([0, 1, 0], [1, 0, 0]), [0, 1, 0]), [1, 0, 0]);
    near(apply(rotBetween([0, 1, 0], [0, -1, 0]), [0, 1, 0]), [0, -1, 0]);
  });

  it('builds a right-handed rig frame with the thumb side from fingers and palm', () => {
    near(frameFrom([0, 1, 0], [0, 0, 1]), IDENTITY);
  });
});

describe('chainBones', () => {
  it('leaves a rest hand unmoved', () => {
    const bones = chainBones(RIG, IDENTITY, new Array<Mat3>(20).fill(IDENTITY));
    expect(bones).toHaveLength(20);
    bones.forEach(([, offset]) => near(offset, [0, 0, 0]));
  });

  it('turns each bone about its own pivot', () => {
    const bones = gestureBones(IDENTITY, 0, 0);
    chainBones(RIG, IDENTITY, bones).forEach(([R, offset], k) => {
      if (k % 4 !== 0) return;
      // A digit's first bone hangs from the unmoved hand: its pivot stays put.
      const pivot = RIG.joints[k + 2];
      const moved = apply(R, pivot);
      near([moved[0] + offset[0], moved[1] + offset[1], moved[2] + offset[2]], pivot, 1e-4);
    });
  });
});

describe('userToPersona', () => {
  it("maps a point in front of the user to the front of the persona, and the user's right to the persona's right", () => {
    near(userToPersona(HEAD, [0, 1.2, -0.3]), [0, -0.4, 0.3]);
    near(userToPersona(HEAD, [0.2, 1.6, 0]), [-0.2, 0, 0]);
  });
});

describe('trackedHandPose', () => {
  it('retargets a tracked hand in the rig rest pose to the rest pose, at the tracked wrist', () => {
    const pose = trackedHandPose(RIG, restHandAsTracked([-0.15, -0.4, 0.25], false), HEAD, 'right');
    expect(pose).not.toBeNull();
    near(pose!.wrist, [-0.15, -0.4, 0.25]);
    near(pose!.hand, IDENTITY, 1e-4);
    pose!.bones.forEach((b) => near(b, IDENTITY, 1e-4));
  });

  it('solves a left hand as the mirror image of a right hand', () => {
    const pose = trackedHandPose(RIG, restHandAsTracked([0.15, -0.4, 0.25], true), HEAD, 'left');
    near(pose!.wrist, [-0.15, -0.4, 0.25]);
    near(pose!.hand, IDENTITY, 1e-4);
  });

  it('follows a curled finger', () => {
    const frame = restHandAsTracked([0, -0.4, 0.25], false);
    // Fold the index's middle segment forward: its tip moves toward the viewer.
    const mid = frame.joints.indexIntermediate.position;
    frame.joints.indexDistal = { position: [mid[0], mid[1], mid[2] - 0.02], radius: 0.01 };
    frame.joints.indexTip = { position: [mid[0], mid[1], mid[2] - 0.04], radius: 0.01 };
    const pose = trackedHandPose(RIG, frame, HEAD, 'right')!;
    // Index bone 1 (k = 5) now points its segment along persona +Z.
    const seg = apply(pose.bones[5], [
      RIG.joints[8][0] - RIG.joints[7][0],
      RIG.joints[8][1] - RIG.joints[7][1],
      RIG.joints[8][2] - RIG.joints[7][2],
    ]);
    expect(seg[2]).toBeGreaterThan(0.95 * Math.hypot(...seg));
  });

  it('is null without the joints that orient the palm', () => {
    const frame = restHandAsTracked([0, -0.4, 0.25], false);
    delete frame.joints.middleProximal;
    expect(trackedHandPose(RIG, frame, HEAD, 'right')).toBeNull();
  });
});

describe('createHandGestures', () => {
  const run = (speaking: boolean, seconds: number, seed = 1) => {
    const g = createHandGestures(RIG, seed);
    const out = [];
    for (let t = 0; t <= seconds; t += 1 / 30) {
      out.push(g.sample({ t, speaking, energy: speaking ? 0.4 + 0.3 * Math.sin(t * 9) : 0 }));
    }
    return out;
  };

  it('keeps the hands hidden while the persona is silent', () => {
    run(false, 6).forEach(({ right, left }) => {
      expect(right.opacity).toBe(0);
      expect(left.opacity).toBe(0);
    });
  });

  it('raises a hand into view while the persona talks, then lowers it', () => {
    const frames = run(true, 12);
    const peak = Math.max(...frames.map((f) => Math.max(f.right.opacity, f.left.opacity)));
    expect(peak).toBeGreaterThan(0.9);
    const raised = frames.find((f) => f.right.opacity > 0.9 || f.left.opacity > 0.9)!;
    const hand = raised.right.opacity > 0.9 ? raised.right : raised.left;
    // In front of the chest, below the eyes.
    expect(hand.wrist[1]).toBeLessThan(-0.1);
    expect(hand.wrist[2]).toBeGreaterThan(0.1);
    expect(frames.some((f, i) => i > 0 && f.right.opacity < frames[i - 1].right.opacity)).toBe(
      true
    );
  });

  it('gives both hands a fair share of the talking', () => {
    for (const seed of [1, 2, 3, 4]) {
      const g = createHandGestures(RIG, seed);
      const up = { right: 0, left: 0 };
      let longestIdle = { right: 0, left: 0 };
      const idle = { right: 0, left: 0 };
      for (let t = 0; t < 60; t += 1 / 30) {
        const pose = g.sample({ t, speaking: true, energy: 0.5 });
        for (const side of ['right', 'left'] as const) {
          if (pose[side].opacity > 0.5) {
            up[side] += 1;
            idle[side] = 0;
          } else {
            idle[side] += 1 / 30;
            longestIdle = { ...longestIdle, [side]: Math.max(longestIdle[side], idle[side]) };
          }
        }
      }
      expect(up.left / up.right).toBeGreaterThan(0.7);
      expect(up.left / up.right).toBeLessThan(1.4);
      // Neither hand sits out more than two phrases and their pauses.
      expect(longestIdle.right).toBeLessThan(12);
      expect(longestIdle.left).toBeLessThan(12);
    }
  });

  it('is the same for the same seed and differs between seeds', () => {
    const a = run(true, 8, 1).map((f) => f.right.opacity);
    expect(run(true, 8, 1).map((f) => f.right.opacity)).toEqual(a);
    expect(run(true, 8, 7).map((f) => f.right.opacity)).not.toEqual(a);
  });
});

describe('packHandPose', () => {
  it('lays out persona-to-world, the body offset, then the right hand and the mirrored left', () => {
    const rest = { opacity: 1, wrist: [-0.15, -0.4, 0.2] as Vec3, hand: IDENTITY, arm: IDENTITY };
    const bones = new Array<Mat3>(20).fill(IDENTITY);
    const toWorld = personaToWorld({ position: [1, 1.7, -2], yaw: 90 }, 1.6);
    const pose = packHandPose(
      RIG,
      toWorld,
      [-0.01, -0.3, -0.05],
      { ...rest, bones },
      { ...rest, opacity: 0.5, bones }
    );
    expect(pose).toHaveLength(HAND_POSE_FLOATS);
    near(Array.from(pose.slice(0, 12)), toWorld, 1e-6);
    // Yaw 90° turns persona +Z onto world +X.
    near(
      apply(
        [
          toWorld[0],
          toWorld[1],
          toWorld[2],
          toWorld[4],
          toWorld[5],
          toWorld[6],
          toWorld[8],
          toWorld[9],
          toWorld[10],
        ],
        [0, 0, 1]
      ),
      [1.6, 0, 0],
      1e-6
    );
    near(Array.from(pose.slice(12, 15)), [-0.01, -0.3, -0.05], 1e-6);
    expect(pose[15]).toBe(1);
    expect(pose[16]).toBeCloseTo(HAND_RIG_SCALE);
    expect(pose[19]).toBeCloseTo(-0.15);
    const left = 15 + 271;
    expect(pose[left]).toBeCloseTo(0.5);
    expect(pose[left + 1]).toBeCloseTo(-HAND_RIG_SCALE);
    // The left wrist is the mirror of the right.
    expect(pose[left + 4]).toBeCloseTo(0.15);
  });
});
