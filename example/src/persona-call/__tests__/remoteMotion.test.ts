import { createHandGestures, parseHandRigJoints, trackedHandPose } from '../handRig';
import { callSeats, recenterPersona, type HeadPose, type Vec3 } from '../layout';
import type { MotionSample } from '../motionBuffer';
import { FACE_CHANNELS, SPEECH_MOUTH_CHANNELS, handToCall, viewerSeat } from '../motionPacket';
import {
  blendHandPose,
  createMotionPacer,
  localFace,
  localMotion,
  remoteDriveInput,
  remoteHandPoses,
  scaledAxis,
} from '../remoteMotion';
import type { HandFrame } from '../tracking';

const RIG = parseHandRigJoints({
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

const yawQuat = (rad: number): [number, number, number, number] => [
  0,
  Math.sin(rad / 2),
  0,
  Math.cos(rad / 2),
];

const sample = (
  over: Partial<NonNullable<MotionSample['frame']>> = {},
  weight = 1
): MotionSample => ({
  weight,
  state: 'live',
  timeMs: 1000,
  frame: {
    session: 1,
    senderTimeMs: 0,
    face: { weights: new Float32Array(FACE_CHANNELS), tracked: new Uint8Array(FACE_CHANNELS) },
    head: null,
    left: null,
    right: null,
    ...over,
  },
});

describe('createMotionPacer', () => {
  it('sends 30 times a second from a 90 Hz loop and does not burst after a stall', () => {
    const pacer = createMotionPacer(30);
    let sends = 0;
    for (let i = 0; i < 900; i += 1) if (pacer.due(i * (1000 / 90))) sends += 1;
    expect(sends).toBeGreaterThanOrEqual(299);
    expect(sends).toBeLessThanOrEqual(301);
    const afterStall = [10000, 10011, 10022].filter((t) => pacer.due(t)).length;
    expect(afterStall).toBe(1);
  });
});

describe('localFace', () => {
  it('tracks nothing without a mic mouth', () => {
    const face = localFace(null);
    expect(face.tracked.every((t) => t === 0)).toBe(true);
    expect(face.weights.every((w) => w === 0)).toBe(true);
  });

  it('tracks only the mouth channels from the mic', () => {
    const face = localFace(new Array(68).fill(0.4));
    const tracked = [...face.tracked.keys()].filter((c) => face.tracked[c]);
    expect(tracked.sort((a, b) => a - b)).toEqual([...SPEECH_MOUTH_CHANNELS].sort((a, b) => a - b));
    expect(face.weights[SPEECH_MOUTH_CHANNELS[0]]).toBeCloseTo(0.4);
  });
});

describe('localMotion', () => {
  const anchor = recenterPersona({ position: [0, 1.6, 0], forward: [0, 0, -1], up: [0, 1, 0] });
  const seat = viewerSeat(anchor);

  it('puts a head sitting in the viewer seat at the call origin, facing the call', () => {
    const toward: Vec3 = [
      anchor.position[0] - seat.position[0],
      0,
      anchor.position[2] - seat.position[2],
    ];
    const len = Math.hypot(toward[0], toward[2]);
    const head: HeadPose = {
      position: seat.position,
      forward: [toward[0] / len, 0, toward[2] / len],
      up: [0, 1, 0],
    };
    const m = localMotion({ anchor, head, left: null, right: null, face: localFace(null) });
    m.head!.position.forEach((v) => expect(v).toBeCloseTo(0, 6));
    expect(Math.abs(m.head!.rotation[3])).toBeCloseTo(1, 6);
  });

  it('sends nothing it does not track', () => {
    const m = localMotion({ anchor, head: null, left: null, right: null, face: localFace(null) });
    expect(m.head).toBeNull();
    expect(m.left).toBeNull();
    expect(m.right).toBeNull();
  });
});

describe('scaledAxis', () => {
  it('scales the angle by the weight on the shorter arc', () => {
    expect(scaledAxis(yawQuat(0.6), 1)[1]).toBeCloseTo(0.6, 6);
    expect(scaledAxis(yawQuat(0.6), 0.5)[1]).toBeCloseTo(0.3, 6);
    const negated = yawQuat(0.6).map((v) => -v) as [number, number, number, number];
    expect(scaledAxis(negated, 1)[1]).toBeCloseTo(0.6, 6);
    expect(scaledAxis(yawQuat(0.6), 0)).toEqual([0, 0, 0]);
  });
});

describe('remoteDriveInput', () => {
  const rig = { jointNames: ['neck', 'head', 'left_eye', 'right_eye'], expressionCount: 68 };

  it('is idle alone without a frame or with no presence', () => {
    expect(
      remoteDriveInput({ frame: null, weight: 0, state: 'buffering', timeMs: 0 }, rig)
    ).toEqual({
      headWeight: 0,
    });
    expect(remoteDriveInput(sample({}, 0), rig)).toEqual({ headWeight: 0 });
  });

  it('turns the head joint by the tracked head eased by its weight, leaving every other joint at rest', () => {
    const input = remoteDriveInput(
      sample({ head: { weight: 0.5, position: [0, 0, 0], rotation: yawQuat(0.4) } }),
      rig
    );
    const r = new Float32Array(input.pose!.rotations!);
    expect(r).toHaveLength(12);
    expect(r[4]).toBeCloseTo(0.2, 5);
    expect([...r].filter((_, i) => i !== 4).every((v) => v === 0)).toBe(true);
    expect(input.headWeight).toBe(0.5);
  });

  it('passes tracked face channels with their mask in the driver format', () => {
    const face = {
      weights: new Float32Array(FACE_CHANNELS),
      tracked: new Uint8Array(FACE_CHANNELS),
    };
    face.weights[24] = 0.7;
    face.tracked[24] = 1;
    const input = remoteDriveInput(sample({ face }), rig);
    expect(new Float32Array(input.face!.weights)[24]).toBeCloseTo(0.7);
    expect(new Uint8Array(input.face!.trackedChannels!)[24]).toBe(1);
    expect(new Uint8Array(input.face!.trackedChannels!).reduce((a, b) => a + b, 0)).toBe(1);
    expect(input.pose).toBeUndefined();
  });

  it('leaves the face to idle when nothing is tracked or the rig is not head-v4', () => {
    const face = {
      weights: new Float32Array(FACE_CHANNELS),
      tracked: new Uint8Array(FACE_CHANNELS),
    };
    expect(remoteDriveInput(sample({ face }), rig).face).toBeUndefined();
    face.tracked[3] = 1;
    expect(
      remoteDriveInput(sample({ face }), { ...rig, expressionCount: 52 }).face
    ).toBeUndefined();
  });

  it('skips the pose on a rig without a head joint', () => {
    const input = remoteDriveInput(
      sample({ head: { weight: 1, position: [0, 0, 0], rotation: yawQuat(0.4) } }),
      { jointNames: ['root'], expressionCount: 68 }
    );
    expect(input.pose).toBeUndefined();
  });
});

describe('remoteHandPoses', () => {
  const anchor = recenterPersona({ position: [0, 1.6, 0], forward: [0, 0, -1], up: [0, 1, 0] });
  const seats = callSeats(anchor);
  const gestured = createHandGestures(RIG, 1).sample({ t: 1, speaking: false, energy: 0 });
  // A right hand held up in the remote sender's call space.
  const world: HandFrame = {
    at: 0,
    joints: {
      wrist: { position: [0.15, -0.25, 0.35], radius: 0 },
      middleProximal: { position: [0.15, -0.16, 0.37], radius: 0 },
      indexProximal: { position: [0.13, -0.165, 0.37], radius: 0 },
      littleProximal: { position: [0.18, -0.17, 0.36], radius: 0 },
      indexTip: { position: [0.12, -0.08, 0.38], radius: 0 },
    },
  };
  const origin = { position: [0, 0, 0] as Vec3, yaw: 0 };
  const hand = handToCall(origin, world)!;

  it('uses the idle gesture for an untracked hand', () => {
    expect(remoteHandPoses(sample(), RIG, seats.remote, 1, gestured)).toEqual(gestured);
  });

  it('retargets a fully present tracked hand at the persona seat', () => {
    const out = remoteHandPoses(
      sample({ right: { weight: 1, ...hand } }),
      RIG,
      seats.remote,
      1,
      gestured
    );
    expect(out.left).toBe(gestured.left);
    expect(out.right.opacity).toBe(1);
    // Retargeted relative to the seat (no head sent): the persona's eye frame.
    const seatHead: HeadPose = {
      position: seats.remote.position,
      forward: [
        Math.sin((seats.remote.yaw * Math.PI) / 180),
        0,
        Math.cos((seats.remote.yaw * Math.PI) / 180),
      ],
      up: [0, 1, 0],
    };
    const direct = trackedHandPose(
      RIG,
      {
        at: 1,
        joints: Object.fromEntries(
          Object.entries(world.joints).map(([k, j]) => {
            const yaw = (seats.remote.yaw * Math.PI) / 180;
            const [x, y, z] = j.position;
            return [
              k,
              {
                position: [
                  seats.remote.position[0] + x * Math.cos(yaw) + z * Math.sin(yaw),
                  seats.remote.position[1] + y,
                  seats.remote.position[2] - x * Math.sin(yaw) + z * Math.cos(yaw),
                ] as Vec3,
                radius: 0,
              },
            ];
          })
        ),
      },
      seatHead,
      'right'
    )!;
    out.right.wrist.forEach((v, i) => expect(v).toBeCloseTo(direct.wrist[i], 2));
  });

  it('blends a fading hand toward its gesture', () => {
    const full = remoteHandPoses(
      sample({ right: { weight: 1, ...hand } }),
      RIG,
      seats.remote,
      1,
      gestured
    );
    const half = remoteHandPoses(
      sample({ right: { weight: 0.5, ...hand } }),
      RIG,
      seats.remote,
      1,
      gestured
    );
    half.right.wrist.forEach((v, i) =>
      expect(v).toBeCloseTo((full.right.wrist[i] + gestured.right.wrist[i]) / 2, 6)
    );
    expect(blendHandPose(gestured.right, full.right, 0)).toBe(gestured.right);
    expect(blendHandPose(gestured.right, full.right, 1)).toBe(full.right);
  });
});
