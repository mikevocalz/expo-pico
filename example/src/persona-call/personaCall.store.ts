/**
 * Session state for Spatial Persona Calling. Zustand only — transport,
 * audio graph and animator live in module refs (Evolve's pattern: DOM/
 * native objects never enter state), and per-frame tracking lives in
 * `tracking.ts` buses. Everything the UI shows is derived or explicitly
 * reported by the drivers; nothing is guessed.
 */

import { create } from 'zustand';

import {
  checkPersonaManifest,
  createFixtureAnimator,
  type PersonaAnimator,
  type PersonaAssetStatus,
  type PersonaFrame,
} from './avatarContract';
import {
  createFishjamSession,
  createFixtureSession,
  openControlChannel,
  requestSessionTicket,
  type CallSession,
  type ControlChannel,
} from './callTransport';
import {
  initialCallStatusTrack,
  stepCallStatus,
  callStatusWakeAt,
  transportFromPhase,
  type CallStatus,
  type CallStatusTrack,
  type MotionBufferState,
} from './callStatus';
import { createMotionBuffers, type MotionBuffers, type MotionSample } from './motionBuffer';
import type { MotionChannel } from './motionChannel';
import { SPEECH_MOUTH_CHANNELS } from './motionPacket';
import {
  createMotionPacer,
  localFace,
  localMotion,
  remoteDriveInput,
  remoteHandPoses,
} from './remoteMotion';
import { PERSONA_ENV } from './env';
import { createGeminiLiveSession } from './geminiLive';
import {
  createHandGestures,
  trackedHandPose,
  type HandGestures,
  type HandRigJoints,
} from './handRig';
import {
  callSeats,
  mouthPosition,
  placePersona,
  recenterPersona,
  type PersonaPlacement,
  type Vec3,
} from './layout';
import {
  createAudioTimeline,
  createMediaClock,
  type AudioTimeline,
  type Clock,
} from './mediaClock';
import { createPersonaAudio, type PeerVoice, type PersonaAudio } from './personaAudio';
import {
  conversationOf,
  gaussianPersona,
  lookDirectionTo,
  type PersonaId,
} from './gaussianPersona';
import { liveSplatPassId } from './personaSplat';
import { setSplatExpression } from '@viro-external/splat-pass';
import { createSpeechAnimator, GNM68_MOUTH, isSpeaking, type SpeechAnimator } from './speechAnim';
import { createVisemeStream } from './visemes';
import { gazeBus, handBus, headBus, writeGazeHit } from './tracking';
import { selfDriveInput } from './selfMotion';
import { createA2fTrack, type A2fTrack } from './a2fFace';
import { emotionOfWords, NEUTRAL, type Emotion } from './emotion';
import { assignSeats, createFloor, createGlide, pcmLevel, type SeatedPeer } from './groupCall';
import { groupSeats, REMOTE_IDS, type RemoteId } from './layout';
import { createPersonaFace } from './personaFace';
import { useShowcase } from '../showcase/showcase.store';

export type CallPhase =
  'idle' | 'requesting' | 'joining' | 'connected' | 'reconnecting' | 'ended' | 'failed';

/** What the Gemini-side relay last said it was doing. */
export type AiPresence = 'offline' | 'idle' | 'listening' | 'thinking' | 'speaking';

export interface PersonaCapabilities {
  /** Fishjam packages load and a session endpoint is configured. */
  fishjam: boolean;
  /** react-native-audio-api present — required for spatialized playback. */
  audioApi: boolean;
  /** gaussianexpo present — required for live splat animation binding. */
  gaussian: boolean;
  /** Control channel (AI PCM + call control) connected. */
  control: boolean;
}

/** Injectable seams so unit tests drive the store with fakes. */
export interface PersonaCallDeps {
  session?: CallSession;
  audio?: PersonaAudio;
  clock?: Clock;
  timeline?: AudioTimeline;
  fetchTicket?: typeof requestSessionTicket;
  controlSocket?: typeof openControlChannel;
  sessionUrl?: string | null;
  /** Monotonic milliseconds for the motion channel, its buffers and the call status. */
  now?: () => number;
}

/** The motion channel's runtime: buffers per peer and who is a human participant. */
interface MotionRuntime {
  channel: MotionChannel;
  buffers: MotionBuffers;
  pacer: { due(nowMs: number): boolean };
  /** Room peers in join order. */
  roster: string[];
  /** Peers that announced themselves or sent motion: people, not the AI participant. */
  humans: Set<string>;
  unsubscribe: (() => void)[];
}

interface Runtime {
  session: CallSession;
  control: ControlChannel | null;
  audio: PersonaAudio;
  timeline: AudioTimeline;
  speech: SpeechAnimator;
  animator: PersonaAnimator;
  clock: Clock;
  now: () => number;
  motion: MotionRuntime | null;
  statusTimer: ReturnType<typeof setTimeout> | null;
  /** Room peers taken for the AI participant; only they move `ai`. */
  aiPeers: Set<string>;
  /** The AI participant's peer id, when the session server names it. */
  personaPeerId: string | null;
  micPacer: { due(nowMs: number): boolean };
  micPending: boolean;
  /** Audio2Face for the AI persona's voice, when a host is configured. */
  a2f: A2fTrack | null;
  /** What the AI's words call for, each from the media time it is heard at. */
  cues: { at: number; emotion: Emotion }[];
  /** Words since the last full stop, still being said. */
  phrase: string;
  /** Every other person's own voice, by peer. */
  voices: Map<string, { voice: PeerVoice; level: number; at: number }>;
  /** When mic PCM last arrived, in the call's milliseconds. */
  micPcmAt: number | null;
}

