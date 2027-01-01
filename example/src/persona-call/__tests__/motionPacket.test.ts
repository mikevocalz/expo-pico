/* eslint-disable no-bitwise -- a bit-packed wire format */
import { callSeats, type PersonaPlacement, type Vec3 } from '../layout';
import {
  FACE_CHANNELS,
  HAND_JOINTS,
  MOTION_PACKET_BYTES,
  SPEECH_MOUTH_CHANNELS,
  WRIST,
  decode,
  encode,
  handFromCall,
  handToCall,
  headFromCall,
  headToCall,
  peerHash,
  pointFromCall,
  pointToCall,
  rotateByQuat,
  rotationFromCall,
  rotationToCall,
  speechOnlyFace,
  viewerSeat,
  type HandMotion,
  type MotionFrame,
  type Quat,
} from '../motionPacket';
import { GNM68_MOUTH } from '../speechAnim';
import type { HandFrame } from '../tracking';

/** Seeded xorshift so every run sees the same randoms. */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 0x100000000;
  };
}

function randomQuat(r: () => number): Quat {
  for (;;) {
    const q: Quat = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1, r() * 2 - 1];
    const l = Math.hypot(...q);
    if (l > 0.1 && l <= 1) return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
  }
}

const angleDeg = (a: Quat, b: Quat): number => {
  const d = Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]));
  return (2 * Math.acos(d) * 180) / Math.PI;
};

const span = (r: () => number, half: number) => (r() * 2 - 1) * half;

function randomHand(r: () => number): HandMotion {
  const wrist: Vec3 = [span(r, 0.8), span(r, 0.8), 0.2 + r() * 0.5];
  return {
    joints: Array.from({ length: HAND_JOINTS }, (_, j) =>
      j === WRIST
        ? wrist
        : r() < 0.1
          ? null
          : ([wrist[0] + span(r, 0.22), wrist[1] + span(r, 0.22), wrist[2] + span(r, 0.22)] as Vec3)
    ),
    wristRotation: r() < 0.9 ? randomQuat(r) : null,
  };
}

function randomFrame(r: () => number): MotionFrame {
  const weights = new Float32Array(FACE_CHANNELS);
  const tracked = new Uint8Array(FACE_CHANNELS);
  for (let c = 0; c < FACE_CHANNELS; c += 1) {
    weights[c] = r();
    tracked[c] = r() < 0.7 ? 1 : 0;
  }
  return {
    sender: Math.floor(r() * 2 ** 32),
    session: Math.floor(r() * 2 ** 32),
    sequence: Math.floor(r() * 2 ** 32),
    senderTimeMs: Math.floor(r() * 2 ** 32),
    face: { weights, tracked },
    head:
      r() < 0.9
        ? { position: [span(r, 3), span(r, 1), span(r, 3)], rotation: randomQuat(r) }
        : null,
    left: r() < 0.8 ? randomHand(r) : null,
    right: r() < 0.8 ? randomHand(r) : null,
  };
}

function expectValid(frame: MotionFrame): void {
  const nums: number[] = [
    ...frame.face.weights,
    frame.sender,
    frame.session,
    frame.sequence,
    frame.senderTimeMs,
  ];
  const quats: Quat[] = [];
  if (frame.head) {
    nums.push(...frame.head.position);
    quats.push(frame.head.rotation);
  }
  for (const hand of [frame.left, frame.right]) {
    if (!hand) continue;
    expect(hand.joints).toHaveLength(HAND_JOINTS);
    expect(hand.joints[WRIST]).not.toBeNull();
    for (const p of hand.joints) if (p) nums.push(...p);
    if (hand.wristRotation) quats.push(hand.wristRotation);
  }
  for (const v of nums) expect(Number.isFinite(v)).toBe(true);
  for (const q of quats) {
    q.forEach((v) => expect(Number.isFinite(v)).toBe(true));
    expect(Math.abs(Math.hypot(...q) - 1)).toBeLessThan(1e-9);
  }
  for (const w of frame.face.weights) {
    expect(w).toBeGreaterThanOrEqual(0);
    expect(w).toBeLessThanOrEqual(1);
  }
}

