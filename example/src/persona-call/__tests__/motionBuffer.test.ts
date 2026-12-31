/* eslint-disable no-bitwise -- seeded PRNG and u32 sequence numbers */
import {
  createMotionBuffer,
  createMotionBuffers,
  sequenceAfter,
  type MotionFrameInput,
  type MotionSample,
  type Quat,
  type Vec3,
} from '../motionBuffer';

const fakeClock = (start = 0) => {
  let t = start;
  return { now: () => t, set: (ms: number) => (t = ms) };
};

const FACE = 68;
const JOINTS = 26;

interface Motion {
  position: Vec3;
  rotation: Quat;
  weight: number;
}

const yaw = (rad: number): Quat => [0, Math.sin(rad / 2), 0, Math.cos(rad / 2)];

const hand = (offset: number) => ({
  joints: Array.from({ length: JOINTS }, (_, i): Vec3 | null => [offset + i * 0.01, 1, 0.3]),
  wristRotation: [0, 0, 0, 1] as Quat,
});

function frame(
  sequence: number,
  senderTimeMs: number,
  m: Partial<Motion> = {},
  extra: Partial<MotionFrameInput> = {}
): MotionFrameInput {
  const weights = new Float32Array(FACE).fill(m.weight ?? 0.5);
  const tracked = new Uint8Array(FACE).fill(1);
  return {
    session: 1,
    sequence,
    senderTimeMs,
    face: { weights, tracked },
    head: { position: m.position ?? [0, 1.6, 0], rotation: m.rotation ?? [0, 0, 0, 1] },
    left: null,
    right: null,
    ...extra,
  };
}

const quatAngle = (a: Quat, b: Quat): number => {
  const d = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]);
  return 2 * Math.acos(Math.min(1, d));
};
const dist = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Deterministic PRNG (mulberry32). */
function prng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The sender's true motion at sender time `ms`. */
const truth = (ms: number): Motion => {
  const s = ms / 1000;
  return {
    position: [
      0.08 * Math.sin(2 * Math.PI * 0.5 * s),
      1.6 + 0.03 * Math.sin(2 * Math.PI * 0.9 * s),
      0.05 * Math.cos(2 * Math.PI * 0.35 * s),
    ],
    rotation: yaw(0.5 * Math.sin(2 * Math.PI * 0.3 * s)),
    weight: 0.5 + 0.4 * Math.sin(2 * Math.PI * 0.7 * s),
  };
};

const SENDER_HZ = 30;
const SAMPLE_MS = 1000 / 90;

/** The true motion's largest per-sample head step at 90 Hz over `durationMs`. */
function trueMaxStep(durationMs: number): { position: number; rotation: number } {
  let position = 0;
  let rotation = 0;
  for (let t = 0; t < durationMs; t += SAMPLE_MS) {
    const a = truth(t);
    const b = truth(t + SAMPLE_MS);
    position = Math.max(position, dist(a.position, b.position));
    rotation = Math.max(rotation, quatAngle(a.rotation, b.rotation));
  }
  return { position, rotation };
}

it('compares uint32 sequence numbers across the wrap', () => {
  expect(sequenceAfter(1, 0)).toBe(true);
  expect(sequenceAfter(0, 0xffffffff)).toBe(true);
  expect(sequenceAfter(0xffffffff, 0)).toBe(false);
  expect(sequenceAfter(5, 5)).toBe(false);
  expect(sequenceAfter(0x80000000, 0)).toBe(false);
});

it('drops duplicate and already-played sequences', () => {
  const clock = fakeClock();
  const b = createMotionBuffer({ now: clock.now });
  expect(b.push(frame(10, 0), 0)).toBe(true);
  expect(b.push(frame(10, 0), 5)).toBe(false);
  expect(b.push(frame(12, 66), 66)).toBe(true);
  expect(b.push(frame(11, 33), 70)).toBe(true);
  expect(b.push(frame(11, 33), 71)).toBe(false);
  clock.set(150);
  expect(b.sample().state).not.toBe('buffering');
  expect(b.push(frame(10, 0), 150)).toBe(false);
  expect(b.push(frame(9, -33), 150)).toBe(false);
  expect(b.push(frame(13, 100), 150)).toBe(true);
});

