/**
 * Direct Gemini Live session — the no-backend path for Spatial Persona
 * Calling. One WebSocket to `BidiGenerateContent` carries everything the
 * Fishjam + relay split carried: her 24 kHz PCM arrives as base64 inside
 * `serverContent.modelTurn` JSON and is republished to the store through
 * the same `ControlHandlers` seam the relay used, and the local mic
 * (react-native-audio-api `AudioRecorder`, 16 kHz pcm16) streams up as
 * `realtimeInput.audio`. Nothing else needs to be running.
 *
 * Credential honesty: the token lives in `EXPO_PUBLIC_GEMINI_TOKEN`,
 * which ships inside the bundle — fine for a dev build, never for a
 * shipped app. Ephemeral `AQ.…` tokens need the `v1alpha` endpoint and
 * expire; a standard AI Studio key works on either surface.
 */

import type {
  CallEvents,
  CallSession,
  ControlChannel,
  ControlHandlers,
  SessionTicket,
} from './callTransport';

const BIDI = (apiVersion: string, token: string) =>
  `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.` +
  `${apiVersion}.GenerativeService.BidiGenerateContent?key=${token}`;

const MIC_RATE = 16000;

const DEFAULT_SYSTEM = [
  'You are Mina, having a relaxed, friendly conversation with the caller in a',
  'spatial video call. Speak naturally — short turns, real pauses, follow-up',
  'questions, laughter when something is funny. Do not sound like an assistant',
  'or a script; sound like a person on a call.',
].join(' ');

// ───────── base64 (no Buffer in Hermes) ─────────

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_REV: Record<string, number> = {};
for (let i = 0; i < B64.length; i += 1) B64_REV[B64[i]] = i;

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64[a >> 2];
    out += B64[((a & 3) << 4) | (b >> 4)];
    out += i + 1 < bytes.length ? B64[((b & 15) << 2) | (c >> 6)] : '=';
    out += i + 2 < bytes.length ? B64[c & 63] : '=';
  }
  return out;
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/=+$/, '');
  const out = new Uint8Array((clean.length * 3) >> 2);
  let o = 0;
  for (let i = 0; i + 1 < clean.length; i += 4) {
    const a = B64_REV[clean[i]];
    const b = B64_REV[clean[i + 1]];
    const c = i + 2 < clean.length ? B64_REV[clean[i + 2]] : 0;
    const d = i + 3 < clean.length ? B64_REV[clean[i + 3]] : 0;
    out[o++] = (a << 2) | (b >> 4);
    if (i + 2 < clean.length) out[o++] = ((b & 15) << 4) | (c >> 2);
    if (i + 3 < clean.length) out[o++] = ((c & 3) << 6) | d;
  }
  return out.subarray(0, o);
}

/** Fresh, exactly-sized ArrayBuffer copy of a Uint8Array's view. */
const toArrayBuffer = (u8: Uint8Array): ArrayBuffer => new Uint8Array(u8).buffer;

// ───────── PCM helpers (pure) ─────────

export function floatToInt16Bytes(samples: Float32Array): Uint8Array {
  const out = new Uint8Array(samples.length * 2);
  const view = new DataView(out.buffer);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, Math.round(s * 32767), true);
  }
  return out;
}

/** Linear resample — voice-grade; skipped entirely when rates match. */
export function resampleLinear(
  samples: Float32Array,
  fromRate: number,
  toRate: number
): Float32Array {
  if (fromRate === toRate || samples.length === 0) return samples;
  const out = new Float32Array(Math.round((samples.length * toRate) / fromRate));
  const ratio = (samples.length - 1) / Math.max(1, out.length - 1);
  for (let i = 0; i < out.length; i += 1) {
    const at = i * ratio;
    const lo = Math.floor(at);
    const hi = Math.min(lo + 1, samples.length - 1);
    out[i] = samples[lo] + (samples[hi] - samples[lo]) * (at - lo);
  }
  return out;
}

// ───────── protocol (pure) ─────────

export function geminiSetupMessage(opts: {
  model: string;
  voice: string;
  system: string;
}): string {
  return JSON.stringify({
    setup: {
      model: `models/${opts.model}`,
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: opts.voice } },
        },
      },
      systemInstruction: { parts: [{ text: opts.system }] },
    },
  });
}

export function geminiAudioMessage(int16: Uint8Array): string {
  return JSON.stringify({
    realtimeInput: {
      audio: { data: bytesToBase64(int16), mimeType: `audio/pcm;rate=${MIC_RATE}` },
    },
  });
}

/** A text turn — used to kick her greeting when the call connects. */
export function geminiTextTurn(text: string): string {
  return JSON.stringify({
    clientContent: {
      turns: [{ role: 'user', parts: [{ text }] }],
      turnComplete: true,
    },
  });
}

