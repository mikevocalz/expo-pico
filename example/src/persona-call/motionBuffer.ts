/* eslint-disable no-bitwise -- uint32 serial-number arithmetic */
/**
 * Playout for a remote persona's motion channel: one buffer per peer turns
 * decoded motion frames, which arrive late, out of order or not at all, into
 * a pose sampled once per rendered frame. Pure; no React state.
 *
 * Timing model
 *   - Sender time is a wrapping u32. Each accepted frame is unwrapped against
 *     the last one by signed 32-bit difference, so playout runs on a
 *     continuous sender timeline.
 *   - Every accepted frame yields an offset `receivedAtMs - senderTimeMs`:
 *     the clock difference plus this frame's network delay. The smallest
 *     offset over the last `offsetWindow` frames comes from the frame that
 *     queued least, so it estimates the clock difference plus the base delay
 *     and ignores jitter, which only ever adds. The window counts frames, not
 *     milliseconds, so an outage does not empty it, and sliding it lets the
 *     estimate follow sender clock drift.
 *   - The play head is a sender time. Its target is
 *     `now - minOffset - delay`: each frame is due `delay` after the fastest
 *     frame would have arrived. Interpolating needs the frame after the play
 *     head in hand, so the delay must cover a frame's queuing (its offset
 *     above the minimum) plus the spacing to the next frame that arrives.
 *     It starts at `playoutDelayMs` (100 ms); over the same window it is the
 *     95th percentile of queuing plus the widest spacing between received
 *     frames (so a run of lost frames is bridged), kept within
 *     `[playoutDelayMs, maxPlayoutDelayMs]`.
 *   - The play head advances with local time at 1x and slews toward its
 *     target at most `maxSlew` (10%) faster or slower, so a changing estimate
 *     bends playout speed instead of jumping it. It never runs backwards,
 *     except to resync when the target is more than `resyncMs` away.
 *   - `sample().timeMs` is the local monotonic clock, clamped so it never
 *     decreases. Feed it (as seconds) to `driver.update({ timeSeconds })`;
 *     the sender's clock never reaches the driver.
 *
 * Presence
 *   - Live: the play head lies between two buffered frames at most
 *     `maxInterpolationGapMs` apart. Weights and positions lerp, rotations
 *     slerp on the shorter arc.
 *   - Holding: data ran out. For up to `holdMs` the play head waits at the
 *     newest frame and that pose is held at the presence it had. Data that
 *     returns within the hold plays on from where the play head waited, so
 *     nothing jumps or catches up; the play head then runs up to `maxSlew`
 *     fast until it rejoins its target. A hold that runs out releases the
 *     play head back to its target.
 *   - Lost: after the hold, presence eases to 0 over `fadeMs` while the pose
 *     eases toward rest (neutral face, head facing the call), so a frozen
 *     pose is never shown past the hold window.
 *   - Recovering: live data returned after the hold ran out, or after a
 *     session change. The output blends from what was shown then to the live
 *     pose, and presence from its value then to 1, over `recoverMs`
 *     (200 ms). Coming back from full loss, only presence ramps.
 *   - Buffering: no frame has played since creation or the last session
 *     change; any previous output keeps holding and fading meanwhile.
 *
 * Tracking
 *   - A face channel is tracked only when both neighbours track it; an
 *     untracked channel's weight is 0.
 *   - Head and each hand have their own presence. A part absent from either
 *     neighbour is not live: it keeps its last pose while its weight fades
 *     over `partFadeMs`, then reads as null. Within a present hand, a joint
 *     or wrist rotation absent from either neighbour is null. Part weights
 *     already include the overall presence.
 */

export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];

export interface MotionPoseInput {
  readonly position: ArrayLike<number>;
  readonly rotation: ArrayLike<number>;
}

export interface MotionHandInput {
  /** Positions in XR joint order; null where untracked. */
  readonly joints: ArrayLike<ArrayLike<number> | null>;
  readonly wristRotation: ArrayLike<number> | null;
}