it('orders and drops across the uint32 wrap', () => {
  const clock = fakeClock();
  const b = createMotionBuffer({ now: clock.now });
  const seqs = [0xfffffffe, 0xffffffff, 0, 1];
  seqs.forEach((s, i) => {
    expect(b.push(frame(s, i * 100, { position: [i, 0, 0] }), i * 100)).toBe(true);
  });
  expect(b.push(frame(0xffffffff, 100), 300)).toBe(false);
  clock.set(350);
  const out = b.sample();
  expect(out.frame?.head?.position[0]).toBeCloseTo(2.5);
  expect(b.push(frame(0xfffffffd, -100), 350)).toBe(false);
  expect(b.push(frame((0 + 0x80000000) >>> 0, 0), 350)).toBe(false);
  expect(b.push(frame(2, 400, { position: [4, 0, 0] }), 400)).toBe(true);
});

describe('interpolation', () => {
  const quarter = yaw(Math.PI / 2);
  const play = (second: MotionFrameInput) => {
    const clock = fakeClock();
    const b = createMotionBuffer({ now: clock.now });
    b.push(frame(1, 0, { position: [0, 0, 0], weight: 0.2 }), 0);
    b.push(second, 100);
    clock.set(150);
    return b.sample();
  };

  it('lerps positions and weights at the midpoint', () => {
    const out = play(frame(2, 100, { position: [1, 2, 3], weight: 0.6, rotation: quarter }));
    const p = out.frame!.head!.position;
    expect(p[0]).toBeCloseTo(0.5);
    expect(p[1]).toBeCloseTo(1);
    expect(p[2]).toBeCloseTo(1.5);
    expect(out.frame!.face.weights[0]).toBeCloseTo(0.4);
    expect(out.frame!.senderTimeMs).toBeCloseTo(50);
  });

  it('slerps halfway on the short arc and stays unit length', () => {
    for (const r of [quarter, quarter.map((x) => -x) as Quat]) {
      const q = play(frame(2, 100, { rotation: r })).frame!.head!.rotation;
      expect(quatAngle(q, [0, 0, 0, 1])).toBeCloseTo(Math.PI / 4, 6);
      expect(quatAngle(q, yaw(Math.PI / 4))).toBeCloseTo(0, 6);
      expect(Math.hypot(...q)).toBeCloseTo(1, 9);
    }
  });

  it('does not invent a channel either neighbour leaves untracked', () => {
    const second = frame(2, 100, { weight: 0.9 });
    const tracked = new Uint8Array(FACE).fill(1);
    tracked[7] = 0;
    const out = play({ ...second, face: { weights: second.face.weights, tracked } });
    expect(out.frame!.face.tracked[7]).toBe(0);
    expect(out.frame!.face.weights[7]).toBe(0);
    expect(out.frame!.face.tracked[8]).toBe(1);
  });
});

interface Packet {
  frame: MotionFrameInput;
  arrival: number;
}

/** Runs `packets` through a buffer sampled at 90 Hz from `fromMs` to `toMs`. */
function run(packets: Packet[], fromMs: number, toMs: number) {
  const clock = fakeClock(fromMs);
  const b = createMotionBuffer({ now: clock.now });
  const queue = [...packets].sort((x, y) => x.arrival - y.arrival);
  const out: MotionSample[] = [];
  let next = 0;
  for (let t = fromMs; t <= toMs; t += SAMPLE_MS) {
    clock.set(t);
    while (next < queue.length && queue[next].arrival <= t) {
      b.push(queue[next].frame, queue[next].arrival);
      next++;
    }
    out.push(b.sample());
  }
  return out;
}

