/* eslint-disable no-bitwise -- u32 ids and a seeded generator */
/**
 * End to end through the store: a remote human sends motion over a fixture
 * network with loss, jitter and reordering, and the store plays it out onto
 * the remote persona's GaussianExpo driver.
 */
type UpdateInput = {
  timeSeconds: number;
  face?: { weights: ArrayBuffer; trackedChannels?: ArrayBuffer };
  pose?: { rotations?: ArrayBuffer };
  hands?: unknown;
  conversation?: string;
  lookDirection?: { yawRadians: number; pitchRadians: number };
};

const refuseRewindAndHands = (calls: UpdateInput[]) =>
  jest.fn((input: UpdateInput) => {
    if (input.hands) throw new Error('[E_INVALID_ARGUMENT] hands need handBindings');
    const last = calls[calls.length - 1];
    if (last && input.timeSeconds < last.timeSeconds) throw new Error('[E_TIME_REWOUND]');
    calls.push(input);
  });

const remoteCalls: UpdateInput[] = [];
const selfCalls: UpdateInput[] = [];
const seatCalls: Record<string, UpdateInput[]> = { remote2: [], remote3: [] };
const seatPlaces: Record<string, unknown[]> = { remote2: [], remote3: [] };
const remotePoseHands = jest.fn();
const selfPoseHands = jest.fn();
const handRig: { current: unknown } = { current: null };

jest.mock('../gaussianPersona', () => {
  const actual = jest.requireActual('../gaussianPersona');
  const remote = {
    place: jest.fn(),
    poseHands: (...a: unknown[]) => remotePoseHands(...a),
    get handRig() {
      return handRig.current;
    },
    avatar: { rig: { expressionCount: 68, jointNames: ['neck', 'head', 'left_eye', 'right_eye'] } },
    driver: { update: refuseRewindAndHands(remoteCalls) },
  };
  const self = {
    place: jest.fn(),
    poseHands: (...a: unknown[]) => selfPoseHands(...a),
    get handRig() {
      return handRig.current;
    },
    avatar: { rig: { expressionCount: 68, jointNames: ['neck', 'head', 'left_eye', 'right_eye'] } },
    driver: { update: refuseRewindAndHands(selfCalls) },
  };
  const seat = (id: string) => ({
    place: (p: unknown) => seatPlaces[id].push(p),
    poseHands: jest.fn(),
    handRig: null,
    avatar: self.avatar,
    driver: { update: refuseRewindAndHands(seatCalls[id]) },
  });
  const others: Record<string, unknown> = {
    remote,
    self,
    remote2: seat('remote2'),
    remote3: seat('remote3'),
  };
  return { ...actual, gaussianPersona: (id: string) => others[id] };
});

const faceFeeds: number[] = [];
jest.mock('../a2fFace', () => ({
  ...jest.requireActual('../a2fFace'),
  createA2fTrack: () => ({
    feed: (samples: Float32Array) => faceFeeds.push(samples.length),
    sample: () => null,
    reset: () => {},
  }),
}));
jest.mock('../env', () => {
  const actual = jest.requireActual('../env');
  return { ...actual, PERSONA_ENV: { ...actual.PERSONA_ENV, faceUrl: 'https://face.test' } };
});

import { createFixtureSession, type CallEvents } from '../callTransport';
import { plateStatus } from '../callStatus';
import { parseHandRigJoints } from '../handRig';
import { createAudioTimeline } from '../mediaClock';
import { MOTION_BUFFER_DEFAULTS } from '../motionBuffer';
import {
  createFixtureNetwork,
  createMotionLink,
  type LocalMotion,
  type MotionLink,
} from '../motionChannel';
import {
  FACE_CHANNELS,
  HAND_JOINTS,
  SPEECH_MOUTH_CHANNELS,
  WRIST,
  type MotionFrame,
} from '../motionPacket';
import { usePersonaCall } from '../personaCall.store';
import type { PersonaAudio } from '../personaAudio';
import { handBus, headBus, writeHandFrame, writeHeadPose } from '../tracking';
import { useShowcase } from '../../showcase/showcase.store';