/** The fields of a decoded motion frame (`motionPacket`'s `MotionFrame`) this buffer reads. */
export interface MotionFrameInput {
  readonly session: number | string;
  /** u32; wraps. */
  readonly sequence: number;
  /** u32 milliseconds of the sender's monotonic clock; wraps. */
  readonly senderTimeMs: number;
  readonly face: {
    readonly weights: ArrayLike<number>;
    readonly tracked: ArrayLike<number>;
  };
  readonly head: MotionPoseInput | null;
  readonly left: MotionHandInput | null;
  readonly right: MotionHandInput | null;
}

export interface MotionHeadPose {
  /** Presence of the head, 0..1, overall presence included. */
  weight: number;
  position: Vec3;
  rotation: Quat;
}

export interface MotionHandPose {
  /** Presence of this hand, 0..1, overall presence included. */
  weight: number;
  joints: (Vec3 | null)[];
  wristRotation: Quat | null;
}

export interface MotionPose {
  session: number | string;
  /** The play head on the unwrapped sender timeline, milliseconds. */
  senderTimeMs: number;
  face: { weights: Float32Array; tracked: Uint8Array };
  head: MotionHeadPose | null;
  left: MotionHandPose | null;
  right: MotionHandPose | null;
}

export type MotionState = 'buffering' | 'live' | 'holding' | 'lost' | 'recovering';

export interface MotionSample {
  /** Null until the first frame plays. */
  frame: MotionPose | null;
  /** Presence, 0..1: 1 live, easing to 0 when lost. */
  weight: number;
  state: MotionState;
  /** Local monotonic milliseconds; never decreases. */
  timeMs: number;
}

export interface MotionBufferOptions {
  /** Local monotonic clock, milliseconds. */
  now: () => number;
  /** The initial and smallest playout delay. */
  playoutDelayMs?: number;
  maxPlayoutDelayMs?: number;
  holdMs?: number;
  fadeMs?: number;
  recoverMs?: number;
  /** How long an absent head or hand takes to fade out. */
  partFadeMs?: number;
  maxInterpolationGapMs?: number;
  /** Frames the offset and delay estimates span. */
  offsetWindow?: number;
  /** Largest play-rate correction, as a fraction of 1x. */
  maxSlew?: number;
  resyncMs?: number;
  /** Most frames kept. */
  capacity?: number;
}

export interface MotionBuffer {
  /** False when the frame was a duplicate, already played, or from a retired session. */
  push(frame: MotionFrameInput, receivedAtMs: number): boolean;
  sample(): MotionSample;
  readonly session: number | string | null;
}

export const MOTION_BUFFER_DEFAULTS = {
  playoutDelayMs: 100,
  maxPlayoutDelayMs: 250,
  holdMs: 150,
  fadeMs: 400,
  recoverMs: 200,
  partFadeMs: 250,
  maxInterpolationGapMs: 250,
  offsetWindow: 64,
  maxSlew: 0.1,
  resyncMs: 500,
  capacity: 128,
} as const;

const HALF_RANGE = 0x80000000;
const U32_RANGE = 0x100000000;
const RETIRED_SESSIONS = 8;
const IDENTITY: Quat = [0, 0, 0, 1];

/** Whether u32 `a` comes after `b` (RFC 1982 serial-number arithmetic). */
export function sequenceAfter(a: number, b: number): boolean {
  const d = ((a >>> 0) - (b >>> 0)) >>> 0;
  return d !== 0 && d < HALF_RANGE;
}

const finite = (x: number): number => (Number.isFinite(x) ? x : 0);
const clamp01 = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x);
const smoothstep = (x: number): number => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
const percentile = (xs: number[], q: number): number => {
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
};