it.each([0x5eed, 1, 7, 99])(
  'plays a lossy, jittery, reordered 30 Hz stream without jumps (seed %i)',
  (seed: number) => {
    const rand = prng(seed);
    const SENDER_CLOCK = 987654; // sender clock runs this far ahead of ours
    const BASE_LATENCY = 40;
    const DURATION = 60_000;
    const packets: Packet[] = [];
    let lost = 0;
    let reordered = 0;
    let latest = -Infinity;
    const arrivals: number[] = [];
    for (let k = 0; k * (1000 / SENDER_HZ) < DURATION; k++) {
      const sent = k * (1000 / SENDER_HZ);
      if (rand() < 0.1) {
        lost++;
        continue;
      }
      const arrival = sent + BASE_LATENCY + rand() * 80;
      arrivals.push(arrival);
      if (arrival < latest) reordered++;
      latest = Math.max(latest, arrival);
      packets.push({ frame: frame(k, sent + SENDER_CLOCK, truth(sent)), arrival });
    }
    const samples = run(packets, 0, DURATION);
    const step = trueMaxStep(DURATION);

    // Threshold: in every state, no output step may exceed 1.25x the true
    // motion's own largest step per 90 Hz sample. Linear chords never outrun
    // the arc, the play head slews at most 10%, and an underrun stalls the play
    // head instead of skipping motion, so honest playout stays near 1.1x.
    const JUMP_RATIO = 1.25;
    let maxPos = 0;
    let maxRot = 0;
    let maxErr = 0;
    let maxWeightStep = 0;
    let delaySum = 0;
    let delayMax = 0;
    let played = 0;
    const counts: Record<string, number> = {};
    let prev: MotionSample | null = null;
    for (const s of samples) {
      counts[s.state] = (counts[s.state] ?? 0) + 1;
      if (prev && s.timeMs < prev.timeMs) throw new Error('time went backwards');
      if (s.frame && prev?.frame) {
        const p = dist(s.frame.head!.position, prev.frame.head!.position);
        const r = quatAngle(s.frame.head!.rotation, prev.frame.head!.rotation);
        maxPos = Math.max(maxPos, p);
        maxRot = Math.max(maxRot, r);
        maxWeightStep = Math.max(maxWeightStep, Math.abs(s.weight - prev.weight));
      }
      if (s.frame && s.state === 'live') {
        const sent = s.frame.senderTimeMs - SENDER_CLOCK;
        maxErr = Math.max(maxErr, dist(s.frame.head!.position, truth(sent).position));
        const delay = s.timeMs - sent - BASE_LATENCY;
        delaySum += delay;
        delayMax = Math.max(delayMax, delay);
        played++;
      }
      prev = s;
    }
    const report = {
      lost,
      reordered,
      counts,
      posRatio: +(maxPos / step.position).toFixed(3),
      rotRatio: +(maxRot / step.rotation).toFixed(3),
      maxWeightStep: +maxWeightStep.toFixed(3),
      maxErrMm: +(maxErr * 1000).toFixed(2),
      meanDelayMs: Math.round(delaySum / played),
      maxDelayMs: Math.round(delayMax),
    };
    console.log(`[motionBuffer] loss sim seed ${seed} ${JSON.stringify(report)}`);
    expect(reordered).toBeGreaterThan(100);
    expect(lost).toBeGreaterThan(100);
    expect(report.posRatio).toBeLessThanOrEqual(JUMP_RATIO);
    expect(report.rotRatio).toBeLessThanOrEqual(JUMP_RATIO);
    expect(report.maxWeightStep).toBeLessThan(0.1);
    expect((counts.holding ?? 0) / samples.length).toBeLessThan(0.005);
    expect(counts.live / samples.length).toBeGreaterThan(0.98);
    expect(report.maxErrMm).toBeLessThan(5);
    expect(report.maxDelayMs).toBeLessThanOrEqual(250 + 80);
  }
);