describe('packet size', () => {
  it('is the documented 319 bytes, under the 320-byte budget', () => {
    expect(MOTION_PACKET_BYTES).toBe(319);
    expect(encode(randomFrame(rng(7)))).toHaveLength(319);
    const empty = encode({
      sender: 0,
      session: 0,
      sequence: 0,
      senderTimeMs: 0,
      face: speechOnlyFace([]),
      head: null,
      left: null,
      right: null,
    });
    expect(empty).toHaveLength(319);
  });
});

describe('round trip', () => {
  const r = rng(42);
  let worstWeight = 0;
  let worstPos = 0;
  let worstDeg = 0;

  it('keeps weights within 1/255, positions within 1 mm and rotations within 0.5deg', () => {
    for (let n = 0; n < 2000; n += 1) {
      const sent = randomFrame(r);
      const got = decode(encode(sent));
      expect(got).not.toBeNull();
      const frame = got as MotionFrame;
      expect(frame.sender).toBe(sent.sender);
      expect(frame.session).toBe(sent.session);
      expect(frame.sequence).toBe(sent.sequence);
      expect(frame.senderTimeMs).toBe(sent.senderTimeMs);
      for (let c = 0; c < FACE_CHANNELS; c += 1) {
        expect(frame.face.tracked[c]).toBe(sent.face.tracked[c]);
        const want = sent.face.tracked[c] ? sent.face.weights[c] : 0;
        worstWeight = Math.max(worstWeight, Math.abs(frame.face.weights[c] - want));
      }
      expect(frame.head === null).toBe(sent.head === null);
      if (sent.head && frame.head) {
        for (let i = 0; i < 3; i += 1) {
          worstPos = Math.max(worstPos, Math.abs(frame.head.position[i] - sent.head.position[i]));
        }
        worstDeg = Math.max(worstDeg, angleDeg(frame.head.rotation, sent.head.rotation));
      }
      for (const side of ['left', 'right'] as const) {
        const a = sent[side];
        const b = frame[side];
        expect(b === null).toBe(a === null);
        if (!a || !b) continue;
        expect(b.wristRotation === null).toBe(a.wristRotation === null);
        if (a.wristRotation && b.wristRotation) {
          worstDeg = Math.max(worstDeg, angleDeg(a.wristRotation, b.wristRotation));
        }
        for (let j = 0; j < HAND_JOINTS; j += 1) {
          const pa = a.joints[j];
          const pb = b.joints[j];
          expect(pb === null).toBe(pa === null);
          if (!pa || !pb) continue;
          for (let i = 0; i < 3; i += 1) worstPos = Math.max(worstPos, Math.abs(pa[i] - pb[i]));
        }
      }
    }
    expect(worstWeight).toBeLessThanOrEqual(1 / 255);
    expect(worstPos).toBeLessThanOrEqual(0.001);
    expect(worstDeg).toBeLessThan(0.5);
    // Real precision, so a regression in either shows up as a failure here.
    expect(worstPos).toBeLessThanOrEqual(0.0005 + 1e-9);
    expect(worstDeg).toBeLessThan(0.25);
  });

  it('treats q and -q as the same rotation', () => {
    const q = randomQuat(rng(3));
    const neg: Quat = [-q[0], -q[1], -q[2], -q[3]];
    const frame = randomFrame(rng(4));
    frame.head = { position: [0, 0, 0], rotation: neg };
    const got = decode(encode(frame));
    expect(angleDeg(got!.head!.rotation, q)).toBeLessThan(0.25);
  });

  it('sends a joint farther than 511 mm from its wrist as absent', () => {
    const frame = randomFrame(rng(5));
    const hand = randomHand(rng(6));
    const w = hand.joints[WRIST] as Vec3;
    hand.joints[25] = [w[0] + 0.6, w[1], w[2]];
    hand.joints[24] = [w[0] + 0.5, w[1], w[2]];
    frame.right = hand;
    const got = decode(encode(frame))!;
    expect(got.right!.joints[25]).toBeNull();
    expect(got.right!.joints[24]![0]).toBeCloseTo(w[0] + 0.5, 3);
  });

  it('refuses to encode a head beyond +/-32.767 m or a non-finite value', () => {
    const frame = randomFrame(rng(8));
    frame.head = { position: [40, 0, 0], rotation: [0, 0, 0, 1] };
    expect(() => encode(frame)).toThrow(RangeError);
    frame.head = { position: [NaN, 0, 0], rotation: [0, 0, 0, 1] };
    expect(() => encode(frame)).toThrow(RangeError);
  });
});