// One-line probe while the deform path is verified on device: logs once
// per second whenever coefficients are nonzero or the push is rejected.
const deformProbe = (() => {
  let n = 0;
  return {
    log(pushed: boolean, expr: number[]) {
      if (++n % 60 !== 0) return;
      const jaw = Math.max(expr[24] ?? 0, expr[32] ?? 0, expr[33] ?? 0);
      const blink = expr[12] ?? 0;
      console.log(`[deform] pushed=${pushed} jaw=${jaw.toFixed(3)} blink=${blink.toFixed(3)}`);
    },
  };
})();

interface PersonaCallState {
  phase: CallPhase;
  error: string | null;
  ai: AiPresence;
  remoteSpeaking: boolean;
  muted: boolean;
  volume: number;
  /** World-anchored centre of the call's two seats. */
  persona: PersonaPlacement;
  /** Whether `persona` has been moved to the viewer's own eye height and gaze. */
  anchoredToViewer: boolean;
  /** Whether the render thread is ready for the 360 backdrop, which may then mount. */
  backdropReady: boolean;
  grabbing: boolean;
  selfPreview: boolean;
  remoteAsset: PersonaAssetStatus;
  remoteAssetDetail: string | null;
  caps: PersonaCapabilities;
  /** Call controls visible; they auto-hide after `idleMs`. */
  chrome: boolean;
  chromePokeAt: number;
  debug: boolean;
  /** What the call plate tells the viewer about the link; null with no call up. */
  callStatus: CallStatus | null;
  callStatusTrack: CallStatusTrack | null;
  /** The human participant driving the remote persona; null when it is the AI. */
  humanPeer: string | null;
  /** That participant's avatar manifest URL, when they sent one. */
  humanPeerManifest: string | null;
  /** Every person with a seat, the first being `humanPeer`, and their avatar's manifest. */
  seated: readonly (SeatedPeer & { manifest: string | null })[];
  /** The AI participant has a seat of its own among people. */
  aiSeated: boolean;
  /** The human participant's motion buffer state; null without one. */
  motionState: MotionBufferState | null;
  /**
   * Fabric `addUIBlock` (splat-pass registerPass) only executes when a UI
   * batch flushes — with nothing re-rendering, a queued block starves.
   * The scene pulses this during attach so commits keep flowing.
   */
  attachPulse: number;
  pulseAttach: () => void;

  startCall: (deps?: PersonaCallDeps) => Promise<void>;
  endCall: () => Promise<void>;
  /** User spoke over her — stop her voice and face mid-word. */
  interrupt: () => void;
  toggleMute: () => Promise<void>;
  setVolume: (volume: number) => Promise<void>;
  movePersona: (center: Vec3) => void;
  setGrabbing: (grabbing: boolean) => void;
  recenter: () => void;
  toggleSelfPreview: () => void;
  pokeChrome: () => void;
  /** Interval tick: hides chrome after `idleMs` of no interaction. */
  tickChrome: (idleMs: number) => void;
  hideChrome: () => void;
  setDebug: (debug: boolean) => void;
  /** Per-frame hook the scene calls: drives the remote animation seam. */
  driveFrame: () => void;
  /**
   * Fetches and validates the remote persona manifest so the asset
   * verdict lands during the scene's loader window — the scene gates
   * `setReady` on it. No-op without a configured manifest URL or once
   * a verdict already exists.
   */
  preloadRemoteAsset: (manifestUrl?: string | null, fetchManifest?: ManifestFetch) => Promise<void>;
  reportRemoteManifest: (manifest: unknown) => void;
  /**
   * The splat render pass is her visible body once registered — a live
   * pass means "Avatar live" and the placeholder markers hide, whether
   * or not a manifest URL is configured. A failure only annotates the
   * plate; the manifest verdict stays authoritative when it exists.
   */
  reportSplatPass: (live: boolean, detail: string | null) => void;
}

export type ManifestFetch = (url: string) => Promise<unknown>;

async function defaultManifestFetch(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`manifest fetch failed: HTTP ${res.status}`);
  return res.json();
}

let rt: Runtime | null = null;

const viewerPos = (): Vec3 => headBus.pose?.position ?? [0, 1.35, 0];

const performanceNow = (): number => performance.now();
const nowMs = (): number => (rt?.now ?? performanceNow)();

/** When the local mic last fed `selfSpeech`, in `driverSeconds`; null when it never has this call. */
let selfSpeechFedAt: number | null = null;

/**
 * The local user's voice, from the mic chunks sent to the call. It moves the
 * self persona's mouth, so both people in the call visibly talk.
 */
const selfSpeech = createSpeechAnimator({
  expressionCount: 68,
  channels: GNM68_MOUTH,
  visemes: createVisemeStream(),
});

const defaultSession = (): CallSession =>
  PERSONA_ENV.geminiToken
    ? createGeminiLiveSession({
        token: PERSONA_ENV.geminiToken,
        model: PERSONA_ENV.geminiModel ?? undefined,
        voice: PERSONA_ENV.geminiVoice ?? undefined,
        onMicAudio: (pcm, rate) => {
          selfSpeechFedAt = driverSeconds();
          selfSpeech.feed(
            int16ToFloat(
              pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength) as ArrayBuffer
            ),
            rate,
            selfSpeechFedAt
          );
        },
      })
    : createFishjamSession();