describe('a 2 s outage', () => {
  const LATENCY = 40;
  const packets: Packet[] = [];
  for (let k = 0; k * (1000 / SENDER_HZ) < 12_000; k++) {
    const sent = k * (1000 / SENDER_HZ);
    if (sent >= 5000 && sent < 7000) continue;
    packets.push({ frame: frame(k, sent, truth(sent)), arrival: sent + LATENCY });
  }
  const samples = run(packets, 0, 12_000);
  const lastBefore = Math.floor(4999 / (1000 / SENDER_HZ)) * (1000 / SENDER_HZ);
  // The play head runs `LATENCY + 100` ms behind sender time.
  const ranOut = lastBefore + LATENCY + 100;
  const outage = samples.filter((s) => s.timeMs > ranOut && s.timeMs < 7000 + LATENCY + 100);

  it('holds at most 150 ms at full presence', () => {
    const holding = outage.filter((s) => s.state === 'holding');
    expect(holding.length).toBeGreaterThan(0);
    for (const s of holding) {
      expect(s.timeMs - ranOut).toBeLessThanOrEqual(150 + SAMPLE_MS);
      expect(s.weight).toBe(1);
    }
  });

  it('eases presence to 0 over 400 ms, monotonically and without steps', () => {
    for (let i = 1; i < outage.length; i++) {
      expect(outage[i].weight).toBeLessThanOrEqual(outage[i - 1].weight);
      expect(outage[i - 1].weight - outage[i].weight).toBeLessThan(0.05);
    }
    const zero = outage.find((s) => s.weight === 0)!;
    expect(zero.timeMs - ranOut).toBeGreaterThanOrEqual(550 - SAMPLE_MS);
    expect(zero.timeMs - ranOut).toBeLessThanOrEqual(550 + 2 * SAMPLE_MS);
    expect(zero.state).toBe('lost');
    expect(Array.from(zero.frame!.face.tracked).every((t) => t === 0)).toBe(true);
  });

  it('never shows one frozen frame past the hold window while present', () => {
    const key = (s: MotionSample) =>
      JSON.stringify([s.frame!.head, Array.from(s.frame!.face.weights)]);
    let run0 = 0;
    let longest = 0;
    for (let i = 1; i < samples.length; i++) {
      const s = samples[i];
      const p = samples[i - 1];
      if (s.frame && p.frame && s.weight > 0 && key(s) === key(p)) {
        longest = Math.max(longest, s.timeMs - samples[run0].timeMs);
      } else {
        run0 = i;
      }
    }
    expect(longest).toBeLessThanOrEqual(150);
  });

  it('recovers by easing back in, then plays live', () => {
    const back = samples.filter((s) => s.timeMs >= 7000 + LATENCY + 100);
    const firstLive = back.findIndex((s) => s.state !== 'lost');
    expect(back[firstLive].state).toBe('recovering');
    const ramp = back.slice(firstLive, firstLive + 30);
    for (let i = 1; i < ramp.length; i++) {
      expect(ramp[i].weight).toBeGreaterThanOrEqual(ramp[i - 1].weight);
      expect(ramp[i].weight - ramp[i - 1].weight).toBeLessThan(0.1);
    }
    const live = back.find((s) => s.state === 'live')!;
    expect(live.timeMs - back[firstLive].timeMs).toBeLessThanOrEqual(200 + SAMPLE_MS);
    expect(live.weight).toBe(1);
    const want = truth(live.frame!.senderTimeMs);
    expect(dist(live.frame!.head!.position, want.position)).toBeLessThan(0.002);
  });
});

it('resets on a new session and ignores late frames from the old one', () => {
  const clock = fakeClock();
  const b = createMotionBuffer({ now: clock.now });
  const samples: MotionSample[] = [];
  const at = (t: number) => {
    clock.set(t);
    samples.push(b.sample());
  };
  let t = 0;
  for (let k = 0; k < 30; k++, t += 33) {
    b.push(frame(k + 1000, k * 33, { position: [0, 0, 0] }), t);
    at(t);
  }
  expect(samples[samples.length - 1].state).toBe('live');
  const resetAt = t;
  for (let k = 0; k < 30; k++, t += 33) {
    const other = { session: 2 };
    expect(b.push(frame(k, 500_000 + k * 33, { position: [1, 0, 0] }, other), t)).toBe(true);
    if (k === 2) {
      expect(b.push(frame(1031, 31 * 33), t)).toBe(false);
    }
    at(t);
  }
  expect(b.session).toBe(2);
  const after = samples.filter((s) => s.timeMs >= resetAt);
  expect(after[0].state).toBe('buffering');
  const last = after[after.length - 1];
  expect(last.state).toBe('live');
  expect(last.frame!.head!.position[0]).toBeCloseTo(1);
  expect(last.frame!.session).toBe(2);
  for (let i = 1; i < after.length; i++) {
    const step = dist(after[i].frame!.head!.position, after[i - 1].frame!.head!.position);
    // One metre blended over the 200 ms recovery window at 33 ms per sample.
    expect(step).toBeLessThan(0.3);
  }
});