const lerpVec3 = (a: Vec3, b: Vec3, u: number): Vec3 => [
  lerp(a[0], b[0], u),
  lerp(a[1], b[1], u),
  lerp(a[2], b[2], u),
];

export function normalizeQuat(q: Quat): Quat {
  const len = Math.hypot(q[0], q[1], q[2], q[3]);
  if (!(len > 1e-12)) return [...IDENTITY];
  return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
}

/** Shortest-arc spherical interpolation of quaternions; the result is unit length. */
export function slerp(a: Quat, b: Quat, u: number): Quat {
  const qa = normalizeQuat(a);
  let qb = normalizeQuat(b);
  let dot = qa[0] * qb[0] + qa[1] * qb[1] + qa[2] * qb[2] + qa[3] * qb[3];
  if (dot < 0) {
    qb = [-qb[0], -qb[1], -qb[2], -qb[3]];
    dot = -dot;
  }
  if (dot > 0.9995) {
    return normalizeQuat([
      lerp(qa[0], qb[0], u),
      lerp(qa[1], qb[1], u),
      lerp(qa[2], qb[2], u),
      lerp(qa[3], qb[3], u),
    ]);
  }
  const theta = Math.acos(dot);
  const s = Math.sin(theta);
  const wa = Math.sin((1 - u) * theta) / s;
  const wb = Math.sin(u * theta) / s;
  return normalizeQuat([
    qa[0] * wa + qb[0] * wb,
    qa[1] * wa + qb[1] * wb,
    qa[2] * wa + qb[2] * wb,
    qa[3] * wa + qb[3] * wb,
  ]);
}

interface Head {
  position: Vec3;
  rotation: Quat;
}

interface Hand {
  joints: (Vec3 | null)[];
  wristRotation: Quat | null;
}

interface PoseCore {
  weights: Float32Array;
  tracked: Uint8Array;
  head: Head | null;
  left: Hand | null;
  right: Hand | null;
}

interface StoredFrame extends PoseCore {
  sequence: number;
  t: number;
}

type Part = 'head' | 'left' | 'right';
const PARTS: readonly Part[] = ['head', 'left', 'right'];

const toVec3 = (v: ArrayLike<number>): Vec3 => [finite(v[0]), finite(v[1]), finite(v[2])];
const toQuat = (v: ArrayLike<number>): Quat =>
  normalizeQuat([finite(v[0]), finite(v[1]), finite(v[2]), finite(v[3])]);

function toHand(hand: MotionHandInput | null): Hand | null {
  if (!hand) return null;
  const joints: (Vec3 | null)[] = new Array(hand.joints.length);
  for (let i = 0; i < hand.joints.length; i++) {
    const j = hand.joints[i];
    joints[i] = j ? toVec3(j) : null;
  }
  return { joints, wristRotation: hand.wristRotation ? toQuat(hand.wristRotation) : null };
}

function store(frame: MotionFrameInput, t: number): StoredFrame {
  const n = frame.face.weights.length;
  const weights = new Float32Array(n);
  const tracked = new Uint8Array(n);
  for (let c = 0; c < n; c++) {
    tracked[c] = frame.face.tracked[c] ? 1 : 0;
    weights[c] = tracked[c] ? clamp01(finite(frame.face.weights[c])) : 0;
  }
  return {
    sequence: frame.sequence >>> 0,
    t,
    weights,
    tracked,
    head: frame.head
      ? { position: toVec3(frame.head.position), rotation: toQuat(frame.head.rotation) }
      : null,
    left: toHand(frame.left),
    right: toHand(frame.right),
  };
}

/**
 * `a` toward `b` by `u`. Strict (between two received frames): a channel,
 * part, joint or wrist rotation missing from either side is missing. Not
 * strict (blending shown output into live): what only `b` has comes from `b`.
 */