export const usePersonaCall = create<PersonaCallState>((set, get) => ({
  phase: 'idle',
  error: null,
  ai: 'offline',
  remoteSpeaking: false,
  muted: false,
  volume: 0.8,
  persona: recenterPersona(null),
  anchoredToViewer: false,
  backdropReady: false,
  grabbing: false,
  selfPreview: false,
  remoteAsset: 'missing',
  remoteAssetDetail: null,
  caps: { fishjam: false, audioApi: false, gaussian: false, control: false },
  chrome: true,
  chromePokeAt: Date.now(),
  debug: false,
  callStatus: null,
  callStatusTrack: null,
  humanPeer: null,
  humanPeerManifest: null,
  seated: [],
  aiSeated: false,
  motionState: null,
  attachPulse: 0,
  pulseAttach: () => set((s) => ({ attachPulse: s.attachPulse + 1 })),

  async startCall(deps = {}) {
    if (get().phase !== 'idle' && get().phase !== 'ended' && get().phase !== 'failed') return;
    const now = deps.now ?? performanceNow;
    selfSpeechFedAt = null;
    selfSpeech.reset();
    remoteFace.reset();
    selfFace.reset();
    floor.reset();
    glide.reset();
    const session = deps.session ?? defaultSession();
    // The call status strip describes the motion link, so only a session
    // with one gets it; the AI-only call keeps the plate's phase copy.
    set({
      phase: 'requesting',
      error: null,
      chrome: true,
      chromePokeAt: Date.now(),
      callStatus: null,
      callStatusTrack: session.motion ? initialCallStatusTrack(now()) : null,
      humanPeer: null,
      humanPeerManifest: null,
      seated: [],
      aiSeated: false,
      motionState: null,
    });
    stepStatus(now);

    const sessionUrl = deps.sessionUrl !== undefined ? deps.sessionUrl : PERSONA_ENV.sessionUrl;
    const clock = deps.clock ?? createMediaClock();
    const timeline = deps.timeline ?? createAudioTimeline(clock);
    const audio = deps.audio ?? createPersonaAudio({ timeline });

    set((s) => ({
      caps: { ...s.caps, audioApi: audio.available, fishjam: session.available },
    }));

    if (!session.available || (!sessionUrl && !session.ticket)) {
      clearStatus();
      set({
        phase: 'failed',
        error:
          sessionUrl || session.ticket
            ? 'No call transport in this build (Fishjam absent, EXPO_PUBLIC_GEMINI_TOKEN unset)'
            : 'No session endpoint configured (EXPO_PUBLIC_PERSONA_SESSION_URL or EXPO_PUBLIC_GEMINI_TOKEN)',
      });
      return;
    }

    let ticket;
    try {
      ticket = session.ticket
        ? session.ticket()
        : await (deps.fetchTicket ?? requestSessionTicket)(sessionUrl as string, 'guest');
    } catch (e) {
      clearStatus();
      set({ phase: 'failed', error: e instanceof Error ? e.message : 'session request failed' });
      return;
    }

    set({ phase: 'joining' });
    stepStatus(now);
    const speech = createSpeechAnimator({
      expressionCount: 68,
      channels: GNM68_MOUTH,
      visemes: createVisemeStream(),
    });
    const animator = createFixtureAnimator();
    rt = {
      session,
      control: null,
      audio,
      timeline,
      speech,
      animator,
      clock,
      now,
      motion: session.motion ? bindMotion(session.motion, now) : null,
      statusTimer: null,
      aiPeers: new Set(),
      personaPeerId: ticket.personaPeerId ?? null,
      micPacer: createMotionPacer(),
      micPending: false,
      a2f: PERSONA_ENV.faceUrl
        ? createA2fTrack({ url: PERSONA_ENV.faceUrl, token: PERSONA_ENV.faceToken })
        : null,
      cues: [],
      phrase: '',
      voices: new Map(),
      micPcmAt: null,
    };
    const live = rt;

    const ok = await session.join(ticket, {
      peerJoined: (peerId) => {
        if (isAiPeer(live, peerId)) {
          live.aiPeers.add(peerId);
          set({ ai: 'listening' });
        }
        if (get().phase !== 'connected') set({ phase: 'connected' });
        stepStatus();
      },
      peerLeft: (peerId) => {
        if (live.aiPeers.delete(peerId) && live.aiPeers.size === 0) set({ ai: 'offline' });
        endVoice(live, peerId);
      },
      peerVoice: (peerId, pcm, rate) => {
        if (rt === live) hearPeer(live, peerId, pcm, rate, ticket.control !== null);
      },
      peerVoiceEnded: (peerId) => endVoice(live, peerId),
      micVoice: (pcm, rate) => {
        if (rt !== live) return;
        live.micPcmAt = live.now();
        // The tap is ahead of the mute, so the mute has to be kept here too.
        if (get().muted) return;
        selfSpeechFedAt = driverSeconds();
        selfSpeech.feed(int16ToFloat(pcm), rate, selfSpeechFedAt);
      },
      remoteTrack: () => {},
      dropped: (reason) => {
        set({ phase: 'reconnecting', error: `Connection dropped: ${reason}` });
        stepStatus();
      },
      restored: () => {
        set({ phase: 'connected', error: null });
        stepStatus();
      },
    });
    if (!ok) {
      if (rt?.motion) rt.motion.unsubscribe.forEach((u) => u());
      clearStatus();
      rt = null;
      set({ phase: 'failed', error: 'could not join the Fishjam room' });
      return;
    }
    set((s) => ({ phase: 'connected', ai: s.ai === 'offline' ? 'idle' : s.ai }));
    stepStatus();

    if (ticket.control && rt) {
      const handlers = {
        onPcm: (bytes: ArrayBuffer) => hearPersona(live, bytes, PERSONA_PCM_RATE, true),
        onMessage: (msg: { type: string; [k: string]: unknown }) => {
          if (msg.type === 'interrupt') get().interrupt();
          else if (msg.type === 'ai' && typeof msg.state === 'string')
            set({ ai: msg.state as AiPresence });
          else if (msg.type === 'words' && typeof msg.text === 'string') hearWords(live, msg.text);
          else if (msg.type === 'end') void get().endCall();
        },
        onClose: () => set((s) => ({ caps: { ...s.caps, control: false } })),
      };
      rt.control = deps.controlSocket
        ? deps.controlSocket(ticket.control, handlers)
        : (session.openControl?.(handlers) ?? openControlChannel(ticket.control, handlers));
      set((s) => ({ caps: { ...s.caps, control: true } }));
    }
  },

  async endCall() {
    const was = rt;
    if (was?.statusTimer) clearTimeout(was.statusTimer);
    rt = null;
    set({
      phase: 'ended',
      ai: 'offline',
      remoteSpeaking: false,
      remoteAsset: 'missing',
      remoteAssetDetail: null,
      callStatus: null,
      callStatusTrack: null,
      humanPeer: null,
      humanPeerManifest: null,
      seated: [],
      aiSeated: false,
      motionState: null,
    });
    if (!was) return;
    was.motion?.unsubscribe.forEach((u) => u());
    was.control?.close();
    was.a2f?.reset();
    for (const { voice } of was.voices.values()) voice.dispose();
    was.voices.clear();
    was.audio.dispose();
    was.animator.dispose();
    await was.session.leave();
  },

  interrupt() {
    if (!rt) return;
    rt.control?.send({ type: 'interrupt' });
    rt.audio.interrupt();
    rt.speech.reset();
    rt.a2f?.reset();
    rt.cues = [];
    rt.phrase = '';
    set({ remoteSpeaking: false, ai: 'listening' });
  },

  async toggleMute() {
    const muted = !get().muted;
    set({ muted });
    await rt?.session.setMuted(muted);
  },

  async setVolume(volume) {
    set({ volume: Math.min(1, Math.max(0, volume)) });
    await rt?.session.setVolume(get().volume);
  },

  movePersona(center) {
    set({ persona: placePersona(center, viewerPos()), chrome: true, chromePokeAt: Date.now() });
  },

  setGrabbing: (grabbing) => set({ grabbing, chrome: true, chromePokeAt: Date.now() }),

  recenter() {
    set({
      persona: recenterPersona(headBus.pose),
      chrome: true,
      chromePokeAt: Date.now(),
    });
  },

  toggleSelfPreview: () =>
    set((s) => ({ selfPreview: !s.selfPreview, chrome: true, chromePokeAt: Date.now() })),

  pokeChrome: () => set({ chrome: true, chromePokeAt: Date.now() }),

  hideChrome: () => set({ chrome: false }),

  tickChrome: (idleMs) => {
    const s = get();
    if (s.chrome && Date.now() - s.chromePokeAt > idleMs && s.phase === 'connected')
      set({ chrome: false });
  },

  setDebug: (debug) => set({ debug }),

  driveFrame() {
    // The default seats assume a seated eye height. The first head pose
    // moves them to the viewer's real eye level and gaze, before they show.
    if (!get().anchoredToViewer && headBus.pose) {
      set({ persona: recenterPersona(headBus.pose), anchoredToViewer: true });
    }
    const call = rt;
    if (call) isolated('mic level', () => pollMicLevel(call));
    const motion = call?.motion ?? null;
    let humans: ReadonlyMap<RemoteId, MotionSample> = new Map();
    if (motion) {
      isolated('motion playback', () => {
        humans = sampleHumans(motion);
      });
    }
    driveGaussianPersonas(get(), call, humans);
    // After the personas: what is sent is the face the user's own persona shows.
    if (motion) isolated('motion send', () => sendLocalMotion(motion, get().persona));
    if (!rt) return;
    const { speech, animator, timeline, audio } = rt;
    const pose = headBus.pose;
    if (pose) audio.setListener(pose.position, pose.forward, pose.up);
    const seats = seatsOf(get());
    audio.setEmitter(mouthPosition(seats.get('remote') ?? callSeats(get().persona).remote));
    for (const [peerId, { voice }] of rt.voices) {
      const seat = get().seated.find((s) => s.peerId === peerId);
      // Heard from the middle of the group when every seat is taken.
      voice.setEmitter(mouthPosition((seat && seats.get(seat.id)) ?? get().persona));
    }
    const frame: PersonaFrame = {
      seconds: timeline.position(),
      // Speech fills every channel; the remote persona's hands are
      // semantic/procedural — the user's hand tracking drives HER view,
      // never the remote persona's body.
      expression: Array.from(remoteMouth(speech, timeline)),
      left: null,
      right: null,
      gaze: { left: gazeAtUser(get().persona), right: gazeAtUser(get().persona) },
    };
    animator.apply(frame);
    // Deform path: 68-channel GNM coefficients → the remote splat pass's
    // SPD1 basis (vertex-shader blend). No-op until the basis is bound.
    const remotePass = gaussianPersona('remote') ? null : liveSplatPassId('remote');
    if (remotePass && frame.expression) {
      const pushed = setSplatExpression(remotePass, frame.expression as number[]);
      deformProbe.log(pushed, frame.expression as number[]);
    }
    const speaking = isSpeaking(speech);
    if (speaking !== get().remoteSpeaking)
      set({ remoteSpeaking: speaking, ai: speaking ? 'speaking' : 'listening' });
  },

  async preloadRemoteAsset(
    manifestUrl = PERSONA_ENV.remoteManifestUrl,
    fetchManifest = defaultManifestFetch
  ) {
    if (!manifestUrl || get().remoteAsset !== 'missing') return;
    try {
      get().reportRemoteManifest(await fetchManifest(manifestUrl));
    } catch (e) {
      set({
        remoteAsset: 'invalid',
        remoteAssetDetail: e instanceof Error ? e.message : 'manifest fetch failed',
      });
    }
  },

  reportRemoteManifest(manifest) {
    const check = checkPersonaManifest(manifest);
    set(
      check.ok
        ? { remoteAsset: 'loaded', remoteAssetDetail: null }
        : { remoteAsset: 'invalid', remoteAssetDetail: check.error }
    );
  },

  reportSplatPass(live, detail) {
    set(
      live ? { remoteAsset: 'loaded', remoteAssetDetail: detail } : { remoteAssetDetail: detail }
    );
  },
}));

