/**
 * Call transport for Spatial Persona Calling. Follows the Evolve Wellness
 * Fishjam pattern: a server owns the management token, creates the room
 * and both peers, and hands the app only `{url, peerToken}`; credentials
 * never live in the app. The AI participant reaches the client two ways —
 * its media track arrives over Fishjam like any remote peer, and its
 * decoded PCM plus call-control messages arrive over `control`, a narrow
 * WebSocket the session endpoint returns. Keeping persona PCM off the
 * default remote track is what lets audio be spatialized instead of
 * played flat through the OS.
 *
 * Drivers are loaded lazily like `picoRtc.ts`, so a build without the
 * Fishjam packages still compiles and reports `available: false`.
 */

import {
  createMotionLink,
  type FixtureNetwork,
  type MotionChannel,
  type MotionLink,
} from './motionChannel';

export interface SessionTicket {
  /** Fishjam connect URL, `wss://…`. */
  url: string;
  /** Short-lived peer token minted server-side. */
  peerToken: string;
  /** Control-channel WebSocket for AI PCM + call control, if the server offers one. */
  control: string | null;
  /** The peer the server binds the persona to, when it says so. */
  personaPeerId?: string;
}

type FetchLike = (
  url: string,
  init: RequestInit
) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/**
 * POSTs `{name}` to the session endpoint and validates the ticket shape —
 * the same fields Evolve's relay returns (`fishjamId` folded into `url`,
 * `peerToken`, optional control socket). Anything else is rejected.
 */