describe('speechOnlyFace', () => {
  it('marks only the audio-derived mouth channels tracked', () => {
    const expression = Array.from({ length: FACE_CHANNELS }, (_, i) => (i % 10) / 10);
    const face = speechOnlyFace(expression);
    const want = new Set([
      24, 42, 43, 40, 41, 61, 62, 51, 52, 32, 33,
      // Lips pressing, funnelling and tucking, and the tongue.
      34, 35, 36, 37, 38, 39, 44, 46, 50, 63, 66,
    ]);
    expect(new Set(SPEECH_MOUTH_CHANNELS)).toEqual(want);
    // Blinks are idle motion's, never sent as tracked.
    for (const ref of [GNM68_MOUTH.blink].flat()) {
      expect(face.tracked[typeof ref === 'number' ? ref : ref!.index]).toBe(0);
    }
    for (let c = 0; c < FACE_CHANNELS; c += 1) {
      expect(face.tracked[c]).toBe(want.has(c) ? 1 : 0);
      expect(face.weights[c]).toBeCloseTo(want.has(c) ? expression[c] : 0);
    }
    const got = decode(
      encode({
        sender: 1,
        session: 2,
        sequence: 3,
        senderTimeMs: 4,
        face,
        head: null,
        left: null,
        right: null,
      })
    )!;
    expect(Array.from(got.face.tracked)).toEqual(Array.from(face.tracked));
  });
});

describe('decode rejects', () => {
  const valid = encode(randomFrame(rng(11)));
  const mutate = (fn: (b: Uint8Array) => void) => {
    const b = valid.slice();
    fn(b);
    return decode(b);
  };

  it('the valid packet itself decodes', () => {
    expect(decode(valid)).not.toBeNull();
  });
  it('a wrong length', () => {
    expect(decode(valid.slice(0, 318))).toBeNull();
    expect(decode(new Uint8Array(320))).toBeNull();
    expect(decode(new Uint8Array(0))).toBeNull();
  });
  it('an unknown version', () => {
    expect(mutate((b) => (b[0] = 2))).toBeNull();
    expect(mutate((b) => (b[0] = 0))).toBeNull();
  });
  it('reserved flag bits', () => {
    expect(mutate((b) => (b[1] |= 0x80))).toBeNull();
  });
  it('a weight on an untracked channel', () => {
    const frame = randomFrame(rng(12));
    frame.face.tracked[5] = 0;
    const b = encode(frame);
    b[18 + 5] = 9;
    expect(decode(b)).toBeNull();
  });
  it('a smallest-three that reconstructs to a non-unit quaternion', () => {
    const frame = randomFrame(rng(13));
    frame.head = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
    const b = encode(frame);
    // All three small components at +1/sqrt2: their squares sum to 1.5.
    new DataView(b.buffer).setUint32(101, (3 << 30) | (1023 << 20) | (1023 << 10) | 1023, true);
    expect(decode(b)).toBeNull();
  });
  it('a dropped component smaller than a kept one', () => {
    const frame = randomFrame(rng(14));
    frame.head = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
    const b = encode(frame);
    // Kept 0.7 and 0.7: the dropped one reconstructs to ~0.14, so it was not the largest.
    const u = Math.round(((0.7 / Math.SQRT1_2 + 1) / 2) * 1023);
    new DataView(b.buffer).setUint32(101, ((3 << 30) | (u << 20) | (u << 10) | 511) >>> 0, true);
    expect(decode(b)).toBeNull();
  });
  it('non-Uint8Array input', () => {
    expect(decode(null as unknown as Uint8Array)).toBeNull();
    expect(decode([1, 2, 3] as unknown as Uint8Array)).toBeNull();
  });
});