/** PCM rate the relay sends: Gemini Live native audio out is 24 kHz. */
export const PERSONA_PCM_RATE = 24000;

const int16ToFloat = (bytes: ArrayBuffer): Float32Array => {
  const ints = new Int16Array(bytes);
  const out = new Float32Array(ints.length);
  for (let i = 0; i < ints.length; i += 1) out[i] = ints[i] / 32768;
  return out;
};

/**
 * Natural eye contact: she looks at the user's face, i.e. the delta from
 * her eye point to the viewer's head, in her local facing frame.
 */
function gazeAtUser(p: PersonaPlacement) {
  const pose = headBus.pose;
  if (!pose) return undefined;
  const dx = pose.position[0] - p.position[0];
  const dy = pose.position[1] - p.position[1];
  const dz = pose.position[2] - p.position[2];
  const yaw = (p.yaw * Math.PI) / 180;
  // Rotate the world-space delta into her facing frame (inverse Y-rotation).
  const lx = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const lz = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  return {
    yaw: Math.max(-0.42, Math.min(0.42, Math.atan2(lx, lz))),
    pitch: Math.max(-0.32, Math.min(0.32, Math.atan2(-dy, Math.hypot(lx, lz)))),
  };
}

/** Monotonic seconds for the drivers, which reject time that runs backwards. */
const driverSeconds = (): number => nowMs() / 1000;

