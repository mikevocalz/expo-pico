/* eslint-disable no-bitwise -- u32 ids and a seeded generator */
/**
 * The persona-motion channel of a call: 30 Hz motion packets on the lossy
 * data channel, join / leave / avatar-manifest messages on the reliable one.
 * Splats never travel here; each side loads the other's avatar from its
 * manifest URL.
 *
 * Fishjam data-channel payloads carry no sender, so identity comes from the
 * packet. A motion packet's sender id, or a control message's `sender`, is
 * accepted only when it is `peerHash` of a peer in the room right now (from
 * joined / peerJoined / peerLeft), is not our own, and does not collide with
 * another room peer's hash. A peer's packets must also carry the session it
 * announced in its reliable `join`, or before any announcement the first
 * session accepted from it. A session that sent `leave` stays refused
 * until the peer leaves the room or announces a new one, so its last
 * in-flight packets cannot bring it back. Anything else is dropped and counted.
 *
 * Sender ids and sessions are not authenticated: any member of the room can
 * forge another member's packets. That is acceptable for a two-person call
 * on a room the session server controls, not for open rooms.
 *
 * `createMotionLink` is the transport-independent core; the Fishjam session
 * and the fixture room only move bytes into and out of it.
 */

import {
  FACE_CHANNELS,
  HAND_JOINTS,
  MOTION_PACKET_BYTES,
  WRIST,
  decode,
  encode,
  peerHash,
  type FaceMotion,
  type HandMotion,
  type MotionFrame,
  type Pose,
} from './motionPacket';

/** What a client sends each tick; the channel stamps sender, session, sequence and time. */
export interface LocalMotion {
  face: FaceMotion;
  head: Pose | null;
  left: HandMotion | null;
  right: HandMotion | null;
}

/** Reliable messages a client sends. */
export type MotionControl =
  { type: 'join' } | { type: 'leave' } | { type: 'manifest'; url: string };

/** Reliable messages as received, with the sender's session on join and leave. */
export type MotionControlMessage =
  | { type: 'join'; session: number }
  | { type: 'leave'; session: number }
  | { type: 'manifest'; url: string };

export type MotionFrameListener = (
  peerId: string,
  frame: MotionFrame,
  receivedAtMs: number
) => void;
export type MotionControlListener = (peerId: string, message: MotionControlMessage) => void;
export type MotionPeersListener = (peerIds: readonly string[]) => void;

export interface MotionChannel {
  /** Both data channels are open. */
  readonly ready: boolean;
  /** Our sender id and this join's session; null before joining. */
  readonly local: { readonly sender: number; readonly session: number } | null;
  /** Sends one motion packet on the lossy channel. False when not ready or the send failed; never throws. */
  publish(motion: LocalMotion): boolean;
  /** Sends on the reliable channel, queued until ready. False when not joined or the queue is full. */
  send(control: MotionControl): boolean;
  /** Each returns its unsubscribe. */
  onFrame(listener: MotionFrameListener): () => void;
  onControl(listener: MotionControlListener): () => void;
  /** The other peers in the room, on every change. */
  onPeers(listener: MotionPeersListener): () => void;
  /** Packets and messages dropped by decoding or the sender check, since joining. */
  readonly rejected: number;
  /**
   * Values `publish` could not send, since joining: a non-finite face weight
   * goes untracked, and a non-finite or out-of-range joint, wrist rotation,
   * hand or head goes absent. The rest of the packet is still sent.
   */
  readonly repaired: number;
}

export type DataChannelKind = 'reliable' | 'lossy';

/** The side of the link a transport drives. */
export interface MotionLink extends MotionChannel {
  joined(localPeerId: string, peerIds: readonly string[]): void;
  peerJoined(peerId: string): void;
  peerLeft(peerId: string): void;
  setReady(ready: boolean): void;
  receive(data: Uint8Array, channel: DataChannelKind): void;
  /** Forgets the room and identity; listeners stay. */
  reset(): void;
}

export interface MotionLinkOptions {
  /** Sends bytes on a data channel; may throw. */
  publishBytes(data: Uint8Array, channel: DataChannelKind): void;
  /** Monotonic milliseconds: packet send times and receive stamps. */
  now(): number;
  /** Uniform [0, 1); draws the session id. */
  random?: () => number;
}