describe('fuzz', () => {
  const check = (bytes: Uint8Array) => {
    let out: MotionFrame | null = null;
    expect(() => {
      out = decode(bytes);
    }).not.toThrow();
    if (out) expectValid(out);
    return out;
  };

  it('never throws on 10,000 random byte arrays', () => {
    const r = rng(99);
    let accepted = 0;
    for (let n = 0; n < 10000; n += 1) {
      // Half at the packet length with a valid version, so the deep checks run.
      const len = n % 2 ? Math.floor(r() * 400) : MOTION_PACKET_BYTES;
      const b = new Uint8Array(len);
      for (let i = 0; i < len; i += 1) b[i] = Math.floor(r() * 256);
      if (n % 2 === 0) b[0] = 1;
      if (check(b)) accepted += 1;
    }
    // Random bytes at the right length almost never form a packet: zero-byte rules reject them.
    expect(accepted).toBe(0);
  });

  it('never throws on 10,000 truncations and bit flips of valid packets', () => {
    const r = rng(1234);
    let decoded = 0;
    for (let n = 0; n < 10000; n += 1) {
      const packet = encode(randomFrame(r));
      let b: Uint8Array;
      if (n % 3 === 0) {
        b = packet.slice(0, Math.floor(r() * MOTION_PACKET_BYTES));
      } else {
        b = packet.slice();
        const flips = 1 + Math.floor(r() * 4);
        for (let k = 0; k < flips; k += 1) {
          b[Math.floor(r() * b.length)] ^= 1 << Math.floor(r() * 8);
        }
      }
      if (check(b)) decoded += 1;
    }
    // Some flips land on in-range data (a position or weight bit) and still decode validly.
    expect(decoded).toBeGreaterThan(0);
    expect(decoded).toBeLessThan(10000);
  });
});