/**
 * Translate one inbound Live frame into ControlHandlers calls. Returns
 * true when the frame carried anything we consumed — tests assert the
 * mapping; unknown frames are ignored.
 */
export function translateLiveFrame(raw: unknown, handlers: ControlHandlers): boolean {
  if (typeof raw !== 'object' || raw === null) return false;
  const msg = raw as {
    serverContent?: {
      interrupted?: boolean;
      turnComplete?: boolean;
      modelTurn?: { parts?: Array<{ inlineData?: { data?: string } }> };
    };
  };
  const sc = msg.serverContent;
  if (!sc) return false;
  let used = false;
  if (sc.interrupted) {
    handlers.onMessage({ type: 'interrupt' });
    handlers.onMessage({ type: 'ai', state: 'listening' });
    used = true;
  }
  const parts = sc.modelTurn?.parts ?? [];
  let spoke = false;
  for (const part of parts) {
    const b64 = part?.inlineData?.data;
    if (typeof b64 !== 'string' || b64.length === 0) continue;
    const bytes = base64ToBytes(b64);
    handlers.onPcm(toArrayBuffer(bytes));
    spoke = true;
  }
  if (sc.turnComplete) handlers.onMessage({ type: 'ai', state: 'listening' });
  else if (spoke) handlers.onMessage({ type: 'ai', state: 'speaking' });
  return used || spoke || !!sc.turnComplete;
}

// ───────── mic (react-native-audio-api AudioRecorder) ─────────

export interface MicSource {
  readonly active: boolean;
  start(): Promise<void>;
  stop(): Promise<void>;
  setMuted(muted: boolean): void;
}

type AudioApiDriver = { AudioRecorder: any; AudioManager: any };

let audioDriverCache: AudioApiDriver | null | undefined;
function audioDriver(): AudioApiDriver | null {
  if (audioDriverCache !== undefined) return audioDriverCache;
  try {
    // eslint-disable-next-line no-eval -- optional dep, see callTransport
    const mod = (eval('require') as (id: string) => any)('react-native-audio-api');
    audioDriverCache = { AudioRecorder: mod.AudioRecorder, AudioManager: mod.AudioManager };
  } catch {
    audioDriverCache = null;
  }
  return audioDriverCache;
}

/** Live mic → int16 PCM chunks. `onChunk` receives ready-to-send bytes. */
export function createGeminiMic(
  onChunk: (bytes: Uint8Array) => void,
  deps: { driver?: () => AudioApiDriver | null } = {}
): MicSource {
  const load = deps.driver ?? audioDriver;
  let recorder: any | null = null;
  let muted = false;
  return {
    get active() {
      return recorder !== null;
    },
    async start() {
      if (recorder) return;
      const d = load();
      if (!d?.AudioRecorder) return;
      try {
        await d.AudioManager?.requestRecordingPermissions?.();
      } catch {
        // Undetermined/denied surfaces as silent buffers — honest, not fatal.
      }
      recorder = new d.AudioRecorder();
      recorder.onAudioReady(
        { sampleRate: MIC_RATE, bufferLength: 1024, channelCount: 1 },
        (event: { buffer: { getChannelData(c: number): Float32Array; sampleRate?: number } }) => {
          if (muted) return;
          const floats = event.buffer.getChannelData(0);
          const rate = event.buffer.sampleRate ?? MIC_RATE;
          onChunk(floatToInt16Bytes(resampleLinear(floats, rate, MIC_RATE)));
        }
      );
      try {
        await recorder.start();
      } catch {
        recorder = null;
      }
    },
    async stop() {
      if (!recorder) return;
      try {
        await recorder.stop();
      } catch {
        /* already stopped */
      }
      recorder = null;
    },
    setMuted(m) {
      muted = m;
    },
  };
}

// ───────── the session ─────────

export interface GeminiLiveOptions {
  /** API key or ephemeral AQ. token — required for `available`. */
  token: string | null;
  /** 'v1alpha' accepts AQ. tokens and standard keys. */
  apiVersion?: string;
  model?: string;
  voice?: string;
  system?: string;
  /** Test seams. */
  wsFactory?: (url: string) => any;
  micFactory?: (onChunk: (bytes: Uint8Array) => void) => MicSource;
  /** Delay before the greeting turn is sent (ms); 0 disables the greeting. */
  greetingDelayMs?: number;
}

interface WsLike {
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  onclose: ((e: { code?: number }) => void) | null;
}

/**
 * A `CallSession` over one Gemini Live socket. `join` opens the socket and
 * resolves once `setupComplete` arrives; `openControl` then binds the
 * store's handlers to the same socket — the relay's two sockets (Fishjam
 * media + control WS) collapse into one here.
 */
