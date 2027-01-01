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

import { AudioManager, AudioRecorder } from 'react-native-audio-api';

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

/**
 * UTF-8 decode without TextDecoder (absent on some Hermes builds). The
 * Live API can answer with binary frames — on RN those arrive as
 * Blob/ArrayBuffer, not strings.
 */
export function utf8Decode(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    if (b < 0x80) s += String.fromCharCode(b);
    else if (b < 0xe0) s += String.fromCharCode(((b & 31) << 6) | (bytes[++i] & 63));
    else if (b < 0xf0)
      s += String.fromCharCode(((b & 15) << 12) | ((bytes[++i] & 63) << 6) | (bytes[++i] & 63));
    else {
      let cp =
        ((b & 7) << 18) | ((bytes[++i] & 63) << 12) | ((bytes[++i] & 63) << 6) | (bytes[++i] & 63);
      cp -= 0x10000;
      s += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023));
    }
  }
  return s;
}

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

/** Largest absolute sample of little-endian 16-bit PCM, in [0, 1]. */
export function pcmPeak(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let peak = 0;
  for (let i = 0; i + 1 < bytes.byteLength; i += 2) {
    peak = Math.max(peak, Math.abs(view.getInt16(i, true)));
  }
  return peak / 32768;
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

export function geminiSetupMessage(opts: { model: string; voice: string; system: string }): string {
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
      // Transcripts of both sides, so a dev build can log what was heard.
      inputAudioTranscription: {},
      outputAudioTranscription: {},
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
      outputTranscription?: { text?: string };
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
  // After the audio it goes with, so the words land on the sound already queued.
  const words = sc.outputTranscription?.text;
  if (words) handlers.onMessage({ type: 'words', text: words });
  if (sc.turnComplete) handlers.onMessage({ type: 'ai', state: 'listening' });
  else if (spoke) handlers.onMessage({ type: 'ai', state: 'speaking' });
  return used || spoke || !!words || !!sc.turnComplete;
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
  if (audioDriverCache === undefined) {
    audioDriverCache = AudioRecorder && AudioManager ? { AudioRecorder, AudioManager } : null;
  }
  return audioDriverCache;
}

/**
 * Ask for RECORD_AUDIO up front — at app start on the 2D panel, not
 * mid-call — so the permission dialog never interrupts the moment the
 * call connects. Never call this inside VRActivity: the grant dialog's
 * underlying MainActivity resume trips VRActivity's mutual-exclusion
 * finish() and tears down the scene.
 */
export function requestMicPermissionEarly(
  deps: { driver?: () => AudioApiDriver | null } = {}
): void {
  const load = deps.driver ?? audioDriver;
  void Promise.resolve()
    .then(() => load()?.AudioManager?.checkRecordingPermissions?.())
    .then((status) =>
      status === 'Granted' ? undefined : load()?.AudioManager?.requestRecordingPermissions?.()
    )
    .then(() => console.log('[gemini] mic permission requested at mount'))
    .catch((err) => console.warn('[gemini] mic permission request failed', err));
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
      if (!d?.AudioRecorder) {
        console.warn(
          '[gemini] AudioRecorder missing — module keys: ' +
            (d ? Object.keys(d).slice(0, 40).join(',') : 'driver null')
        );
        return;
      }
      try {
        // Only prompt when actually needed — inside VRActivity a grant
        // dialog resumes MainActivity and kills the scene.
        const status = await d.AudioManager?.checkRecordingPermissions?.();
        if (status !== 'Granted') {
          await d.AudioManager?.requestRecordingPermissions?.();
        }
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
      recorder.onError?.((e: unknown) => console.warn('[gemini] recorder error', e));
      try {
        const res = (await recorder.start()) as
          { status?: string; error?: unknown; message?: string } | undefined;
        if (res && res.status === 'error') {
          console.warn('[gemini] recorder.start error', res.error ?? res.message);
          recorder = null;
        }
      } catch (err) {
        console.warn('[gemini] recorder.start threw', err);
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
  /** Each mic chunk sent to Gemini, as 16-bit PCM at `sampleRate`, for local lip sync. */
  onMicAudio?: (pcm16: Uint8Array, sampleRate: number) => void;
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
    const d = e.data;
    if (typeof d === 'string') {
      handleTextFrame(d);
      return;
    }
    if (d instanceof ArrayBuffer) {
      handleTextFrame(utf8Decode(new Uint8Array(d)));
      return;
    }
    if (ArrayBuffer.isView(d)) {
      const v = d as ArrayBufferView;
      handleTextFrame(utf8Decode(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)));
      return;
    }
    // Blob (RN binary frames before binaryType applies)
    const blob = d as { text?: () => Promise<string> };
    if (blob && typeof blob.text === 'function') {
      void blob
        .text()
        .then(handleTextFrame)
        .catch(() => {});
      return;
    }
    console.log('[gemini] undecodable frame type=' + typeof d);
  };

  const handleTextFrame = (text: string) => {
    let msg: unknown;
    try {
      msg = JSON.parse(text);
    } catch {
      console.warn('[gemini] unparseable frame head: ' + text.slice(0, 80));
      return;
    }
    // Frame types only — audio-bearing frames are megabytes of base64.
    console.log('[gemini] frame keys: ' + Object.keys(msg as object).join(','));
    const heard = (
      msg as {
        serverContent?: {
          inputTranscription?: { text?: string };
          outputTranscription?: { text?: string };
        };
      }
    ).serverContent;
    if (heard?.inputTranscription?.text)
      console.log('[gemini] heard: ' + heard.inputTranscription.text);
    if (heard?.outputTranscription?.text)
      console.log('[gemini] said: ' + heard.outputTranscription.text);
    const m = msg as { setupComplete?: unknown };
    if (m.setupComplete !== undefined) {
      joined = true;
      events?.peerJoined('mina');
      // Greeting kick: one text turn so she says hello as the call lands.
      const delay = opts.greetingDelayMs ?? 400;
      if (delay > 0) {
        setTimeout(
          () =>
            sendFrame(
              geminiTextTurn(
                '(The call just connected — greet the caller warmly and introduce yourself.)'
              )
            ),
          delay
        );
      }
      return;
    }
    if (!handlers) {
      // PCM can arrive between join and control attach — hold, don't drop.
      const parts =
        (
          msg as {
            serverContent?: { modelTurn?: { parts?: Array<{ inlineData?: { data?: string } }> } };
          }
        ).serverContent?.modelTurn?.parts ?? [];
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
        let sock: WsLike;
        try {
          sock = mkWs(BIDI(apiVersion, opts.token ?? '')) as WsLike;
          // The Live API answers with binary frames — ask for ArrayBuffer
          // so they decode synchronously (Blob fallback stays in onMessage).
          (sock as { binaryType?: string }).binaryType = 'arraybuffer';
        } catch (err) {
          console.warn('[gemini] ws constructor threw', err);
          resolve(false);
          return;
        }
        ws = sock;
        const joinTimeout = setTimeout(() => {
          if (!joined) {
            console.warn('[gemini] join timed out — no setupComplete');
            resolve(false);
            try {
              sock.close();
            } catch {
              /* already gone */
            }
          }
        }, 15000);
        sock.onopen = () => {
          console.log(
            '[gemini] ws open readyState=' + String((sock as { readyState?: number }).readyState)
          );
          const setup = geminiSetupMessage({ model, voice, system });
          console.log('[gemini] sending setup bytes=' + String(setup.length));
          sendFrame(setup);
        };
        sock.onmessage = (e) => {
          const wasJoined = joined;
          onMessage(e);
          if (!wasJoined && joined) {
            clearTimeout(joinTimeout);
            console.log('[gemini] setupComplete — starting mic');
            // Join resolves on setupComplete alone; a mic that stalls
            // (emulator audio, permission churn) must not hang the call.
            let level = 0;
            let levelChunks = 0;
            mic = mkMic((bytes) => {
              sendFrame(geminiAudioMessage(bytes));
              opts.onMicAudio?.(bytes, MIC_RATE);
              level = Math.max(level, pcmPeak(bytes));
              // About every two seconds: proves the mic hears more than silence.
              if (++levelChunks % 32 === 0) {
                console.log('[gemini] mic peak ' + level.toFixed(3));
                level = 0;
              }
            });
            void mic
              .start()
              .then(() => console.log('[gemini] mic started active=' + String(mic?.active)))
              .catch((err) => console.warn('[gemini] mic start failed', err));
            resolve(true);
          }
        };
        sock.onerror = (e) => {
          console.warn('[gemini] ws error', e);
          if (!joined) {
            clearTimeout(joinTimeout);
            resolve(false);
          } else events?.dropped('gemini socket error');
        };
        sock.onclose = (e) => {
          if (!joined) {
            clearTimeout(joinTimeout);
            resolve(false);
          } else {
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