describe('call space', () => {
  // The local user faces -Z from the origin; the pair stands 1.5 m ahead.
  const localAnchor: PersonaPlacement = { position: [0, 1.5, -1.5], yaw: 0 };
  // The remote device placed its pair somewhere else, turned 30 degrees.
  const remoteAnchor: PersonaPlacement = { position: [2, 1.4, -3], yaw: 30 };
  const remoteSeat = callSeats(remoteAnchor).remote;

  const forwardOf = (p: PersonaPlacement): Vec3 => {
    const y = (p.yaw * Math.PI) / 180;
    return [Math.sin(y), 0, Math.cos(y)];
  };
  /** A persona faces +Z in its eye frame, so its right is -X turned by its yaw. */
  const rightOf = (p: PersonaPlacement): Vec3 => {
    const y = (p.yaw * Math.PI) / 180;
    return [-Math.cos(y), 0, Math.sin(y)];
  };
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

  it('puts the local viewer seat where callSeats puts the viewer, facing the pair', () => {
    const seat = viewerSeat(localAnchor);
    expect(seat.position[0]).toBeCloseTo(0);
    expect(seat.position[1]).toBeCloseTo(1.5);
    expect(seat.position[2]).toBeCloseTo(0);
    const f = forwardOf(seat);
    expect(f[2]).toBeCloseTo(-1);
  });

  it('maps a head sitting at the seat to the call origin, looking along +Z', () => {
    const seat = viewerSeat(localAnchor);
    const head = headToCall(seat, { position: [0, 1.5, 0], forward: [0, 0, -1], up: [0, 1, 0] });
    head.position.forEach((v) => expect(v).toBeCloseTo(0));
    expect(angleDeg(head.rotation, [0, 0, 0, 1])).toBeLessThan(1e-4);
  });

  it('shows a right hand raised in front of the local user as the persona’s right hand in front of it', () => {
    const local = viewerSeat(localAnchor);
    // Right hand 40 cm ahead, 20 cm to the user's right (+X when facing -Z), 10 cm up.
    const hand: Vec3 = [0.2, 1.6, -0.4];
    const call = pointToCall(local, hand);
    expect(call[0]).toBeCloseTo(-0.2);
    expect(call[1]).toBeCloseTo(0.1);
    expect(call[2]).toBeCloseTo(0.4);

    const world = pointFromCall(remoteSeat, call);
    const d = sub(world, remoteSeat.position);
    expect(dot(d, forwardOf(remoteSeat))).toBeCloseTo(0.4);
    expect(dot(d, rightOf(remoteSeat))).toBeCloseTo(0.2);
    expect(d[1]).toBeCloseTo(0.1);

    // The persona is turned toward the viewer (and partly its neighbour), so its right is on the viewer's left.
    const viewer = viewerSeat(remoteAnchor);
    const viewerLeft: Vec3 = [
      Math.cos((viewer.yaw * Math.PI) / 180),
      0,
      -Math.sin((viewer.yaw * Math.PI) / 180),
    ];
    expect(dot(rightOf(remoteSeat), viewerLeft)).toBeGreaterThan(0.5);
  });

  it('carries rotations: a palm facing the local user’s forward faces the persona’s forward', () => {
    const local = viewerSeat(localAnchor);
    const r = rng(21);
    for (let n = 0; n < 50; n += 1) {
      const q = randomQuat(r);
      const back = rotationFromCall(local, rotationToCall(local, q));
      expect(angleDeg(back, q)).toBeLessThan(1e-4);
    }
    // A local rotation whose +Z is the user's forward (-Z world).
    const lookingForward: Quat = [0, 1, 0, 0];
    const remote = rotationFromCall(remoteSeat, rotationToCall(local, lookingForward));
    const z = rotateByQuat(remote, [0, 0, 1]);
    const f = forwardOf(remoteSeat);
    z.forEach((v, i) => expect(v).toBeCloseTo(f[i]));
  });

  it('round-trips points through any seat', () => {
    const r = rng(22);
    for (let n = 0; n < 50; n += 1) {
      const seat: PersonaPlacement = {
        position: [span(r, 5), span(r, 2), span(r, 5)],
        yaw: span(r, 360),
      };
      const p: Vec3 = [span(r, 3), span(r, 3), span(r, 3)];
      const back = pointFromCall(seat, pointToCall(seat, p));
      back.forEach((v, i) => expect(v).toBeCloseTo(p[i], 9));
    }
  });

  it('carries a tracked Viro hand and head through a packet onto the remote seat', () => {
    const local = viewerSeat(localAnchor);
    const frame: HandFrame = {
      at: 1,
      joints: {
        wrist: { position: [0.2, 1.3, -0.35], orientation: [0, 1, 0, 0], radius: 0.02 },
        middleProximal: { position: [0.2, 1.38, -0.37], radius: 0.01 },
        indexTip: { position: [0.17, 1.5, -0.4], radius: 0.008 },
      },
    };
    const head = {
      position: [0.05, 1.55, 0.02] as Vec3,
      forward: [0, 0, -1] as Vec3,
      up: [0, 1, 0] as Vec3,
    };
    const hand = handToCall(local, frame)!;
    expect(hand.joints.filter(Boolean)).toHaveLength(3);
    const got = decode(
      encode({
        sender: peerHash('peer-a'),
        session: 9,
        sequence: 1,
        senderTimeMs: 1000,
        face: speechOnlyFace([]),
        head: headToCall(local, head),
        left: null,
        right: hand,
      })
    )!;
    expect(got.sender).toBe(peerHash('peer-a'));
    const remoteFrame = handFromCall(remoteSeat, got.right!, 2);
    expect(Object.keys(remoteFrame.joints).sort()).toEqual(['indexTip', 'middleProximal', 'wrist']);
    const remoteHead = headFromCall(remoteSeat, got.head!);
    // The tip keeps its offset from the head, turned onto the persona: forward is forward, right is right.
    const tip = sub(remoteFrame.joints.indexTip.position, remoteHead.position);
    const tipLocal = sub(frame.joints.indexTip.position, head.position);
    expect(dot(tip, forwardOf(remoteSeat))).toBeCloseTo(-tipLocal[2], 2);
    expect(dot(tip, rightOf(remoteSeat))).toBeCloseTo(tipLocal[0], 2);
    expect(remoteHead.forward[0]).toBeCloseTo(forwardOf(remoteSeat)[0], 2);
    expect(remoteHead.forward[2]).toBeCloseTo(forwardOf(remoteSeat)[2], 2);
    expect(remoteFrame.joints.wrist.orientation).toBeDefined();
    expect(handToCall(local, null)).toBeNull();
    expect(handToCall(local, { at: 0, joints: { indexTip: frame.joints.indexTip } })).toBeNull();
  });
});

describe('peerHash', () => {
  it('is a stable u32 that tells peers apart', () => {
    expect(peerHash('')).toBe(0x811c9dc5);
    expect(peerHash('a')).toBe(0xe40c292c);
    expect(peerHash('peer-1')).not.toBe(peerHash('peer-2'));
    expect(Number.isInteger(peerHash('x'.repeat(100)))).toBe(true);
  });
});