const initial = usePersonaCall.getState();
const state = () => usePersonaCall.getState();
const FRAME_MS = 1000 / 90;
const SEND_MS = 1000 / 30;
/** Each test's clock starts past the last one: the persona drivers never see time run back. */
let epoch = 1_000_000;

/** The remote human's head yaw over time: a natural side-to-side look, radians. */
const yawAt = (ms: number) => 0.4 * Math.sin((2 * Math.PI * 0.5 * ms) / 1000);
const YAW_SPEED = 0.4 * 2 * Math.PI * 0.5; // rad/s peak

/**
 * Consecutive equal values: at the turn of a look the head barely moves and
 * a packet's 0.2 degree rotation quantum repeats for a frame or two.
 */
const MAX_REPEAT = 4;
const longestRepeat = (xs: number[]) => {
  let run = 0;
  let longest = 0;
  xs.forEach((x, i) => {
    run = i > 0 && x === xs[i - 1] ? run + 1 : 0;
    longest = Math.max(longest, run);
  });
  return longest;
};

const headYaw = (input: UpdateInput) =>
  input.pose?.rotations ? new Float32Array(input.pose.rotations)[4] : 0;

function humanMotion(ms: number): LocalMotion {
  const face = { weights: new Float32Array(FACE_CHANNELS), tracked: new Uint8Array(FACE_CHANNELS) };
  face.weights[24] = 0.5 + 0.4 * Math.sin(ms / 90);
  face.tracked[24] = 1;
  const y = yawAt(ms);
  return {
    face,
    head: { position: [0, 0, 0], rotation: [0, Math.sin(y / 2), 0, Math.cos(y / 2)] },
    left: null,
    right: null,
  };
}

async function call(
  net: { loss?: number; jitterMs?: number; latencyMs?: number } = {},
  opts: { micLevel?: () => number | null; personaPeerId?: string } = {}
) {
  epoch += 1_000_000;
  let now = epoch;
  let seed = 11;
  const random = () => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return (seed >>> 8) / 0x1000000;
  };
  const network = createFixtureNetwork({ now: () => now, random, latencyMs: 40, ...net });
  const clock = { now: () => now / 1000 };
  const timeline = createAudioTimeline(clock);
  const audio: PersonaAudio = {
    available: true,
    pushPcm: jest.fn(),
    setEmitter: jest.fn(),
    setListener: jest.fn(),
    interrupt: jest.fn(),
    position: () => timeline.position(),
    dispose: jest.fn(),
  };
  const human = createMotionLink({
    publishBytes: network.transportFor('human-1'),
    now: () => now,
    random,
  });
  const session = createFixtureSession({
    network,
    peerId: 'local',
    now: () => now,
    micLevel: opts.micLevel,
  });
  await state().startCall({
    session,
    audio,
    clock,
    timeline,
    sessionUrl: 'https://x',
    fetchTicket: async () => ({
      url: 'wss://fishjam.test',
      peerToken: 't',
      control: null,
      ...(opts.personaPeerId ? { personaPeerId: opts.personaPeerId } : {}),
    }),
    now: () => now,
  });
  let sending = true;
  let nextSend = now;
  const run = (ms: number, each?: (input: UpdateInput | undefined) => void) => {
    const end = now + ms;
    while (now < end) {
      now += FRAME_MS;
      jest.advanceTimersByTime(FRAME_MS);
      if (sending && human.local && now >= nextSend) {
        human.publish(humanMotion(now));
        nextSend += SEND_MS;
      }
      network.pump();
      const before = remoteCalls.length;
      state().driveFrame();
      each?.(remoteCalls.length > before ? remoteCalls[remoteCalls.length - 1] : undefined);
    }
  };
  return {
    network,
    audio,
    human,
    session,
    run,
    joinHuman: () => {
      network.join('human-1', human);
      human.send({ type: 'join' });
    },
    setSending: (on: boolean) => {
      sending = on;
      if (on) nextSend = now;
    },
    now: () => now,
  };
}

beforeEach(async () => {
  jest.useFakeTimers();
  await usePersonaCall.getState().endCall();
  usePersonaCall.setState(initial, true);
  remoteCalls.length = 0;
  selfCalls.length = 0;
  for (const id of ['remote2', 'remote3']) seatCalls[id].length = seatPlaces[id].length = 0;
  remotePoseHands.mockClear();
  selfPoseHands.mockClear();
  handRig.current = null;
  headBus.pose = null;
  handBus.left = null;
  handBus.right = null;
});

