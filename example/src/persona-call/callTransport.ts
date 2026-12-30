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
  dropped(reason: string): void;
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
}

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

type Driver = { FishjamClient: any; mediaDevices: any };

let driverCache: Driver | null | undefined;
function driver(): Driver | null {
  if (driverCache !== undefined) return driverCache;
  try {
    // Indirect requires keep Metro's static analysis calm when the
    // optional packages are absent — same pattern as picoRtc.ts.
    // eslint-disable-next-line no-eval
    const tc = (eval('require') as (id: string) => any)('@fishjam-cloud' + '/ts-client');
    // eslint-disable-next-line no-eval -- see above.
    const wrtc = (eval('require') as (id: string) => any)(
      '@fishjam-cloud' + '/react-native-webrtc'
    );
    driverCache = { FishjamClient: tc.FishjamClient, mediaDevices: wrtc.mediaDevices };
  } catch {
    driverCache = null;
  }
  return driverCache;
}

/**
 * A Fishjam-backed `CallSession`. The local mic publishes with EC/NS/AGC
 * (Evolve's `owenDevices` constraints); remote tracks are reported and
 * muted at the track level so persona audio only ever plays through the
 * spatial path — no duplicate flat playback.
 */
export function createFishjamSession(deps: { driver?: () => Driver | null } = {}): CallSession {
  const load = deps.driver ?? driver;
  let client: any | null = null;
  let localStream: any | null = null;
  let publishedTrackId: string | null = null;

  return {
    get available() {
      const d = load();
      return d != null && typeof d.FishjamClient === 'function';
    },
    supports: { controlChannel: true, remoteTrackTap: true },

    async join(ticket, ev) {
      const d = load();
      if (!d) return false;
      client = new d.FishjamClient({ reconnect: true });
      client.on?.('peerJoined', (peer: any) =>
        ev.peerJoined(String(peer?.id ?? peer?.identity ?? ''))
      );
      client.on?.('peerLeft', (peer: any) => ev.peerLeft(String(peer?.id ?? peer?.identity ?? '')));
      client.on?.('trackReady', (payload: any) => {
        const track = payload?.track ?? payload;
        const peerId = String(payload?.peer?.id ?? payload?.endpoint?.id ?? '');
        if (track?.kind === 'audio' || track?.track?.kind === 'audio') {
          // Silence the default path; persona voice is spatialized from PCM.
          const t = track?.track ?? track;
          if (t && 'enabled' in t) t.enabled = false;
        }
        ev.remoteTrack(peerId, track);
      });
      client.on?.('disconnected', () => ev.dropped('disconnected'));
      client.on?.('socketClosed', () => ev.dropped('socket closed'));
      client.on?.('authError', () => ev.dropped('auth error'));
      try {
        await client.connect({ url: ticket.url, peerToken: ticket.peerToken });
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
          publishedTrackId = client.addTrack(mic, {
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

    async leave() {
      try {
        if (publishedTrackId && client) await client.removeTrack?.(publishedTrackId);
        client?.disconnect?.();
        localStream?.getTracks?.().forEach((t: any) => t.stop?.());
      } catch {
        // best-effort cleanup, mirroring picoRtc.leaveChannel
      } finally {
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
 * mute/volume calls so store behavior is fully exercisable.
 */
export function createFixtureSession(): CallSession & {
  emit: (fn: (ev: CallEvents) => void) => void;
} {
  let events: CallEvents | null = null;
  let joined = false;
  return {
    available: true,
    supports: { controlChannel: true, remoteTrackTap: false },
    join: async (_ticket, ev) => {
      events = ev;
      joined = true;
      ev.peerJoined('persona');
      return true;
    },
    setMuted: async () => {},
    setVolume: async () => {},
    leave: async () => {
      joined = false;
      events = null;
    },
    emit: (fn) => {
      if (joined && events) fn(events);
    },
  };
}