function mixPose(a: PoseCore, b: PoseCore, u: number, strict: boolean): PoseCore {
  const n = b.weights.length;
  const weights = new Float32Array(n);
  const tracked = new Uint8Array(n);
  const sameShape = a.weights.length === n;
  for (let c = 0; c < n; c++) {
    if (sameShape ? a.tracked[c] && b.tracked[c] : b.tracked[c] && !strict) {
      tracked[c] = 1;
      weights[c] = sameShape ? lerp(a.weights[c], b.weights[c], u) : b.weights[c];
    }
  }
  const either = <T>(x: T | null, y: T | null, both: (x: T, y: T) => T): T | null =>
    x && y ? both(x, y) : strict ? null : y;
  const hand = (x: Hand, y: Hand): Hand => ({
    joints: y.joints.map((jy, i) => either(x.joints[i] ?? null, jy, (p, q) => lerpVec3(p, q, u))),
    wristRotation: either(x.wristRotation, y.wristRotation, (p, q) => slerp(p, q, u)),
  });
  return {
    weights,
    tracked,
    head: either(a.head, b.head, (x, y) => ({
      position: lerpVec3(x.position, y.position, u),
      rotation: slerp(x.rotation, y.rotation, u),
    })),
    left: either(a.left, b.left, hand),
    right: either(a.right, b.right, hand),
  };
}

/** Where a lost pose settles: neutral face, head facing the call, hands kept. */
function restOf(p: PoseCore): PoseCore {
  return {
    weights: new Float32Array(p.weights.length),
    tracked: p.tracked,
    head: p.head && { position: p.head.position, rotation: [0, 0, 0, 1] },
    left: p.left,
    right: p.right,
  };
}

interface Anchor {
  pose: PoseCore;
  weight: number;
  at: number;
}