afterEach(async () => {
  await usePersonaCall.getState().endCall();
  jest.useRealTimers();
});

it('keeps the AI persona exactly as before when no human peer is in the call', async () => {
  const c = await call();
  c.run(1000);
  expect(state().humanPeer).toBeNull();
  expect(state().callStatus).toBe('live');
  expect(remoteCalls.length).toBeGreaterThan(80);
  for (const input of remoteCalls) {
    expect(Object.keys(input).sort()).toEqual([
      'conversation',
      'face',
      'lookDirection',
      'timeSeconds',
    ]);
    expect(input.pose).toBeUndefined();
    expect(input.conversation).toBe('listening');
    expect(input.lookDirection!.yawRadians).not.toBe(0);
    const tracked = new Uint8Array(input.face!.trackedChannels!);
    expect(tracked.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  }
});

it('drives the remote persona from a human peer through 10% loss, 80 ms jitter and reordering without jumps', async () => {
  const c = await call({ loss: 0.1, jitterMs: 80 });
  c.joinHuman();
  c.run(2000);
  expect(state().humanPeer).toBe('human-1');

  const yaws: number[] = [];
  const states = new Set<string>();
  c.run(8000, (input) => {
    yaws.push(headYaw(input!));
    states.add(state().motionState!);
  });
  expect(longestRepeat(yaws)).toBeLessThan(MAX_REPEAT);
  const range = Math.max(...yaws) - Math.min(...yaws);
  expect(range).toBeGreaterThan(0.7);
  // Playout runs at most maxSlew faster than real time, plus quantization.
  const limit = YAW_SPEED * (FRAME_MS / 1000) * (1 + MOTION_BUFFER_DEFAULTS.maxSlew) + 0.004;
  const steps = yaws.slice(1).map((y, i) => Math.abs(y - yaws[i]));
  expect(Math.max(...steps)).toBeLessThan(limit);
  expect(states).toEqual(new Set(['live']));
  expect(state().callStatus).toBe('live');
  const face = new Float32Array(remoteCalls[remoteCalls.length - 1].face!.weights);
  expect(face[24]).toBeGreaterThan(0.05);
});

it('eases to idle through a 2 s outage and recovers with no frozen frame', async () => {
  const c = await call({ jitterMs: 20 });
  c.joinHuman();
  c.run(1500);
  c.setSending(false);
  const outage: { yaw: number; state: string; status: string | null; face: boolean }[] = [];
  c.run(2000, (input) =>
    outage.push({
      yaw: headYaw(input!),
      state: state().motionState!,
      status: state().callStatus,
      face: input!.face !== undefined,
    })
  );
  const { holdMs, fadeMs } = MOTION_BUFFER_DEFAULTS;
  const fadeFrames = Math.ceil((holdMs + fadeMs) / FRAME_MS) + 12;
  expect(outage.map((o) => o.state)).toContain('holding');
  expect(outage.map((o) => o.state)).toContain('lost');
  expect(outage.map((o) => o.status)).toContain('lost');
  // Past the hold the pose eases: no run of identical non-rest frames beyond the hold.
  const holdFrames = Math.ceil(holdMs / FRAME_MS) + 2;
  expect(longestRepeat(outage.map((o) => o.yaw).filter((y) => y !== 0))).toBeLessThan(holdFrames);
  for (const o of outage.slice(fadeFrames)) {
    expect(o.yaw).toBe(0);
    expect(o.face).toBe(false);
  }
  const outSteps = outage.slice(1).map((o, i) => Math.abs(o.yaw - outage[i].yaw));
  expect(Math.max(...outSteps)).toBeLessThan(0.05);

  c.setSending(true);
  const back: { yaw: number; state: string }[] = [];
  c.run(3000, (input) => back.push({ yaw: headYaw(input!), state: state().motionState! }));
  expect(back.map((b) => b.state)).toContain('recovering');
  expect(back[back.length - 1].state).toBe('live');
  const live = back.slice(-90);
  expect(longestRepeat(live.map((b) => b.yaw))).toBeLessThan(MAX_REPEAT);
  const backSteps = back.slice(1).map((b, i) => Math.abs(b.yaw - back[i].yaw));
  expect(Math.max(...backSteps)).toBeLessThan(0.05);
  expect(['reconnected', 'live']).toContain(state().callStatus);
});

it('hands the remote persona back to the AI when the human leaves', async () => {
  const c = await call();
  c.joinHuman();
  c.run(500);
  expect(state().humanPeer).toBe('human-1');
  c.network.leave('human-1');
  c.run(200);
  expect(state().humanPeer).toBeNull();
  expect(remoteCalls[remoteCalls.length - 1].conversation).toBe('listening');
  expect(remoteCalls[remoteCalls.length - 1].pose).toBeUndefined();
});

it('sends the local user’s real tracking at 30 Hz with no face tracking claimed', async () => {
  const c = await call();
  const got: MotionFrame[] = [];
  const observer = createMotionLink({ publishBytes: () => {}, now: () => c.now() });
  c.network.join('observer', observer);
  observer.onFrame((peer, frame) => {
    if (peer === 'local') got.push(frame);
  });
  writeHeadPose([0, 1.6, 0], [0, 0, -1], [0, 1, 0]);
  c.run(1000);
  expect(got.length).toBeGreaterThanOrEqual(29);
  expect(got.length).toBeLessThanOrEqual(31);
  expect(got.every((f) => f.head !== null && f.left === null && f.right === null)).toBe(true);
  expect(got.every((f) => f.face.tracked.every((t) => t === 0))).toBe(true);
  const lossy = c.network.sent.filter((p) => p.channel === 'lossy');
  expect(lossy.every((p) => p.bytes === 319)).toBe(true);
});

it('keeps the frame loop alive with a raised hand on both sides', async () => {
  useShowcase.getState().setReady();
  handRig.current = parseHandRigJoints({
    joints: Array.from({ length: 22 }, (_, i) => [i * 3, i * 8 - 40, i]),
  });
  const c = await call({ loss: 0.1, jitterMs: 80 });
  const frames: MotionFrame[] = [];
  const observer = createMotionLink({ publishBytes: () => {}, now: () => c.now() });
  c.network.join('observer', observer);
  observer.onFrame((peer, frame) => {
    if (peer === 'local') frames.push(frame);
  });
  c.joinHuman();
  writeHeadPose([0, 1.6, 0], [0, 0, -1], [0, 1, 0]);
  const joint = (p: [number, number, number]) => ({
    position: p,
    orientation: [0, 0, 0, 1],
    radius: 0.01,
  });
  writeHandFrame(
    'right',
    {
      wrist: joint([0.2, 1.5, -0.35]),
      middleProximal: joint([0.2, 1.59, -0.37]),
      indexProximal: joint([0.18, 1.585, -0.37]),
      littleProximal: joint([0.23, 1.58, -0.36]),
      indexTip: joint([0.17, 1.67, -0.38]),
    },
    1
  );
  const humanHand = (ms: number): LocalMotion => ({
    ...humanMotion(ms),
    right: {
      joints: Array.from({ length: HAND_JOINTS }, (_, j) =>
        j === WRIST ? ([0.15, -0.1, 0.35] as [number, number, number]) : null
      ),
      wristRotation: null,
    },
  });
  const publish = c.human.publish.bind(c.human);
  c.human.publish = () => publish(humanHand(c.now()));
  expect(() => c.run(3000)).not.toThrow();
  expect(remoteCalls.length).toBeGreaterThan(250);
  expect(selfCalls.length).toBeGreaterThan(250);
  expect([...remoteCalls, ...selfCalls].every((i) => i.hands === undefined)).toBe(true);
  expect(remotePoseHands.mock.calls.length).toBeGreaterThan(250);
  expect(selfPoseHands.mock.calls.length).toBeGreaterThan(250);
  expect(frames.length).toBeGreaterThan(70);
  expect(frames.every((f) => f.right !== null && f.head !== null)).toBe(true);
});

it('announces the new session after a reconnect so motion keeps flowing', async () => {
  const c = await call();
  c.joinHuman();
  let fromLocal = 0;
  c.human.onFrame((peer) => {
    if (peer === 'local') fromLocal += 1;
  });
  c.run(1000);
  expect(fromLocal).toBeGreaterThanOrEqual(28);
  const local = c.session.motion as MotionLink;
  const oldSession = local.local!.session;
  c.network.join('local', local);
  expect(local.local!.session).not.toBe(oldSession);
  fromLocal = 0;
  const rejectedBefore = c.human.rejected;
  c.run(1000);
  expect(fromLocal).toBeGreaterThanOrEqual(28);
  expect(c.human.rejected - rejectedBefore).toBeLessThanOrEqual(2);
});

it('keeps the AI-only plate on the phase copy and the error when the transport drops', async () => {
  epoch += 1_000_000;
  const session = createFixtureSession();
  await state().startCall({
    session,
    sessionUrl: 'https://x',
    fetchTicket: async () => ({ url: 'wss://fishjam.test', peerToken: 't', control: null }),
    now: () => epoch,
  });
  expect(state().callStatus).toBeNull();
  session.emit((ev) => ev.dropped('gemini socket closed 1006'));
  expect(state().phase).toBe('reconnecting');
  expect(state().callStatus).toBeNull();
  expect(state().error).toBe('Connection dropped: gemini socket closed 1006');
  expect(plateStatus(state().phase, state().error, state().callStatus ?? undefined)).toBeNull();
});

it('leaves no status timer behind when the join fails', async () => {
  const c = createFixtureNetwork({ now: () => epoch });
  const base = createFixtureSession({ network: c, peerId: 'local', now: () => epoch });
  const session = {
    ...base,
    join: async (_t: unknown, ev: CallEvents) => {
      ev.peerJoined('persona');
      ev.dropped('ice failed');
      return false;
    },
  };
  await state().startCall({
    session,
    sessionUrl: 'https://x',
    fetchTicket: async () => ({ url: 'wss://fishjam.test', peerToken: 't', control: null }),
    now: () => epoch,
  });
  expect(state().phase).toBe('failed');
  expect(jest.getTimerCount()).toBe(0);
});

it('moves the AI presence only for the AI participant', async () => {
  const c = await call();
  expect(state().ai).toBe('listening');
  c.joinHuman();
  c.run(300);
  usePersonaCall.setState({ ai: 'speaking' });
  c.session.emit((ev) => ev.peerJoined('human-1'));
  expect(state().ai).toBe('speaking');
  c.session.emit((ev) => ev.peerLeft('human-1'));
  expect(state().ai).toBe('speaking');
  c.session.emit((ev) => ev.peerLeft('persona'));
  expect(state().ai).toBe('offline');
});

it('moves the sent mouth from the transport mic level when there is no mic PCM', async () => {
  const c = await call({}, { micLevel: () => 0.06 });
  const got: MotionFrame[] = [];
  const observer = createMotionLink({ publishBytes: () => {}, now: () => c.now() });
  c.network.join('observer', observer);
  observer.onFrame((peer, frame) => {
    if (peer === 'local') got.push(frame);
  });
  for (let i = 0; i < 30; i += 1) {
    c.run(SEND_MS);
    for (let k = 0; k < 5; k += 1) await Promise.resolve();
  }
  const last = got[got.length - 1];
  const tracked = [...last.face.tracked.keys()].filter((i) => last.face.tracked[i]);
  expect(tracked).toEqual(expect.arrayContaining([...SPEECH_MOUTH_CHANNELS]));
  // A smile reaches the cheeks; the eyes stay with the receiver's idle motion.
  expect(tracked).toEqual(expect.arrayContaining([4, 5]));
  for (const eye of [12, 13, 14, 21]) expect(tracked).not.toContain(eye);
  expect(last.face.weights[SPEECH_MOUTH_CHANNELS[0]]).toBeGreaterThan(0.3);
});

describe('four people', () => {
  const speechPcm = (level: number, ms: number) =>
    Int16Array.from({ length: 24 * ms }, (_, i) => level * 32767 * Math.sin(i / 8)).buffer;

  it('seats three others, plays each voice from its own seat and turns to who talks', async () => {
    const c = await call();
    const added: { pushed: number; at: number[]; disposed: boolean }[] = [];
    const audio = c.audio as { addVoice?: unknown };
    audio.addVoice = () => {
      const v = { pushed: 0, at: [] as number[], disposed: false };
      added.push(v);
      return {
        pushPcm: (b: ArrayBuffer) => (v.pushed += b.byteLength),
        setEmitter: (p: number[]) => (v.at = [...p]),
        dispose: () => (v.disposed = true),
      };
    };
    useShowcase.setState({ ready: true });
    c.joinHuman();
    const more = ['human-2', 'human-3'].map((id) => {
      const link = createMotionLink({
        publishBytes: c.network.transportFor(id),
        now: c.now,
        random: () => 0.5,
      });
      c.network.join(id, link);
      link.send({ type: 'join' });
      return link;
    });
    c.run(600);
    expect(state().seated.map((s) => [s.id, s.peerId])).toEqual([
      ['remote', 'human-1'],
      ['remote2', 'human-2'],
      ['remote3', 'human-3'],
    ]);
    for (let i = 0; i < 60; i += 1) {
      more.forEach((link) => link.publish(humanMotion(c.now())));
      c.session.emit((ev) => {
        ev.peerVoice?.('human-1', speechPcm(0.001, 33), 24000);
        ev.peerVoice?.('human-2', speechPcm(0.001, 33), 24000);
        ev.peerVoice?.('human-3', speechPcm(0.3, 33), 24000);
      });
      c.run(33);
    }
    expect(added).toHaveLength(3);
    for (const v of added) expect(v.pushed).toBeGreaterThan(80000);
    // Three different places, left to right.
    expect(added[0].at[0]).toBeLessThan(added[1].at[0] - 0.4);
    expect(added[1].at[0]).toBeLessThan(added[2].at[0] - 0.4);
    // The two silent ones look right, at whoever is talking.
    for (const id of ['remote2', 'remote3']) expect(seatCalls[id].length).toBeGreaterThan(50);
    const face = new Float32Array(seatCalls.remote3.at(-1)!.face!.weights);
    expect(face[24]).toBeGreaterThan(0.02);

    c.session.emit((ev) => ev.peerVoiceEnded?.('human-3'));
    expect(added[2].disposed).toBe(true);
    c.network.leave('human-3');
    c.run(600);
    expect(state().seated.map((s) => s.peerId)).toEqual(['human-1', 'human-2']);
  });

  it('sends a voice to the face host only when the session names it the AI', async () => {
    faceFeeds.length = 0;
    const unnamed = await call();
    // Not yet known to be a person, so it plays from the AI seat, but the
    // face host never hears it on that guess.
    unnamed.session.emit((ev) => ev.peerVoice?.('stranger', speechPcm(0.3, 200), 24000));
    unnamed.run(100);
    expect(faceFeeds).toEqual([]);
    await state().endCall();

    const named = await call({}, { personaPeerId: 'ai' });
    named.session.emit((ev) => ev.peerVoice?.('ai', speechPcm(0.3, 200), 24000));
    named.run(100);
    expect(faceFeeds.length).toBeGreaterThan(0);
    const before = faceFeeds.length;
    named.session.emit((ev) => ev.peerVoice?.('stranger', speechPcm(0.3, 200), 24000));
    named.run(100);
    expect(faceFeeds).toHaveLength(before);
  });

  it('reads the full mic for the sent mouth, and nothing while muted', async () => {
    const got: MotionFrame[] = [];
    const c = await call({}, { micLevel: () => 0.2 });
    c.human.onFrame((_, frame) => got.push(frame));
    c.joinHuman();
    const talk = (ms: number) => {
      for (let t = 0; t < ms; t += 33) {
        c.session.emit((ev) => ev.micVoice?.(speechPcm(0.2, 33), 24000));
        c.run(33);
      }
    };
    talk(1000);
    const open = Math.max(...got.slice(-15).map((f) => f.face.weights[24]));
    expect(open).toBeGreaterThan(0.03);
    await state().toggleMute();
    talk(1500);
    expect(Math.max(...got.slice(-5).map((f) => f.face.weights[24]))).toBeLessThan(0.02);
  });
});