export async function requestSessionTicket(
  endpoint: string,
  name: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike
): Promise<SessionTicket> {
  const res = await fetchImpl(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error(`session endpoint answered ${res.status}`);
  const body: unknown = await res.json();
  if (!isRecord(body)) throw new Error('session endpoint returned a non-object ticket');
  const url = typeof body.url === 'string' ? body.url : '';
  const peerToken = typeof body.peerToken === 'string' ? body.peerToken : '';
  const control = typeof body.control === 'string' ? body.control : null;
  if (!url.startsWith('wss://')) throw new Error('ticket has no wss url');
  if (peerToken.length === 0) throw new Error('ticket has no peer token');
  if (control !== null && !control.startsWith('ws')) throw new Error('bad control url');
  const ticket: SessionTicket = { url, peerToken, control };
  if (typeof body.personaPeerId === 'string') ticket.personaPeerId = body.personaPeerId;
  return ticket;
}

/** Peer join/leave and remote-track notifications, transport-agnostic. */
export interface CallEvents {
  peerJoined(peerId: string): void;
  peerLeft(peerId: string): void;
  /** A remote audio track became playable. `mute(track)` keeps it silent. */
  remoteTrack(peerId: string, track: unknown): void;
  /**
   * One person's voice, apart from everyone else's: 16-bit mono PCM. Their
   * WebRTC track stays silent, so this is the only copy that is heard.
   */
  peerVoice?(peerId: string, pcm: ArrayBuffer, sampleRate: number): void;
  /** That person's track ended: they left, or took their mic away. */
  peerVoiceEnded?(peerId: string): void;
  /** The local mic as sent to the call, 16-bit mono PCM, for lip sync only. */
  micVoice?(pcm: ArrayBuffer, sampleRate: number): void;
  dropped(reason: string): void;
  /** The transport reconnected after `dropped`. */
  restored?(): void;
}

export interface CallSession {
  /** Feature flags the caller shows honestly instead of guessing. */
  readonly available: boolean;
  readonly supports: { controlChannel: boolean; remoteTrackTap: boolean };
  /**
   * Sessions that carry their own control channel mint their own ticket —
   * when present, `startCall` skips the session-endpoint POST entirely.
   */
  ticket?(): SessionTicket;
  /**
   * Bind the store's control handlers to the session's own socket — used
   * by transports where media and control share one connection (Gemini
   * Live), so no second socket is opened for `ticket.control`.
   */
  openControl?(handlers: ControlHandlers): ControlChannel;
  join(ticket: SessionTicket, events: CallEvents): Promise<boolean>;
  setMuted(muted: boolean): Promise<void>;
  setVolume(volume: number): Promise<void>;
  leave(): Promise<void>;
  /**
   * The persona-motion data channels, for transports that carry them. Their
   * failure never fails or delays the call: it only leaves `motion.ready` false.
   */
  readonly motion?: MotionChannel;
  /**
   * The published mic's current level, linear 0..1 (WebRTC `audioLevel`),
   * or null when the transport has none. Transports that hand mic PCM to the
   * app instead (Gemini Live's `onMicAudio`) leave this out.
   */
  micLevel?(): Promise<number | null>;
}

/** Rates and batch the voices are tapped at: enough for speech, small enough to stay in time. */
export const PEER_VOICE = { sampleRate: 24000, batchMs: 40 } as const;
export const MIC_VOICE = { sampleRate: 16000, batchMs: 20 } as const;

/** How long `leave` waits for a queued reliable `leave` to go out before disconnecting. */
export const LEAVE_FLUSH_MS = 120;

// ───────── Control channel (AI PCM + call control) ─────────

/** JSON control messages the relay may send. */
export type ControlMessage =
  | { type: 'interrupt' }
  | { type: 'ai'; state: 'listening' | 'thinking' | 'speaking' | 'idle' }
  | { type: 'end'; reason?: string }
  | { type: string; [k: string]: unknown };

export interface ControlHandlers {
  /** Binary frame: little-endian int16 mono PCM at the negotiated rate. */
  onPcm(bytes: ArrayBuffer): void;
  onMessage(message: ControlMessage): void;
  onClose(code: number): void;
}

export interface ControlChannel {
  readonly open: boolean;
  /** Client → relay control, e.g. `{type:'interrupt'}` on barge-in. */
  send(message: Record<string, unknown>): boolean;
  close(): void;
}

export function openControlChannel(url: string, handlers: ControlHandlers): ControlChannel {
  const ws = new WebSocket(url);
  ws.binaryType = 'arraybuffer';
  let isOpen = false;
  ws.onopen = () => {
    isOpen = true;
  };
  ws.onclose = (e) => {
    isOpen = false;
    handlers.onClose(e.code);
  };
  ws.onmessage = (e) => {
    if (typeof e.data === 'string') {
      try {
        handlers.onMessage(JSON.parse(e.data) as ControlMessage);
      } catch {
        // A malformed frame is dropped, not fatal.
      }
    } else {
      handlers.onPcm(e.data as ArrayBuffer);
    }
  };
  return {
    get open() {
      return isOpen;
    },
    send(message) {
      if (!isOpen) return false;
      try {
        ws.send(JSON.stringify(message));
        return true;
      } catch {
        return false;
      }
    },
    close: () => {
      isOpen = false;
      try {
        ws.close();
      } catch {
        // already gone
      }
    },
  };
}

// ───────── Fishjam session ─────────

type Driver = {
  FishjamClient: any;
  mediaDevices: any;
  /** Taps one track's PCM; absent before @fishjam-cloud/react-native-webrtc 0.32. */
  startAudioExtraction?: (
    track: any,
    options: {
      sampleRate: number;
      channels: number;
      format: 's16';
      batchDurationMs: number;
    },
    onData: (batch: { data: ArrayBuffer; sampleRate: number }) => void
  ) => () => void;
};

let driverCache: Driver | null | undefined;
function driver(): Driver | null {
  if (driverCache !== undefined) return driverCache;
  try {
    // Literal requires: Metro bundles only what it can read here, and at
    // runtime there is no global `require` for an indirect one to find. The
    // client package comes first, since it installs the WebRTC globals
    // ts-client expects.
    require('@fishjam-cloud/react-native-client');
    const tc = require('@fishjam-cloud/ts-client');
    const wrtc = require('@fishjam-cloud/react-native-webrtc');
    driverCache = {
      FishjamClient: tc.FishjamClient,
      mediaDevices: wrtc.mediaDevices,
      startAudioExtraction: wrtc.startAudioExtraction,
    };
  } catch (e) {
    console.warn('[persona] Fishjam unavailable:', e instanceof Error ? e.message : e);
    driverCache = null;
  }
  return driverCache;
}

/**
 * A Fishjam-backed `CallSession`. The local mic publishes with EC/NS/AGC
 * (Evolve's `owenDevices` constraints). Each remote track is tapped for its
 * own PCM and silenced, so every voice plays once, from its persona.
 */
export function createFishjamSession(
  deps: { driver?: () => Driver | null; now?: () => number; leaveFlushMs?: number } = {}
): CallSession {
  const leaveFlushMs = deps.leaveFlushMs ?? LEAVE_FLUSH_MS;
  const load = deps.driver ?? driver;
  let client: any | null = null;
  let localStream: any | null = null;
  let publishedTrackId: string | null = null;
  let stopMicTap: (() => void) | null = null;
  /** Running voice taps by track id. */
  const taps = new Map<string, { peerId: string; stop: () => void; ended: () => void }>();

  /** Starts handing one person's voice to `ev`. False when this build cannot. */
  const tapVoice = (d: Driver, peerId: string, track: any, ev: CallEvents): boolean => {
    if (!d.startAudioExtraction || !ev.peerVoice || !peerId || !track?.id) return false;
    if (taps.has(track.id)) return true;
    const stop = d.startAudioExtraction(
      track,
      {
        sampleRate: PEER_VOICE.sampleRate,
        channels: 1,
        format: 's16',
        batchDurationMs: PEER_VOICE.batchMs,
      },
      ({ data, sampleRate }) => ev.peerVoice?.(peerId, data, sampleRate)
    );
    taps.set(track.id, { peerId, stop, ended: () => ev.peerVoiceEnded?.(peerId) });
    return true;
  };
  const endTap = (trackId: string | undefined) => {
    const tap = trackId ? taps.get(trackId) : undefined;
    if (!tap || !trackId) return;
    taps.delete(trackId);
    tap.stop();
    tap.ended();
  };
  let unsubscribe: (() => void)[] = [];
  const motion: MotionLink = createMotionLink({
    publishBytes: (data, channel) => {
      if (!client) throw new Error('not connected');
      client.publishData(data, { reliable: channel === 'reliable' });
    },
    now: deps.now ?? (() => performance.now()),
  });

  // The data channels live on the client's WebRTC endpoint, which a
  // reconnect replaces: subscribe and open them again after each join.
  const openDataChannels = (c: any) => {
    unsubscribe.forEach((u) => u());
    unsubscribe = [];
    motion.setReady(false);
    try {
      unsubscribe = (['reliable', 'lossy'] as const).map((channel) =>
        c.subscribeData((data: Uint8Array) => motion.receive(data, channel), {
          reliable: channel === 'reliable',
        })
      );
      Promise.resolve(c.createDataChannels())
        .then(() => {
          if (client === c) motion.setReady(c.getDataChannelsReadiness?.() ?? true);
        })
        .catch((e: unknown) => console.warn('[persona] motion channels unavailable:', e));
    } catch (e) {
      console.warn('[persona] motion channels unavailable:', e);
    }
  };

  return {
    get available() {
      const d = load();
      return d != null && typeof d.FishjamClient === 'function';
    },
    supports: { controlChannel: true, remoteTrackTap: true },
    motion,

    async join(ticket, ev) {
      const d = load();
      if (!d) return false;
      const c = new d.FishjamClient({ reconnect: true });
      client = c;
      const idOf = (peer: any) => String(peer?.id ?? '');
      c.on?.('joined', (peerId: string, peers: any[]) => {
        const ids = (peers ?? []).map(idOf).filter((id: string) => id.length > 0);
        motion.joined(String(peerId), ids);
        ids.forEach((id: string) => ev.peerJoined(id));
        openDataChannels(c);
      });
      c.on?.('peerJoined', (peer: any) => {
        motion.peerJoined(idOf(peer));
        ev.peerJoined(idOf(peer));
      });
      c.on?.('peerLeft', (peer: any) => {
        motion.peerLeft(idOf(peer));
        ev.peerLeft(idOf(peer));
      });
      c.on?.('dataChannelsReady', () => motion.setReady(true));
      c.on?.('dataChannelsError', (e: unknown) => {
        motion.setReady(false);
        console.warn('[persona] motion channels failed:', e);
      });
      c.on?.('reconnectionStarted', () => motion.setReady(false));
      c.on?.('reconnected', () => ev.restored?.());
      c.on?.('trackReady', (payload: any) => {
        const track = payload?.track ?? payload;
        const peerId = String(payload?.peer?.id ?? payload?.endpoint?.id ?? '');
        if (track?.kind === 'audio' || track?.track?.kind === 'audio') {
          const t = track?.track ?? track;
          // WebRTC hands the tap its samples before the volume a disabled
          // track zeroes, so the flat copy is silent and the tap is not.
          const tapped = tapVoice(d, peerId, t, ev);
          if (t && 'enabled' in t) t.enabled = false;
          // No tap in this build: a person heard flat beats one not heard.
          if (!tapped && peerId !== ticket.personaPeerId && !ticket.control && t && 'enabled' in t)
            t.enabled = true;
        }
        ev.remoteTrack(peerId, track);
      });
      c.on?.('trackRemoved', (payload: any) => {
        const track = payload?.track ?? payload;
        endTap((track?.track ?? track)?.id);
      });
      c.on?.('disconnected', () => {
        motion.setReady(false);
        ev.dropped('disconnected');
      });
      c.on?.('socketClosed', () => ev.dropped('socket closed'));
      c.on?.('authError', () => ev.dropped('auth error'));
      try {
        // ConnectConfig is { url, token, peerMetadata } in ts-client 0.32.
        await c.connect({ url: ticket.url, token: ticket.peerToken, peerMetadata: {} });
      } catch {
        return false;
      }
      try {
        const stream = await d.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
        localStream = stream;
        const mic = stream.getAudioTracks?.()[0];
        if (mic) {
          if (d.startAudioExtraction && ev.micVoice)
            stopMicTap = d.startAudioExtraction(
              mic,
              {
                sampleRate: MIC_VOICE.sampleRate,
                channels: 1,
                format: 's16',
                batchDurationMs: MIC_VOICE.batchMs,
              },
              ({ data, sampleRate }) => ev.micVoice?.(data, sampleRate)
            );
          publishedTrackId = c.addTrack(mic, {
            type: 'microphone',
            paused: false,
            stream,
          });
        }
      } catch {
        // No mic permission: the call still joins, muted at source.
      }
      return true;
    },

    async setMuted(muted) {
      if (!localStream) return;
      try {
        // enabled=false sends silence frames, so unmute is instant and the
        // SFU never sees a track end — same semantics as picoRtc.
        localStream.getAudioTracks?.().forEach((t: any) => {
          t.enabled = !muted;
        });
      } catch {
        // track already gone
      }
    },

    async setVolume() {
      // Remote audio is consumed as PCM for spatialization, not through the
      // track, so the transport-level mixer is unused; kept for API parity.
    },

    async micLevel() {
      const c = client;
      const track = publishedTrackId;
      if (!c || !track || typeof c.getLocalTrackAudioLevel !== 'function') return null;
      try {
        const r = await c.getLocalTrackAudioLevel(track);
        return typeof r?.level === 'number' && Number.isFinite(r.level) ? r.level : null;
      } catch {
        return null;
      }
    },

    async leave() {
      try {
        // The data channel exposes no bufferedAmount through FishjamClient,
        // so a short bounded wait lets the reliable leave go out first.
        if (motion.local && motion.ready && motion.send({ type: 'leave' })) {
          await new Promise((r) => setTimeout(r, leaveFlushMs));
        }
        unsubscribe.forEach((u) => u());
        stopMicTap?.();
        for (const id of [...taps.keys()]) endTap(id);
        if (publishedTrackId && client) await client.removeTrack?.(publishedTrackId);
        client?.disconnect?.();
        localStream?.getTracks?.().forEach((t: any) => t.stop?.());
      } catch {
        // best-effort cleanup, mirroring picoRtc.leaveChannel
      } finally {
        unsubscribe = [];
        stopMicTap = null;
        taps.clear();
        motion.reset();
        publishedTrackId = null;
        localStream = null;
        client = null;
      }
    },
  };
}

/**
 * Scriptable session for tests and for opening the experience without a
 * backend: it joins immediately, emits one persona peer, and applies the
 * mute/volume calls so store behavior is fully exercisable. Given a
 * `network`, it also joins that in-memory room as `peerId`, so its motion
 * channel talks to the room's other members with the room's loss, delay and
 * jitter; `inject` delivers raw bytes as if they came off a data channel.
 */
export function createFixtureSession(
  options: {
    network?: FixtureNetwork;
    peerId?: string;
    persona?: boolean;
    now?: () => number;
    /** The mic level `micLevel` reports; left out, the session has no mic level. */
    micLevel?: () => number | null;
  } = {}
): CallSession & {
  emit: (fn: (ev: CallEvents) => void) => void;
  inject: (data: Uint8Array, channel: 'reliable' | 'lossy') => void;
} {
  const { network, peerId = 'local', persona = true } = options;
  const motion = network
    ? createMotionLink({
        publishBytes: network.transportFor(peerId),
        now: options.now ?? (() => performance.now()),
      })
    : undefined;
  let events: CallEvents | null = null;
  let joined = false;
  return {
    available: true,
    supports: { controlChannel: true, remoteTrackTap: false },
    motion,
    join: async (_ticket, ev) => {
      events = ev;
      joined = true;
      if (network && motion) network.join(peerId, motion);
      if (persona) ev.peerJoined('persona');
      return true;
    },
    setMuted: async () => {},
    setVolume: async () => {},
    ...(options.micLevel ? { micLevel: async () => options.micLevel?.() ?? null } : {}),
    leave: async () => {
      if (network && motion?.local) {
        motion.send({ type: 'leave' });
        network.leave(peerId);
      }
      joined = false;
      events = null;
    },
    emit: (fn) => {
      if (joined && events) fn(events);
    },
    inject: (data, channel) => motion?.receive(data, channel),
  };
}