const CONTROL_VERSION = 1;
const CONTROL_QUEUE = 16;
const MAX_CONTROL_BYTES = 4096;

/** JSON with every non-ASCII character escaped, so one byte per character on the wire. */
function asciiJson(value: unknown): Uint8Array {
  const text = JSON.stringify(value).replace(
    /[\u0080-\uffff]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`
  );
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i);
  return out;
}

function parseAsciiJson(bytes: Uint8Array): unknown {
  if (bytes.length > MAX_CONTROL_BYTES) return undefined;
  let text = '';
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] >= 0x80) return undefined;
    text += String.fromCharCode(bytes[i]);
  }
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

const isU32 = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 0xffffffff;

function readControl(raw: unknown): { sender: number; message: MotionControlMessage } | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const m = raw as Record<string, unknown>;
  if (m.v !== CONTROL_VERSION || !isU32(m.sender)) return null;
  if ((m.type === 'join' || m.type === 'leave') && isU32(m.session)) {
    return { sender: m.sender, message: { type: m.type, session: m.session } };
  }
  if (m.type === 'manifest' && typeof m.url === 'string' && m.url.startsWith('https://')) {
    return { sender: m.sender, message: { type: 'manifest', url: m.url } };
  }
  return null;
}

/** The packet's position limit, metres from the seat. */
const POSITION_LIMIT = 32.767;

const finiteAll = (xs: ArrayLike<number>): boolean => {
  for (let i = 0; i < xs.length; i += 1) if (!Number.isFinite(xs[i])) return false;
  return true;
};
const inRange = (p: ArrayLike<number>): boolean =>
  finiteAll(p) &&
  Math.abs(p[0]) <= POSITION_LIMIT &&
  Math.abs(p[1]) <= POSITION_LIMIT &&
  Math.abs(p[2]) <= POSITION_LIMIT;
const unitable = (q: ArrayLike<number>): boolean =>
  finiteAll(q) && Math.hypot(q[0], q[1], q[2], q[3]) > 1e-6;

/**
 * `motion` with every value `encode` would refuse taken out, and how many
 * were. Untracked face weights are zeroed, as the packet requires.
 */
export function sanitizeMotion(motion: LocalMotion): { motion: LocalMotion; repaired: number } {
  let repaired = 0;
  const weights = new Float32Array(FACE_CHANNELS);
  const tracked = new Uint8Array(FACE_CHANNELS);
  const face = motion.face;
  if (face.weights.length !== FACE_CHANNELS || face.tracked.length !== FACE_CHANNELS) repaired += 1;
  else {
    for (let c = 0; c < FACE_CHANNELS; c += 1) {
      if (!face.tracked[c]) continue;
      if (Number.isFinite(face.weights[c])) {
        weights[c] = face.weights[c];
        tracked[c] = 1;
      } else repaired += 1;
    }
  }
  let head = motion.head;
  if (head && !(inRange(head.position) && unitable(head.rotation))) {
    head = null;
    repaired += 1;
  }
  const hand = (h: HandMotion | null): HandMotion | null => {
    if (!h) return null;
    const wrist = h.joints[WRIST];
    if (h.joints.length !== HAND_JOINTS || !wrist || !inRange(wrist)) {
      repaired += 1;
      return null;
    }
    const joints = h.joints.map((p) => {
      if (!p || finiteAll(p)) return p;
      repaired += 1;
      return null;
    });
    let wristRotation = h.wristRotation;
    if (wristRotation && !unitable(wristRotation)) {
      wristRotation = null;
      repaired += 1;
    }
    return { joints, wristRotation };
  };
  return {
    motion: {
      face: { weights, tracked },
      head,
      left: hand(motion.left),
      right: hand(motion.right),
    },
    repaired,
  };
}

export function createMotionLink(options: MotionLinkOptions): MotionLink {
  const random = options.random ?? Math.random;
  const frameListeners = new Set<MotionFrameListener>();
  const controlListeners = new Set<MotionControlListener>();
  const peerListeners = new Set<MotionPeersListener>();

  let local: { sender: number; session: number } | null = null;
  let ready = false;
  let sequence = 0;
  let rejected = 0;
  let repaired = 0;
  const peers = new Set<string>();
  /** peerHash → peer id; null when two room peers share the hash. */
  let byHash = new Map<number, string | null>();
  const sessions = new Map<string, number>();
  /** The session each peer last left with; refused until it leaves the room or joins anew. */
  const leftSessions = new Map<string, number>();
  const queue: Uint8Array[] = [];

  const rebuild = () => {
    byHash = new Map();
    for (const id of peers) {
      const h = peerHash(id);
      byHash.set(h, byHash.has(h) ? null : id);
    }
  };
  const announce = () => {
    const list = [...peers];
    peerListeners.forEach((l) => l(list));
  };
  const senderPeer = (sender: number): string | null => {
    if (!local || sender === local.sender) return null;
    return byHash.get(sender) ?? null;
  };
  const sendNow = (bytes: Uint8Array): boolean => {
    try {
      options.publishBytes(bytes, 'reliable');
      return true;
    } catch {
      return false;
    }
  };
  const flush = () => {
    while (ready && queue.length > 0) {
      if (!sendNow(queue[0])) return;
      queue.shift();
    }
  };

  const receiveFrame = (data: Uint8Array, receivedAtMs: number) => {
    const frame = decode(data);
    const peer = frame ? senderPeer(frame.sender) : null;
    if (!frame || !peer) {
      rejected += 1;
      return;
    }
    if (leftSessions.get(peer) === frame.session) {
      rejected += 1;
      return;
    }
    const session = sessions.get(peer);
    if (session === undefined) sessions.set(peer, frame.session);
    else if (session !== frame.session) {
      rejected += 1;
      return;
    }
    frameListeners.forEach((l) => l(peer, frame, receivedAtMs));
  };

  const receiveControl = (data: Uint8Array) => {
    const control = readControl(parseAsciiJson(data));
    const peer = control ? senderPeer(control.sender) : null;
    if (!control || !peer) {
      rejected += 1;
      return;
    }
    const { message } = control;
    if (message.type === 'join') {
      sessions.set(peer, message.session);
      leftSessions.delete(peer);
    }
    if (message.type === 'leave') {
      if (sessions.get(peer) !== message.session) {
        rejected += 1;
        return;
      }
      sessions.delete(peer);
      leftSessions.set(peer, message.session);
    }
    controlListeners.forEach((l) => l(peer, message));
  };

  return {
    get ready() {
      return ready;
    },
    get local() {
      return local;
    },
    get rejected() {
      return rejected;
    },
    get repaired() {
      return repaired;
    },
    publish(input) {
      if (!ready || !local) return false;
      try {
        const clean = sanitizeMotion(input);
        repaired += clean.repaired;
        const bytes = encode({
          ...clean.motion,
          sender: local.sender,
          session: local.session,
          sequence,
          senderTimeMs: options.now() % 0x100000000,
        });
        sequence = (sequence + 1) >>> 0;
        options.publishBytes(bytes, 'lossy');
        return true;
      } catch {
        return false;
      }
    },
    send(control) {
      if (!local) return false;
      const bytes = asciiJson({
        v: CONTROL_VERSION,
        sender: local.sender,
        ...(control.type === 'manifest'
          ? { type: 'manifest', url: control.url }
          : { type: control.type, session: local.session }),
      });
      if (ready && queue.length === 0 && sendNow(bytes)) return true;
      if (queue.length >= CONTROL_QUEUE) return false;
      queue.push(bytes);
      flush();
      return true;
    },
    onFrame(listener) {
      frameListeners.add(listener);
      return () => frameListeners.delete(listener);
    },
    onControl(listener) {
      controlListeners.add(listener);
      return () => controlListeners.delete(listener);
    },
    onPeers(listener) {
      peerListeners.add(listener);
      return () => peerListeners.delete(listener);
    },
    joined(localPeerId, peerIds) {
      local = {
        sender: peerHash(localPeerId),
        session: Math.floor(random() * 0x100000000) >>> 0,
      };
      sequence = 0;
      rejected = 0;
      repaired = 0;
      queue.length = 0;
      sessions.clear();
      leftSessions.clear();
      peers.clear();
      for (const id of peerIds) if (id && id !== localPeerId) peers.add(id);
      rebuild();
      announce();
    },
    peerJoined(peerId) {
      if (!peerId || peers.has(peerId) || peerHash(peerId) === local?.sender) return;
      peers.add(peerId);
      rebuild();
      announce();
    },
    peerLeft(peerId) {
      if (!peers.delete(peerId)) return;
      sessions.delete(peerId);
      leftSessions.delete(peerId);
      rebuild();
      announce();
    },
    setReady(next) {
      ready = next;
      flush();
    },
    receive(data, channel) {
      if (!local) return;
      if (channel === 'lossy') {
        if (data.length !== MOTION_PACKET_BYTES) {
          rejected += 1;
          return;
        }
        receiveFrame(data, options.now());
      } else {
        receiveControl(data);
      }
    },
    reset() {
      local = null;
      ready = false;
      queue.length = 0;
      sessions.clear();
      leftSessions.clear();
      const had = peers.size > 0;
      peers.clear();
      rebuild();
      if (had) announce();
    },
  };
}

// ───────── fixture network ─────────

export interface FixtureNetworkOptions {
  /** Monotonic milliseconds shared by every member. */
  now: () => number;
  /** Fraction of lossy packets dropped, 0..1. Reliable messages are never dropped. */
  loss?: number;
  /** Base one-way delay, ms. */
  latencyMs?: number;
  /** Extra uniform random delay, 0..jitterMs, per lossy packet; reorders packets. */
  jitterMs?: number;
  /** Uniform [0, 1). */
  random?: () => number;
}

export interface FixtureMember {
  readonly peerId: string;
  readonly link: MotionLink;
}

export interface FixtureNetwork {
  /** Adds a member; everyone already in the room sees it join. */
  join(peerId: string, link: MotionLink): void;
  leave(peerId: string): void;
  /** Delivers every packet due by `now()`, in arrival order. */
  pump(): void;
  /** Packets and their framing as sent, for measuring. */
  readonly sent: { bytes: number; channel: DataChannelKind }[];
  set(options: Partial<Omit<FixtureNetworkOptions, 'now'>>): void;
  /** The `publishBytes` member `peerId` hands its link. */
  transportFor(peerId: string): MotionLinkOptions['publishBytes'];
}

/**
 * An in-memory room for tests: members' links are wired as Fishjam would
 * wire them, with lossy packets dropped, delayed and reordered on demand.
 * Reliable messages arrive in order after the base latency.
 */
export function createFixtureNetwork(options: FixtureNetworkOptions): FixtureNetwork {
  const o = { loss: 0, latencyMs: 0, jitterMs: 0, random: Math.random, ...options };
  const members = new Map<string, MotionLink>();
  const sent: { bytes: number; channel: DataChannelKind }[] = [];
  let inFlight: {
    at: number;
    order: number;
    to: string;
    data: Uint8Array;
    channel: DataChannelKind;
  }[] = [];
  let order = 0;
  let lastReliableAt = -Infinity;

  const transmit = (from: string, data: Uint8Array, channel: DataChannelKind) => {
    sent.push({ bytes: data.length, channel });
    for (const to of members.keys()) {
      if (to === from) continue;
      let at = o.now() + o.latencyMs;
      if (channel === 'lossy') {
        if (o.random() < o.loss) continue;
        at += o.random() * o.jitterMs;
      } else {
        at = Math.max(at, lastReliableAt);
        lastReliableAt = at;
      }
      inFlight.push({ at, order: order++, to, data: data.slice(), channel });
    }
  };

  return {
    sent,
    join(peerId, link) {
      members.set(peerId, link);
      const others = [...members.keys()].filter((id) => id !== peerId);
      link.joined(peerId, others);
      for (const id of others) members.get(id)?.peerJoined(peerId);
      link.setReady(true);
    },
    leave(peerId) {
      members.get(peerId)?.reset();
      members.delete(peerId);
      for (const l of members.values()) l.peerLeft(peerId);
    },
    pump() {
      const now = o.now();
      const due = inFlight
        .filter((p) => p.at <= now)
        .sort((a, b) => a.at - b.at || a.order - b.order);
      inFlight = inFlight.filter((p) => p.at > now);
      for (const p of due) members.get(p.to)?.receive(p.data, p.channel);
    },
    set(next) {
      Object.assign(o, next);
    },
    transportFor: (peerId) => (data, channel) => transmit(peerId, data, channel),
  };
}