/** An eye-gaze hit on the scene, stamped on the clock the self persona reads. */
export function recordGazeHit(point: Vec3): void {
  writeGazeHit(point, driverSeconds());
}

/** Each persona's last driver time: switching who drives it must not rewind it. */
const driverTime = new Map<PersonaId, number>();

function monotonicFor(id: PersonaId, seconds: number): number {
  const t = Math.max(driverTime.get(id) ?? -Infinity, seconds);
  driverTime.set(id, t);
  return t;
}

function clearStatus(): void {
  if (rt?.statusTimer) clearTimeout(rt.statusTimer);
  if (rt) rt.statusTimer = null;
  usePersonaCall.setState({ callStatus: null, callStatusTrack: null });
}

/**
 * Steps the call status with the current transport and motion state, and
 * arms one timer for the next time a held status needs re-evaluating.
 */
function stepStatus(now: () => number = nowMs): void {
  if (rt?.statusTimer) {
    clearTimeout(rt.statusTimer);
    rt.statusTimer = null;
  }
  const s = usePersonaCall.getState();
  const transport = transportFromPhase(s.phase);
  if (!transport || !s.callStatusTrack) {
    if (s.callStatus !== null) usePersonaCall.setState({ callStatus: null });
    return;
  }
  const motion: MotionBufferState = s.humanPeer
    ? (s.motionState ?? 'buffering')
    : transport === 'connected'
      ? 'live'
      : 'buffering';
  const t = now();
  const track = stepCallStatus(s.callStatusTrack, { transport, motion }, t);
  usePersonaCall.setState({ callStatusTrack: track, callStatus: track.status });
  const at = callStatusWakeAt(track);
  if (at !== null && rt) rt.statusTimer = setTimeout(() => stepStatus(), Math.max(0, at - t));
}

/**
 * Whether a room peer is the AI participant: the one the session server
 * named, or else any peer that has not shown itself to be a person.
 */
function isAiPeer(r: Runtime, peerId: string): boolean {
  if (r.personaPeerId) return peerId === r.personaPeerId;
  return !(r.motion?.humans.has(peerId) ?? false);
}

/** A peer turned out to be a person: it no longer counts as the AI. */
function markHuman(peerId: string): void {
  const r = rt;
  if (r && r.aiPeers.delete(peerId) && r.aiPeers.size === 0) {
    usePersonaCall.setState({ ai: 'offline' });
  }
}

/**
 * Transports without mic PCM (Fishjam: WebRTC owns the mic) report the
 * published track's level instead; it drives the local mouth at 30 Hz.
 */
function pollMicLevel(r: Runtime): void {
  const read = r.session.micLevel;
  // With the mic's own sound in hand, its level has nothing to add.
  if (r.micPcmAt !== null && r.now() - r.micPcmAt < 1000) return;
  if (!read || r.micPending || !r.micPacer.due(r.now())) return;
  r.micPending = true;
  read
    .call(r.session)
    .then((level) => {
      if (rt !== r || level === null) return;
      selfSpeechFedAt = driverSeconds();
      selfSpeech.feedLevel(usePersonaCall.getState().muted ? 0 : level, selfSpeechFedAt);
    })
    .catch(() => {})
    .finally(() => {
      r.micPending = false;
    });
}

/** Tells the room who we are: our session, and our avatar's manifest when we have one. */
function announceSelf(channel: MotionChannel): void {
  channel.send({ type: 'join' });
  if (PERSONA_ENV.selfManifestUrl)
    channel.send({ type: 'manifest', url: PERSONA_ENV.selfManifestUrl });
}

/** Seats everyone who has shown themselves to be a person. */
function refreshHumanPeer(m: MotionRuntime, manifests: Map<string, string>): void {
  const s = usePersonaCall.getState();
  const humans = m.roster.filter((id) => m.humans.has(id));
  // The AI keeps a seat among people only when the server says which peer it is.
  const ai = rt?.personaPeerId ?? null;
  const aiSeated = humans.length > 0 && ai !== null && m.roster.includes(ai);
  const seated = assignSeats(s.seated, humans, aiSeated).map((seat) => ({
    ...seat,
    manifest: manifests.get(seat.peerId) ?? null,
  }));
  if (humans.length > seated.length)
    console.warn(`[persona] ${humans.length - seated.length} in the call without a seat`);
  const humanPeer = seated[0]?.peerId ?? null;
  const humanPeerManifest = seated[0]?.manifest ?? null;
  const same =
    s.aiSeated === aiSeated &&
    s.seated.length === seated.length &&
    s.seated.every(
      (a, i) =>
        a.id === seated[i].id && a.peerId === seated[i].peerId && a.manifest === seated[i].manifest
    );
  if (same) return;
  usePersonaCall.setState({
    seated,
    aiSeated,
    humanPeer,
    humanPeerManifest,
    motionState: humanPeer === s.humanPeer ? s.motionState : null,
  });
  stepStatus();
}