export function createGeminiLiveSession(
  opts: GeminiLiveOptions
): CallSession & { ticket(): SessionTicket; openControl(h: ControlHandlers): ControlChannel } {
  const apiVersion = opts.apiVersion ?? 'v1alpha';
  const model = opts.model ?? 'gemini-3.8-live';
  const voice = opts.voice ?? 'Aoede';
  const system = opts.system ?? DEFAULT_SYSTEM;
  const mkWs = opts.wsFactory ?? ((url: string) => new WebSocket(url));
  const mkMic = opts.micFactory ?? ((onChunk) => createGeminiMic(onChunk));

  let ws: WsLike | null = null;
  let mic: MicSource | null = null;
  let handlers: ControlHandlers | null = null;
  let pcmQueue: ArrayBuffer[] = [];
  let events: CallEvents | null = null;
  let joined = false;

  const sendFrame = (data: string) => {
    try {
      ws?.send(data);
    } catch {
      /* socket gone */
    }
  };

  const channel: ControlChannel = {
    get open() {
      return ws !== null;
    },
    send(message) {
      if (!ws) return false;
      // Barge-in is detected server-side by Live VAD; the client-side flush
      // already happened via store.interrupt → audio.interrupt. Nothing to
      // forward — acknowledged so the store doesn't report a dead channel.
      return message.type === 'interrupt';
    },
    close() {
      ws?.close();
      ws = null;
      handlers = null;
      pcmQueue = [];
    },
  };

  const onMessage = (e: { data: unknown }) => {
    if (typeof e.data !== 'string') return;
    let msg: unknown;
    try {
      msg = JSON.parse(e.data);
    } catch {
      return;
    }
    const m = msg as { setupComplete?: unknown };
    if (m.setupComplete !== undefined) {
      joined = true;
      events?.peerJoined('mina');
      // Greeting kick: one text turn so she says hello as the call lands.
      const delay = opts.greetingDelayMs ?? 400;
      if (delay > 0) {
        setTimeout(
          () => sendFrame(geminiTextTurn('(The call just connected — greet the caller briefly.)')),
          delay
        );
      }
      return;
    }
    if (!handlers) {
      // PCM can arrive between join and control attach — hold, don't drop.
      const parts =
        (msg as { serverContent?: { modelTurn?: { parts?: Array<{ inlineData?: { data?: string } }> } } })
          .serverContent?.modelTurn?.parts ?? [];
      for (const part of parts) {
        const b64 = part?.inlineData?.data;
        if (typeof b64 === 'string' && b64.length > 0) {
          pcmQueue.push(toArrayBuffer(base64ToBytes(b64)));
        }
      }
      return;
    }
    translateLiveFrame(msg, handlers);
  };

  return {
    get available() {
      return typeof opts.token === 'string' && opts.token.length > 0;
    },
    supports: { controlChannel: true, remoteTrackTap: false },

    /** No session endpoint needed — the control channel IS the call. */
    ticket(): SessionTicket {
      return { url: 'gemini-live', peerToken: 'direct', control: 'gemini-live' };
    },

    openControl(h) {
      handlers = h;
      for (const pcm of pcmQueue) h.onPcm(pcm);
      pcmQueue = [];
      return channel;
    },

    async join(_ticket, ev) {
      if (!this.available || ws) return false;
      events = ev;
      return new Promise<boolean>((resolve) => {
        const sock = mkWs(BIDI(apiVersion, opts.token ?? '')) as WsLike;
        ws = sock;
        sock.onopen = () => {
          sendFrame(geminiSetupMessage({ model, voice, system }));
        };
        sock.onmessage = (e) => {
          const wasJoined = joined;
          onMessage(e);
          if (!wasJoined && joined) {
            mic = mkMic((bytes) => sendFrame(geminiAudioMessage(bytes)));
            void mic.start().then(() => resolve(true));
            if (mic.active === false) {
              // start() may resolve without a recorder (denied permission) —
              // the call still joins; her side works, the user is muted.
            }
          }
        };
        sock.onerror = () => {
          if (!joined) resolve(false);
          else events?.dropped('gemini socket error');
        };
        sock.onclose = (e) => {
          if (!joined) resolve(false);
          else {
            ev.peerLeft('mina');
            events?.dropped(`gemini socket closed ${e?.code ?? ''}`.trim());
          }
          ws = null;
        };
      });
    },

    async setMuted(muted) {
      mic?.setMuted(muted);
    },

    async setVolume() {
      // Same seam as the Fishjam session: volume is a playback-graph concern.
    },

    async leave() {
      await mic?.stop();
      mic = null;
      channel.close();
      events = null;
      joined = false;
    },
  };
}