export function createMotionBuffer(options: MotionBufferOptions): MotionBuffer {
  const o = { ...MOTION_BUFFER_DEFAULTS, ...options };
  const { now } = options;

  let session: number | string | null = null;
  const retired: (number | string)[] = [];
  let frames: StoredFrame[] = [];
  let offsets: number[] = [];
  let senderTimes: number[] = [];
  let delay: number = o.playoutDelayMs;
  let floorSequence: number | null = null;
  let clockRef: { raw: number; t: number } | null = null;
  let playHead: number | null = null;
  let played = false;

  let lastTimeMs = -Infinity;
  let lastSampleMs: number | null = null;
  let wasLive = false;
  let lastPose: PoseCore | null = null;
  let lastWeight = 0;
  let lost: Anchor | null = null;
  let recovering: Anchor | null = null;
  let stallStart: number | null = null;
  const partProgress: Record<Part, number> = { head: 0, left: 0, right: 0 };
  const lastParts: { head: Head | null; left: Hand | null; right: Hand | null } = {
    head: null,
    left: null,
    right: null,
  };

  const reset = (next: number | string) => {
    if (session !== null) {
      retired.push(session);
      if (retired.length > RETIRED_SESSIONS) retired.shift();
    }
    session = next;
    frames = [];
    offsets = [];
    senderTimes = [];
    delay = o.playoutDelayMs;
    floorSequence = null;
    clockRef = null;
    playHead = null;
    played = false;
    stallStart = null;
  };

  const minOffset = (): number | null => {
    if (offsets.length === 0) return null;
    let m = offsets[0];
    for (let i = 1; i < offsets.length; i++) if (offsets[i] < m) m = offsets[i];
    return m;
  };

  const playoutDelay = (): number => {
    if (offsets.length < 2) return o.playoutDelayMs;
    const floor = minOffset() as number;
    const queuing = offsets.map((x) => x - floor);
    const sorted = [...senderTimes].sort((a, b) => a - b);
    let widest = 0;
    for (let i = 1; i < sorted.length; i++) widest = Math.max(widest, sorted[i] - sorted[i - 1]);
    const wanted = percentile(queuing, 0.95) + widest;
    return Math.max(o.playoutDelayMs, Math.min(o.maxPlayoutDelayMs, wanted));
  };

  /** The frame's sender time on the continuous timeline: the nearest wrap of `raw` to the last. */
  const unwrap = (raw: number): number => {
    if (!clockRef) return raw;
    const d = raw - clockRef.raw;
    return clockRef.t + d - Math.round(d / U32_RANGE) * U32_RANGE;
  };

  const push = (input: MotionFrameInput, receivedAtMs: number): boolean => {
    if (input.session !== session) {
      if (retired.includes(input.session)) return false;
      reset(input.session);
    }
    const sequence = input.sequence >>> 0;
    if (floorSequence !== null && !sequenceAfter(sequence, floorSequence)) return false;
    let at = frames.length;
    while (at > 0 && sequenceAfter(frames[at - 1].sequence, sequence)) at--;
    if (at > 0 && frames[at - 1].sequence === sequence) return false;
    if (at === 0 && frames.length > 0 && playHead !== null && frames[0].t <= playHead) {
      return false;
    }
    const t = unwrap(input.senderTimeMs);
    clockRef = { raw: input.senderTimeMs, t };
    frames.splice(at, 0, store(input, t));
    if (frames.length > o.capacity) {
      floorSequence = frames[0].sequence;
      frames.shift();
    }
    offsets.push(receivedAtMs - t);
    senderTimes.push(t);
    if (offsets.length > o.offsetWindow) {
      offsets.shift();
      senderTimes.shift();
    }
    delay = playoutDelay();
    return true;
  };

  const advance = (timeMs: number, dt: number) => {
    const offset = minOffset();
    if (offset === null) return;
    const target = timeMs - offset - delay;
    if (playHead === null || Math.abs(target - (playHead + dt)) > o.resyncMs) {
      playHead = target;
      return;
    }
    const next = playHead + dt;
    const slew = o.maxSlew * dt;
    playHead = next + Math.max(-slew, Math.min(slew, target - next));
  };

  const prune = () => {
    if (playHead === null) return;
    while (frames.length > 1 && frames[1].t <= playHead) {
      floorSequence = frames[0].sequence;
      frames.shift();
    }
  };

  /** The interpolated pose at the play head, or null when data does not cover it. */
  const livePose = (): PoseCore | null => {
    if (playHead === null || frames.length === 0 || frames[0].t > playHead) return null;
    const a = frames[0];
    if (frames.length === 1) return a.t === playHead ? a : null;
    const b = frames[1];
    const span = b.t - a.t;
    if (span > o.maxInterpolationGapMs) return null;
    return mixPose(a, b, span > 0 ? (playHead - a.t) / span : 1, true);
  };

  /** Moves each part's presence toward whether `pose` has it, over `dt`. */
  const stepParts = (pose: PoseCore, dt: number) => {
    for (const part of PARTS) {
      const rate = pose[part] ? dt / o.recoverMs : -dt / o.partFadeMs;
      partProgress[part] = clamp01(partProgress[part] + rate);
    }
  };

  const sample = (): MotionSample => {
    const timeMs = Math.max(lastTimeMs, now());
    lastTimeMs = timeMs;
    const dt = lastSampleMs === null ? 0 : timeMs - lastSampleMs;
    lastSampleMs = timeMs;
    advance(timeMs, dt);
    prune();

    const live = livePose();
    let pose: PoseCore | null = null;
    let weight = 0;
    let state: MotionState = 'buffering';

    if (live) {
      played = true;
      if (stallStart !== null) {
        // Data resumed where the play head waited, so motion continues unbroken.
        if (recovering) recovering.at += timeMs - stallStart;
        stallStart = null;
      } else if (!wasLive) {
        const from = lastPose ? lastWeight : 0;
        recovering = { pose: from > 0 && lastPose ? lastPose : live, weight: from, at: timeMs };
        if (from === 0) {
          // From nothing, overall presence alone ramps the parts in.
          for (const part of PARTS) partProgress[part] = live[part] ? 1 : 0;
        }
      }
      lost = null;
      stepParts(live, dt);
      if (recovering) {
        const e = smoothstep((timeMs - recovering.at) / o.recoverMs);
        pose = e >= 1 || recovering.weight === 0 ? live : mixPose(recovering.pose, live, e, false);
        weight = lerp(recovering.weight, 1, e);
        state = e >= 1 ? 'live' : 'recovering';
        if (e >= 1) recovering = null;
      } else {
        pose = live;
        weight = 1;
        state = 'live';
      }
      wasLive = true;
    } else {
      if (wasLive && lastPose) {
        // The held pose has been on screen since the previous sample.
        lost = { pose: lastPose, weight: lastWeight, at: timeMs - dt };
      }
      wasLive = false;
      const holding = lost !== null && played && timeMs - lost.at <= o.holdMs;
      if (holding && lost && playHead !== null && frames.length > 0 && frames[0].t <= playHead) {
        // Within the hold the play head waits at the newest playable frame.
        playHead = frames[0].t;
        if (stallStart === null) {
          stallStart = timeMs;
          lost.pose = frames[0];
        }
      } else if (stallStart !== null) {
        // The hold ran out: rejoin the target on the next sample.
        stallStart = null;
        playHead = null;
      }
      if (stallStart === null) recovering = null;
      if (lost) {
        const since = timeMs - lost.at;
        const e = smoothstep((since - o.holdMs) / o.fadeMs);
        pose = e > 0 ? mixPose(lost.pose, restOf(lost.pose), e, false) : lost.pose;
        weight = lost.weight * (1 - e);
        state = played ? (since <= o.holdMs ? 'holding' : 'lost') : 'buffering';
        if (weight <= 0) {
          weight = 0;
          for (const part of PARTS) partProgress[part] = 0;
          pose = { ...pose, tracked: new Uint8Array(pose.tracked.length) };
        }
      }
    }

    const head = pose?.head ?? lastParts.head;
    const left = pose?.left ?? lastParts.left;
    const right = pose?.right ?? lastParts.right;
    lastPose = pose;
    lastWeight = weight;
    lastParts.head = pose ? head : null;
    lastParts.left = pose ? left : null;
    lastParts.right = pose ? right : null;
    if (!pose || session === null) return { frame: null, weight, state, timeMs };

    const presence = (part: Part) => weight * smoothstep(partProgress[part]);
    const shown = (part: Part) => partProgress[part] > 0;
    const frame: MotionPose = {
      session,
      senderTimeMs: playHead ?? lost?.at ?? 0,
      face: { weights: pose.weights, tracked: pose.tracked },
      head: head && shown('head') ? { weight: presence('head'), ...head } : null,
      left: left && shown('left') ? { weight: presence('left'), ...left } : null,
      right: right && shown('right') ? { weight: presence('right'), ...right } : null,
    };
    return { frame, weight, state, timeMs };
  };

  return {
    push,
    sample,
    get session() {
      return session;
    },
  };
}

export interface MotionBuffers {
  /** The peer's buffer, created on first use. */
  get(peerId: string): MotionBuffer;
  has(peerId: string): boolean;
  delete(peerId: string): boolean;
  peers(): string[];
  clear(): void;
}

/** One motion buffer per remote peer, all on the same local clock and options. */
export function createMotionBuffers(options: MotionBufferOptions): MotionBuffers {
  const buffers = new Map<string, MotionBuffer>();
  return {
    get(peerId) {
      let b = buffers.get(peerId);
      if (!b) {
        b = createMotionBuffer(options);
        buffers.set(peerId, b);
      }
      return b;
    },
    has: (peerId) => buffers.has(peerId),
    delete: (peerId) => buffers.delete(peerId),
    peers: () => [...buffers.keys()],
    clear: () => buffers.clear(),
  };
}