it('fades an absent hand out instead of snapping', () => {
  const clock = fakeClock();
  const b = createMotionBuffer({ now: clock.now });
  const out: MotionSample[] = [];
  for (let k = 0; k < 90; k++) {
    const t = k * (1000 / SENDER_HZ);
    const withHand = k < 45 ? { right: hand(0.2) } : {};
    b.push(frame(k, t, {}, withHand), t);
    for (let s = 0; s < 3; s++) {
      clock.set(t + s * SAMPLE_MS);
      out.push(b.sample());
    }
  }
  const weights = out.map((s) => s.frame?.right?.weight ?? 0);
  const peak = weights.indexOf(1);
  expect(peak).toBeGreaterThan(0);
  for (let i = 1; i < weights.length; i++) {
    expect(Math.abs(weights[i] - weights[i - 1])).toBeLessThan(0.1);
  }
  const fadeStart = weights.lastIndexOf(1);
  const gone = weights.findIndex((w, i) => i > fadeStart && w === 0);
  expect(out[gone].frame!.right).toBeNull();
  expect(out[gone].timeMs - out[fadeStart].timeMs).toBeGreaterThanOrEqual(250 - SAMPLE_MS);
  expect(out[gone].timeMs - out[fadeStart].timeMs).toBeLessThanOrEqual(250 + 4 * SAMPLE_MS);
  expect(out[out.length - 1].frame!.left).toBeNull();
});

it('fades an absent head out and keeps its last pose meanwhile', () => {
  const clock = fakeClock();
  const b = createMotionBuffer({ now: clock.now });
  const out: MotionSample[] = [];
  for (let k = 0; k < 60; k++) {
    const t = k * (1000 / SENDER_HZ);
    b.push(frame(k, t, { position: [0.1, 1.6, 0] }, k < 30 ? {} : { head: null }), t);
    for (let s = 0; s < 3; s++) {
      clock.set(t + s * SAMPLE_MS);
      out.push(b.sample());
    }
  }
  const fading = out.filter((s) => s.frame?.head && s.frame.head.weight < 1 && s.weight === 1);
  expect(fading.length).toBeGreaterThan(10);
  for (const s of fading) expect(s.frame!.head!.position).toEqual([0.1, 1.6, 0]);
  const last = out[out.length - 1];
  expect(last.state).toBe('live');
  expect(last.frame!.head).toBeNull();
});

it('leaves a joint or wrist rotation missing from either neighbour missing', () => {
  const clock = fakeClock();
  const b = createMotionBuffer({ now: clock.now });
  const a = hand(0);
  const c = hand(0.1);
  c.joints[5] = null;
  b.push(frame(1, 0, {}, { right: a }), 0);
  b.push(frame(2, 100, {}, { right: { joints: c.joints, wristRotation: null } }), 100);
  clock.set(150);
  const right = b.sample().frame!.right!;
  expect(right.joints[5]).toBeNull();
  expect(right.wristRotation).toBeNull();
  expect(right.joints[6]![0]).toBeCloseTo(0.05 + 0.06);
});

it('plays across the u32 wrap of the sender clock', () => {
  const clock = fakeClock();
  const b = createMotionBuffer({ now: clock.now });
  const start = 0xffffffff - 50;
  for (let k = 0; k < 6; k++) {
    const sent = (start + k * 33) >>> 0;
    b.push(frame(k, sent, { position: [k, 0, 0] }), 1000 + k * 33);
  }
  clock.set(1000 + 100 + 66 + 16.5);
  const out = b.sample();
  expect(out.frame!.head!.position[0]).toBeCloseTo(2.5);
  expect(out.frame!.senderTimeMs).toBeCloseTo(start + 82.5);
});

it('keeps output time monotonic when the clock steps back', () => {
  const clock = fakeClock(1000);
  const b = createMotionBuffer({ now: clock.now });
  expect(b.sample().timeMs).toBe(1000);
  clock.set(900);
  expect(b.sample().timeMs).toBe(1000);
  clock.set(1010);
  expect(b.sample().timeMs).toBe(1010);
});

it('holds one buffer per peer', () => {
  const buffers = createMotionBuffers({ now: () => 0 });
  const a = buffers.get('peer-a');
  expect(buffers.get('peer-a')).toBe(a);
  expect(buffers.get('peer-b')).not.toBe(a);
  expect(buffers.peers()).toEqual(['peer-a', 'peer-b']);
  expect(buffers.delete('peer-a')).toBe(true);
  expect(buffers.has('peer-a')).toBe(false);
});