/**
 * Seats the default persona fills for `EXPO_PUBLIC_PERSONA_DEMO_SEATS`: the
 * last empty ones, so people joining take the first seats as usual.
 */
export function demoSeatsOf(
  seated: readonly { id: RemoteId }[],
  count = PERSONA_ENV.demoSeats
): RemoteId[] {
  const open = REMOTE_IDS.filter((id) => id !== 'remote' && !seated.some((p) => p.id === id));
  return count > 0 ? open.slice(-count) : [];
}

/** The remote seats in use: the AI's or first person's, everyone else's, and demo seats. */
const takenSeats = (s: PersonaCallState): RemoteId[] => {
  const demo = demoSeatsOf(s.seated);
  return REMOTE_IDS.filter(
    (id) => id === 'remote' || demo.includes(id) || s.seated.some((p) => p.id === id)
  );
};
const seatsOf = (s: PersonaCallState) => groupSeats(s.persona, takenSeats(s));

/**
 * The persona's own voice: heard, and read for its mouth and its face.
 * `confirmedAi` is true only when the voice is known to be the AI's (the
 * relay's copy, or the peer the session named). Only then does it go to the
 * face host, so a person's voice never leaves for it on a guess.
 */
function hearPersona(r: Runtime, bytes: ArrayBuffer, rate: number, confirmedAi: boolean): void {
  r.audio.pushPcm(bytes, rate);
  // `at` is media time — the play-head position where this chunk ends
  // (pushPcm already queued it into the timeline). Stamping with wall/session
  // time would leave the feedGap gate comparing different epochs.
  const at = r.timeline.position() + r.timeline.buffered();
  const samples = int16ToFloat(bytes);
  r.speech.feed(samples, rate, at);
  if (confirmedAi) r.a2f?.feed(samples, rate, at);
}

/** How long a feeling outlives the words that called for it, in seconds. */
const CUE_HOLD = 3.5;

