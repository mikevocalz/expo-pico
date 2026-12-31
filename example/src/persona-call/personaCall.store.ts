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
import { createPersonaAudio, type PersonaAudio } from './personaAudio';
import {
  conversationOf,
  gaussianPersona,
  lookDirectionTo,
  mouthFace,
  type PersonaId,
} from './gaussianPersona';
import { liveSplatPassId } from './personaSplat';
import { setSplatExpression } from '@viro-external/splat-pass';
import { createSpeechAnimator, GNM68_MOUTH, isSpeaking, type SpeechAnimator } from './speechAnim';
import { handBus, headBus } from './tracking';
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
}

interface Runtime {
  session: CallSession;
  control: ControlChannel | null;
  audio: PersonaAudio;
  timeline: AudioTimeline;
  speech: SpeechAnimator;
  animator: PersonaAnimator;
  clock: Clock;
  starvingSince: number | null;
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

/**
 * The local user's voice, from the mic chunks sent to the call. It moves the
 * self persona's mouth, so both people in the call visibly talk.
 */
const selfSpeech = createSpeechAnimator({ expressionCount: 68, channels: GNM68_MOUTH });

const defaultSession = (): CallSession =>
  PERSONA_ENV.geminiToken
    ? createGeminiLiveSession({
        token: PERSONA_ENV.geminiToken,
        model: PERSONA_ENV.geminiModel ?? undefined,
        voice: PERSONA_ENV.geminiVoice ?? undefined,
        onMicAudio: (pcm, rate) =>
          selfSpeech.feed(
            int16ToFloat(
              pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength) as ArrayBuffer
            ),
            rate,
            driverSeconds()
          ),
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
  attachPulse: 0,
  pulseAttach: () => set((s) => ({ attachPulse: s.attachPulse + 1 })),

  async startCall(deps = {}) {
    if (get().phase !== 'idle' && get().phase !== 'ended' && get().phase !== 'failed') return;
    set({ phase: 'requesting', error: null, chrome: true, chromePokeAt: Date.now() });

    const sessionUrl = deps.sessionUrl !== undefined ? deps.sessionUrl : PERSONA_ENV.sessionUrl;
    const clock = deps.clock ?? createMediaClock();
    const timeline = deps.timeline ?? createAudioTimeline(clock);
    const audio = deps.audio ?? createPersonaAudio({ timeline });
    const session = deps.session ?? defaultSession();

    set((s) => ({
      caps: { ...s.caps, audioApi: audio.available, fishjam: session.available },
    }));

    if (!session.available || (!sessionUrl && !session.ticket)) {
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
      set({ phase: 'failed', error: e instanceof Error ? e.message : 'session request failed' });
      return;
    }

    set({ phase: 'joining' });
    const speech = createSpeechAnimator({ expressionCount: 68, channels: GNM68_MOUTH });
    const animator = createFixtureAnimator();
    rt = { session, control: null, audio, timeline, speech, animator, clock, starvingSince: null };

    const ok = await session.join(ticket, {
      peerJoined: () => {
        set({ ai: 'listening' });
        if (get().phase !== 'connected') set({ phase: 'connected' });
      },
      peerLeft: () => set({ ai: 'offline' }),
      remoteTrack: () => {},
      dropped: (reason) => {
        set({ phase: 'reconnecting', error: `Connection dropped: ${reason}` });
      },
    });
    if (!ok) {
      rt = null;
      set({ phase: 'failed', error: 'could not join the Fishjam room' });
      return;
    }
    set((s) => ({ phase: 'connected', ai: s.ai === 'offline' ? 'idle' : s.ai }));

    if (ticket.control && rt) {
      const handlers = {
        onPcm: (bytes: ArrayBuffer) => {
          audio.pushPcm(bytes, PERSONA_PCM_RATE);
          // `at` is media time — the play-head position where this chunk
          // ends (pushPcm already queued it into the timeline). Stamping
          // with wall/session time would leave the feedGap gate comparing
          // different epochs.
          speech.feed(
            int16ToFloat(bytes),
            PERSONA_PCM_RATE,
            timeline.position() + timeline.buffered()
          );
        },
        onMessage: (msg: { type: string; [k: string]: unknown }) => {
          if (msg.type === 'interrupt') get().interrupt();
          else if (msg.type === 'ai' && typeof msg.state === 'string')
            set({ ai: msg.state as AiPresence });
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
    rt = null;
    set({
      phase: 'ended',
      ai: 'offline',
      remoteSpeaking: false,
      remoteAsset: 'missing',
      remoteAssetDetail: null,
    });
    if (!was) return;
    was.control?.close();
    was.audio.dispose();
    was.animator.dispose();
    await was.session.leave();
  },

  interrupt() {
    if (!rt) return;
    rt.control?.send({ type: 'interrupt' });
    rt.audio.interrupt();
    rt.speech.reset();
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
    driveGaussianPersonas(get(), rt?.speech ?? null, rt?.timeline ?? null);
    if (!rt) return;
    const { speech, animator, timeline, audio } = rt;
    const pose = headBus.pose;
    if (pose) audio.setListener(pose.position, pose.forward, pose.up);
    audio.setEmitter(mouthPosition(callSeats(get().persona).remote));
    const frame: PersonaFrame = {
      seconds: timeline.position(),
      // Speech fills every channel; the remote persona's hands are
      // semantic/procedural — the user's hand tracking drives HER view,
      // never the remote persona's body.
      expression: Array.from(speech.sample(timeline.position())),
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
    // A starved play head clamps position() — env can't decay through
    // sample() alone (dt=0), so the jaw would hold its last shape through
    // silence. Reset only after starvation outlasts the feed gap, so
    // inter-chunk jitter doesn't chop the envelope mid-word.
    if (timeline.starving()) {
      const since = rt.starvingSince ?? rt.clock.now();
      rt.starvingSince = since;
      if (rt.clock.now() - since > 0.25 && speech.energy() > 0) {
        speech.reset();
        rt.starvingSince = null;
      }
    } else {
      rt.starvingSince = null;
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

/** GNM68 channels the speech mouth writes; blinks are left to idle motion. */
const SPEECH_MOUTH_CHANNELS: readonly number[] = [
  GNM68_MOUTH.jaw,
  GNM68_MOUTH.spread,
  GNM68_MOUTH.pucker,
  GNM68_MOUTH.upperLip,
  GNM68_MOUTH.lowerLip,
]
  .flatMap((refs) => (refs === undefined ? [] : Array.isArray(refs) ? refs : [refs]))
  .map((ref) => (typeof ref === 'number' ? ref : ref.index));

/** Monotonic seconds for the drivers, which reject time that runs backwards. */
const driverSeconds = (): number => performance.now() / 1000;

/**
 * Feeds both GaussianExpo personas one frame. They sit in the call's two
 * seats around the group centre `state.persona` and look at each other. The
 * remote persona takes the speech mouth (head-v4 rigs only, whose channels
 * it was tuned on) and follows the AI's state. The self persona takes the
 * user's tracked hands. Anything not supplied is driven by the driver's idle
 * motion.
 */
/**
 * Each persona's untracked hand gestures, made when its hands first move.
 * Runtime objects, like `rt`, not state: they change every frame.
 */
const gestures = new Map<PersonaId, HandGestures>();

function gesturesOf(id: PersonaId, rig: HandRigJoints, seed: number): HandGestures {
  let g = gestures.get(id);
  if (!g) {
    g = createHandGestures(rig, seed);
    gestures.set(id, g);
  }
  return g;
}

function driveGaussianPersonas(
  state: PersonaCallState,
  speech: SpeechAnimator | null,
  timeline: AudioTimeline | null
): void {
  const timeSeconds = driverSeconds();
  // An unplaced persona is not drawn: both wait until the loader is gone.
  const revealed = useShowcase.getState().ready;
  const seats = callSeats(state.persona);
  const remote = gaussianPersona('remote');
  if (remote) {
    if (revealed) remote.place(seats.remote);
    const count = remote.avatar.rig.expressionCount;
    remote.driver.update({
      timeSeconds,
      face:
        speech && timeline && count === 68
          ? mouthFace(speech.sample(timeline.position()), SPEECH_MOUTH_CHANNELS, count)
          : undefined,
      conversation: conversationOf(state.ai, state.remoteSpeaking),
      lookDirection: lookDirectionTo(seats.remote, seats.self.position),
    });
    if (revealed && remote.handRig) {
      // Nobody tracks the remote persona's hands: they gesture as it talks.
      const { right, left } = gesturesOf('remote', remote.handRig, 1).sample({
        t: timeSeconds,
        speaking: state.remoteSpeaking,
        energy: speech?.energy() ?? 0,
      });
      remote.poseHands(seats.remote, right, left);
    }
  }
  const self = gaussianPersona('self');
  if (self) {
    if (revealed) self.place(seats.self);
    const selfCount = self.avatar.rig.expressionCount;
    const userSpeaking = isSpeaking(selfSpeech);
    self.driver.update({
      timeSeconds,
      face:
        selfCount === 68
          ? mouthFace(selfSpeech.sample(timeSeconds), SPEECH_MOUTH_CHANNELS, selfCount)
          : undefined,
      // No `hands`: this driver has no handBindings, so it refuses tracked
      // hands. The splat pass poses them instead, in poseHands below.
      conversation: userSpeaking ? 'speaking' : state.remoteSpeaking ? 'listening' : undefined,
      lookDirection: lookDirectionTo(seats.self, seats.remote.position),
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
      const tracked = (side: 'right' | 'left') => {
        const frame = handBus[side];
        return frame && head
          ? trackedHandPose(self.handRig as HandRigJoints, frame, head, side)
          : null;
      };
      self.poseHands(
        seats.self,
        tracked('right') ?? gestured.right,
        tracked('left') ?? gestured.left
      );
    }
  }
}

/** Mouth-emitter world position for the audio graph — call on placement change. */
export const emitterOf = mouthPosition;

/** Test seam: swap in a fixture session without going through the backend. */
export function fixtureSession() {
  return createFixtureSession();
}
