/**
 * Persona voice path: relay PCM in, spatialized audio out. Sources are
 * scheduled back-to-back on the audio context's clock — the same media
 * clock the lip sync samples — so speech and face stay within the drift
 * budget. The emitter is a PannerNode parked at the persona's mouth; the
 * listener follows the Viro camera pose, so turning your head or moving
 * the persona retunes the sound field.
 *
 * react-native-audio-api 1.0 has equal-power panning + distance models
 * (no HRTF flag); HRTF lands via ConvolverNode banks later. Everything
 * degrades honestly: no audio API → `available: false`, no spatial
 * playback, and the UI says so.
 */

import { AudioContext } from 'react-native-audio-api';

import type { AudioTimeline } from './mediaClock';
import type { Vec3 } from './layout';

type AudioDriver = { AudioContext: any };

let driverCache: AudioDriver | null | undefined;
function driver(): AudioDriver | null {
  if (driverCache === undefined) {
    driverCache = AudioContext ? { AudioContext } : null;
  }
  return driverCache;
}

/** One more person's voice in the same graph, placed at their own persona. */
export interface PeerVoice {
  pushPcm(bytes: ArrayBuffer, inputRate: number): void;
  setEmitter(position: Vec3): void;
  dispose(): void;
}

export interface PersonaAudio {
  /** Adds a voice of its own; null without an audio API. */
  addVoice?(timeline: AudioTimeline): PeerVoice | null;
  readonly available: boolean;
  /** Decoded int16 mono PCM at `inputRate` Hz. */
  pushPcm(bytes: ArrayBuffer, inputRate: number): void;
  /** Move the emitter; called when the persona is dragged. */
  setEmitter(position: Vec3): void;
  /** Head-tracked listener pose, smoothed at ~12 ms. */
  setListener(position: Vec3, forward: Vec3, up: Vec3): void;
  /** Barge-in: stop every scheduled source and drop the backlog. */
  interrupt(): void;
  /** Media seconds the play head is at — the lip-sync master. */
  position(): number;
  dispose(): void;
}

/** Seconds of one person's voice that may queue before playback catches up. */
const MAX_BACKLOG = 0.6;

/** Smooth a listener/emitter coordinate on the audio thread. */
function aim(param: any, value: number, when: number): void {
  if (param?.setTargetAtTime) param.setTargetAtTime(value, when, 0.012);
  else if (param && 'value' in param) param.value = value;
}

export function createPersonaAudio(opts: {
  timeline: AudioTimeline;
  /** Seconds of backlog before playout starts (jitter buffer). */
  leadTime?: number;
  driver?: () => AudioDriver | null;
}): PersonaAudio {
  const timeline = opts.timeline;
  const lead = opts.leadTime ?? 0.08;
  const load = opts.driver ?? driver;

  let ctx: any | null = null;

  const ensureContext = (): boolean => {
    if (ctx) return true;
    const d = load();
    if (!d?.AudioContext) return false;
    ctx = new d.AudioContext();
    return true;
  };

  /** One voice: its own panner, play cursor and jitter buffer. */
  const makeVoice = (line: AudioTimeline) => {
    let panner: any | null = null;
    let cursor = 0; // ctx-time the next chunk starts at
    let live: any[] = [];
    const ensurePanner = (): boolean => {
      if (panner) return true;
      if (!ensureContext()) return false;
      panner = ctx.createPanner();
      panner.panningModel = 'equalpower';
      panner.distanceModel = 'inverse';
      panner.refDistance = 0.8;
      panner.rolloffFactor = 0.85;
      panner.maxDistance = 16;
      panner.connect(ctx.destination);
      cursor = ctx.currentTime + lead;
      return true;
    };
    return {
      ready: ensurePanner,
      push(bytes: ArrayBuffer, inputRate: number): void {
        if (!ensurePanner()) return;
        const ints = new Int16Array(bytes);
        if (ints.length === 0) return;
        const floats = new Float32Array(ints.length);
        for (let i = 0; i < ints.length; i += 1) floats[i] = ints[i] / 32768;
        const buffer = ctx.createBuffer(1, floats.length, inputRate);
        if (buffer.copyToChannel) buffer.copyToChannel(floats, 0);
        else buffer.getChannelData(0).set(floats);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(panner);
        // Chunks chain on the audio clock; a gap in delivery shifts the next
        // start to now+lead instead of playing early — the jitter buffer.
        const at = Math.max(cursor, ctx.currentTime + lead);
        source.start(at);
        // A person talks for the whole call: let go of what has played.
        live = live.filter((s) => s.until > ctx.currentTime);
        live.push({ source, until: at + buffer.duration });
        cursor = at + buffer.duration;
        line.feed(buffer.duration);
      },
      /** How far playback has fallen behind what arrived, in seconds. */
      backlog: () => (ctx ? Math.max(0, cursor - ctx.currentTime) : 0),
      aim(position: Vec3): void {
        if (!ensurePanner()) return;
        const t = ctx.currentTime;
        aim(panner.positionX, position[0], t);
        aim(panner.positionY, position[1], t);
        aim(panner.positionZ, position[2], t);
      },
      stop(): void {
        for (const { source } of live) {
          try {
            source.stop?.();
            source.disconnect?.();
          } catch {
            // already ended
          }
        }
        live = [];
        if (ctx) cursor = ctx.currentTime + lead;
      },
      close(): void {
        panner?.disconnect?.();
        panner = null;
      },
    };
  };

  const main = makeVoice(timeline);
  const others = new Set<ReturnType<typeof makeVoice>>();

  return {
    get available() {
      return main.ready();
    },

    pushPcm: main.push,

    setEmitter: main.aim,

    addVoice(line) {
      const voice = makeVoice(line);
      if (!voice.ready()) return null;
      others.add(voice);
      return {
        pushPcm(bytes, inputRate) {
          // A live person is never worth hearing late: past this much backlog
          // (a stall that then bursts) jump back to now.
          if (voice.backlog() > MAX_BACKLOG) {
            voice.stop();
            line.interrupt();
          }
          voice.push(bytes, inputRate);
        },
        setEmitter: voice.aim,
        dispose() {
          others.delete(voice);
          voice.stop();
          voice.close();
        },
      };
    },

    setListener(position, forward, up) {
      if (!ctx) return;
      const l = ctx.listener;
      const t = ctx.currentTime;
      if (l?.positionX) {
        aim(l.positionX, position[0], t);
        aim(l.positionY, position[1], t);
        aim(l.positionZ, position[2], t);
        aim(l.forwardX, forward[0], t);
        aim(l.forwardY, forward[1], t);
        aim(l.forwardZ, forward[2], t);
        aim(l.upX, up[0], t);
        aim(l.upY, up[1], t);
        aim(l.upZ, up[2], t);
      } else if (l?.setPosition) {
        l.setPosition(...position);
        l.setOrientation?.(...forward, ...up);
      }
    },

    interrupt() {
      // Under the 200 ms interruption target: the persona's sources stop on
      // this frame and its backlog is dropped. Other people keep talking.
      main.stop();
      timeline.interrupt();
    },

    position: () => timeline.position(),

    dispose() {
      for (const voice of [main, ...others]) {
        voice.stop();
        voice.close();
      }
      others.clear();
      void ctx?.close?.();
      ctx = null;
    },
  };
}