/** The AI's transcript, a few words at a time, as cues on the media clock. */
function hearWords(r: Runtime, text: string): void {
  r.speech.say(text);
  r.phrase += text;
  const emotion = emotionOfWords(r.phrase);
  if (emotion !== NEUTRAL)
    r.cues.push({ at: r.timeline.position() + r.timeline.buffered(), emotion });
  // A finished sentence has said its piece.
  if (/[.!?]["')\]]?\s*$/.test(r.phrase)) r.phrase = '';
  if (r.phrase.length > 240) r.phrase = r.phrase.slice(-120);
}

function cueAt(r: Runtime): Emotion {
  const now = r.timeline.position();
  while (r.cues.length > 1 && r.cues[1].at <= now) r.cues.shift();
  const cue = r.cues[0];
  if (!cue || cue.at > now + 0.15 || now - cue.at > CUE_HOLD) return NEUTRAL;
  return cue.emotion;
}

/** One person's own voice, or the AI's when it speaks through the room. */
function hearPeer(
  r: Runtime,
  peerId: string,
  pcm: ArrayBuffer,
  rate: number,
  personaHasRelay: boolean
): void {
  if (r.personaPeerId !== null ? peerId === r.personaPeerId : isAiPeer(r, peerId)) {
    // The relay's copy comes ahead of time and drives the lips better.
    if (!personaHasRelay) hearPersona(r, pcm, rate, peerId === r.personaPeerId);
    return;
  }
  let v = r.voices.get(peerId);
  if (!v) {
    const voice = r.audio.addVoice?.(createAudioTimeline(r.clock));
    if (!voice) return;
    v = { voice, level: 0, at: r.now() };
    r.voices.set(peerId, v);
  }
  v.voice.pushPcm(pcm, rate);
  v.level = Math.max(pcmLevel(pcm), v.level * 0.7);
  v.at = r.now();
}

function endVoice(r: Runtime, peerId: string): void {
  r.voices.get(peerId)?.voice.dispose();
  r.voices.delete(peerId);
}

function bindMotion(channel: MotionChannel, now: () => number): MotionRuntime {
  const manifests = new Map<string, string>();
  const m: MotionRuntime = {
    channel,
    buffers: createMotionBuffers({ now }),
    pacer: createMotionPacer(),
    roster: [],
    humans: new Set(),
    unsubscribe: [],
  };
  const human = (id: string) => {
    m.humans.add(id);
    markHuman(id);
  };
  let announcedSession: number | null = null;
  const forget = (id: string) => {
    m.humans.delete(id);
    m.buffers.delete(id);
    manifests.delete(id);
  };
  m.unsubscribe.push(
    channel.onPeers((ids) => {
      const added = ids.some((id) => !m.roster.includes(id));
      m.roster = [...ids];
      for (const id of [...m.humans, ...m.buffers.peers()]) if (!ids.includes(id)) forget(id);
      // A reconnect joins with a new session: the room must hear it, or our
      // packets stay refused under the old one.
      const session = channel.local?.session ?? null;
      if (added || session !== announcedSession) {
        announceSelf(channel);
        announcedSession = session;
      }
      refreshHumanPeer(m, manifests);
    }),
    channel.onFrame((peerId, frame, receivedAtMs) => {
      m.buffers.get(peerId).push(frame, receivedAtMs);
      if (!m.humans.has(peerId)) {
        human(peerId);
        refreshHumanPeer(m, manifests);
      }
    }),
    channel.onControl((peerId, message) => {
      if (message.type === 'leave') forget(peerId);
      else human(peerId);
      if (message.type === 'manifest') manifests.set(peerId, message.url);
      refreshHumanPeer(m, manifests);
    })
  );
  return m;
}

/** At 30 Hz, the local user's real head, hands and mic mouth to the room. */
function sendLocalMotion(m: MotionRuntime, anchor: PersonaPlacement): void {
  if (!m.channel.ready || !m.pacer.due(nowMs())) return;
  const mouth = selfSpeechFedAt === null ? null : ownFace();
  m.channel.publish(
    localMotion({
      anchor,
      head: headBus.pose,
      left: handBus.left,
      right: handBus.right,
      face: localFace(mouth, selfFace),
    })
  );
}

/** One playout sample of each seated person's motion. */
function sampleHumans(m: MotionRuntime): Map<RemoteId, MotionSample> {
  const s = usePersonaCall.getState();
  const out = new Map<RemoteId, MotionSample>();
  for (const seat of s.seated) {
    const sample = m.buffers.get(seat.peerId).sample();
    out.set(seat.id, sample);
    if (seat.peerId === s.humanPeer && sample.state !== s.motionState) {
      usePersonaCall.setState({ motionState: sample.state });
      stepStatus();
    }
  }
  return out;
}

const remoteFace = createPersonaFace();
const selfFace = createPersonaFace();
const floor = createFloor<PersonaId>();
const glide = createGlide<PersonaId>();
let ownFaceAt: number | null = null;
let ownFaceSample: ReturnType<typeof selfFace.step> | null = null;
let ownMouth: readonly number[] = [];
let framedAt: number | null = null;

/** The user's own face this frame, worked out once: their persona shows it and it is sent. */
function ownFace(): readonly number[] {
  const now = driverSeconds();
  if (ownFaceAt !== now || !ownFaceSample) {
    ownFaceAt = now;
    ownMouth = selfSpeech.sample(now);
    ownFaceSample = selfFace.step({
      now,
      mouth: ownMouth,
      mouthChannels: SPEECH_MOUTH_CHANNELS,
      speaking: isSpeaking(selfSpeech),
      energy: selfSpeech.energy(),
    });
  }
  return ownMouth;
}

/**
 * Feeds every GaussianExpo persona one frame. They sit in the call's seats
 * around the group centre `state.persona` and look at whoever is talking. The
 * AI persona takes the speech mouth (head-v4 rigs only, whose channels
 * it was tuned on) and follows the AI's state. The self persona takes the
 * user's tracked hands. Anything not supplied is driven by the driver's idle
 * motion.
 */
/**
 * Each persona's untracked hand gestures, made when its hands first move.
 * Runtime objects, like `rt`, not state: they change every frame.
 */
const gestures = new Map<PersonaId, HandGestures>();
/** Which of the user's hands the headset tracks, as last logged. */
let handsSeen = '';

function gesturesOf(id: PersonaId, rig: HandRigJoints, seed: number): HandGestures {
  let g = gestures.get(id);
  if (!g) {
    g = createHandGestures(rig, seed);
    gestures.set(id, g);
  }
  return g;
}

/**
 * The remote persona driven by a human participant's motion: their tracked
 * face channels and head lead, eased into idle motion by each part's
 * presence, and their tracked hands blend over idle gestures.
 */
function driveRemoteHuman(
  id: RemoteId,
  remote: NonNullable<ReturnType<typeof gaussianPersona>>,
  human: MotionSample,
  seat: PersonaPlacement,
  lookAt: Vec3,
  revealed: boolean
): void {
  const timeSeconds = monotonicFor(id, human.timeMs / 1000);
  const { jointNames, expressionCount } = remote.avatar.rig;
  const input = remoteDriveInput(human, { jointNames, expressionCount });
  const look = lookDirectionTo(seat, lookAt);
  const rest = 1 - input.headWeight;
  remote.driver.update({
    timeSeconds,
    face: input.face,
    pose: input.pose,
    lookDirection: { yawRadians: look.yawRadians * rest, pitchRadians: look.pitchRadians * rest },
  });
  if (revealed && remote.handRig) {
    const gestured = gesturesOf(id, remote.handRig, REMOTE_IDS.indexOf(id) * 2 + 1).sample({
      t: timeSeconds,
      speaking: false,
      energy: 0,
    });
    const { right, left } = remoteHandPoses(human, remote.handRig, seat, timeSeconds, gestured);
    remote.poseHands(seat, right, left);
  }
}

/**
 * The remote persona's mouth where its voice is playing. Its play-head stops
 * between sentences, so the face runs on the driver clock and a play-head
 * that has run dry reads as silence.
 */
function remoteMouth(speech: SpeechAnimator, timeline: AudioTimeline): readonly number[] {
  return speech.sample(timeline.position(), {
    now: driverSeconds(),
    silent: timeline.starving(),
  });
}

/**
 * Runs one part of the frame on its own: if it throws, the other parts still
 * run, so a refused pose or a network error never holds a persona still.
 */
const frameFailures = new Map<string, number>();
function isolated(part: string, run: () => void): void {
  try {
    run();
  } catch (e) {
    const count = frameFailures.get(part) ?? 0;
    frameFailures.set(part, count + 1);
    if (count % 90 === 0) {
      console.warn(`[persona] ${part} failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

function driveGaussianPersonas(
  state: PersonaCallState,
  call: Runtime | null,
  humans: ReadonlyMap<RemoteId, MotionSample>
): void {
  const now = driverSeconds();
  const dt = framedAt === null ? 0 : Math.min(0.25, Math.max(0, now - framedAt));
  framedAt = now;
  const speech = call?.speech ?? null;
  const timeline = call?.timeline ?? null;
  // An unplaced persona is not drawn: both wait until the loader is gone.
  const revealed = useShowcase.getState().ready;
  const targets = seatsOf(state);
  const group = targets.size > 2;
  glide.keep([...targets.keys()]);
  const seats = new Map<PersonaId, PersonaPlacement>();
  for (const [id, to] of targets) {
    // A pair moves only when dragged, and a drag must not lag the hand.
    seats.set(id, group ? glide.step(id, to, dt) : to);
    if (!group) glide.keep([]);
  }
  const selfSeat = seats.get('self') as PersonaPlacement;
  const remoteSeat = seats.get('remote') as PersonaPlacement;

  // Whom everyone looks at: in a pair, each other; in a group, the speaker.
  let speaker: PersonaId | null = null;
  if (group) {
    const levels = new Map<PersonaId, number>();
    levels.set('self', isSpeaking(selfSpeech) ? selfSpeech.energy() * 0.08 : 0);
    if (!humans.has('remote'))
      levels.set('remote', state.remoteSpeaking ? (speech?.energy() ?? 0) * 0.08 : 0);
    for (const { id, peerId } of state.seated) {
      const v = call?.voices.get(peerId);
      levels.set(id, v && nowMs() - v.at < 300 ? v.level : 0);
    }
    speaker = floor.step(now, levels);
  }
  const lookAt = (id: PersonaId): Vec3 => {
    if (speaker && speaker !== id) return (seats.get(speaker) ?? selfSeat).position;
    return id === 'self' ? remoteSeat.position : selfSeat.position;
  };

  isolated('remote persona', () => {
    const remote = gaussianPersona('remote');
    if (!remote || humans.has('remote')) return;
    if (revealed) remote.place(remoteSeat);
    const timeSeconds = monotonicFor('remote', now);
    const count = remote.avatar.rig.expressionCount;
    remote.driver.update({
      timeSeconds,
      face:
        call && speech && timeline && count === 68
          ? remoteFace.step({
              now: timeSeconds,
              mouth: remoteMouth(speech, timeline),
              mouthChannels: SPEECH_MOUTH_CHANNELS,
              performance: timeline.starving() ? null : call.a2f?.sample(timeline.position()),
              emotion: cueAt(call),
              speaking: isSpeaking(speech),
              energy: speech.energy(),
            })
          : undefined,
      conversation: conversationOf(state.ai, state.remoteSpeaking),
      lookDirection: lookDirectionTo(remoteSeat, lookAt('remote')),
    });
    if (revealed && remote.handRig) {
      // Nobody tracks the remote persona's hands: they gesture as it talks.
      const { right, left } = gesturesOf('remote', remote.handRig, 1).sample({
        t: timeSeconds,
        speaking: state.remoteSpeaking,
        energy: speech?.energy() ?? 0,
      });
      remote.poseHands(remoteSeat, right, left);
    }
  });
  for (const id of demoSeatsOf(state.seated)) {
    isolated(`${id} demo persona`, () => {
      const persona = gaussianPersona(id);
      const seat = seats.get(id);
      if (!persona || !seat) return;
      if (revealed) persona.place(seat);
      // Nobody drives a demo seat: it idles and listens like an untracked persona.
      const timeSeconds = monotonicFor(id, now);
      persona.driver.update({
        timeSeconds,
        conversation: 'listening',
        lookDirection: lookDirectionTo(seat, lookAt(id)),
      });
      if (revealed && persona.handRig) {
        const { right, left } = gesturesOf(id, persona.handRig, 3 + REMOTE_IDS.indexOf(id)).sample({
          t: timeSeconds,
          speaking: false,
          energy: 0,
        });
        persona.poseHands(seat, right, left);
      }
    });
  }
  for (const [id, sample] of humans) {
    isolated(`${id} person`, () => {
      const persona = gaussianPersona(id);
      const seat = seats.get(id);
      if (!persona || !seat) return;
      if (revealed) persona.place(seat);
      driveRemoteHuman(id, persona, sample, seat, lookAt(id), revealed);
    });
  }
  isolated('self persona', () => {
    const self = gaussianPersona('self');
    if (self) {
      if (revealed) self.place(selfSeat);
      const timeSeconds = monotonicFor('self', now);
      const selfCount = self.avatar.rig.expressionCount;
      const userSpeaking = isSpeaking(selfSpeech);
      // The user's head turns theirs and their eye-gaze hit aims its eyes.
      const user = selfDriveInput(headBus.pose, gazeBus.hit, now, state.persona, self.avatar.rig);
      self.driver.update({
        timeSeconds,
        face: selfCount === 68 ? (ownFace(), ownFaceSample ?? undefined) : undefined,
        pose: user.pose,
        gaze: user.gaze,
        // No `hands`: this driver has no handBindings, so it refuses tracked
        // hands. The splat pass poses them instead, in poseHands below.
        conversation: userSpeaking
          ? 'speaking'
          : state.remoteSpeaking || (speaker !== null && speaker !== 'self')
            ? 'listening'
            : undefined,
        lookDirection: lookDirectionTo(selfSeat, lookAt('self')),
      });
      if (revealed && self.handRig) {
        // The user's tracked hands drive theirs; an untracked hand gestures
        // with the user's voice instead.
        const gestured = gesturesOf('self', self.handRig, 2).sample({
          t: timeSeconds,
          speaking: userSpeaking,
          energy: selfSpeech.energy(),
        });
        const head = headBus.pose;
        const seen = `left=${handBus.left ? 'tracked' : 'gestured'} right=${handBus.right ? 'tracked' : 'gestured'}`;
        if (seen !== handsSeen) {
          handsSeen = seen;
          console.log(`[persona] own hands: ${seen}`);
        }
        const tracked = (side: 'right' | 'left') => {
          const frame = handBus[side];
          return frame && head
            ? trackedHandPose(self.handRig as HandRigJoints, frame, head, side)
            : null;
        };
        self.poseHands(
          selfSeat,
          tracked('right') ?? gestured.right,
          tracked('left') ?? gestured.left
        );
      }
    }
  });
}

/** Mouth-emitter world position for the audio graph — call on placement change. */
export const emitterOf = mouthPosition;

/** Test seam: swap in a fixture session without going through the backend. */
export function fixtureSession() {
  return createFixtureSession();
}
