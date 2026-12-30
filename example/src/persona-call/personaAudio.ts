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

import type { AudioTimeline } from './mediaClock';
import type { Vec3 } from './layout';

type AudioDriver = { AudioContext: any };

let driverCache: AudioDriver | null | undefined;
function driver(): AudioDriver | null {
  if (driverCache !== undefined) return driverCache;
  try {
    // eslint-disable-next-line no-eval -- optional dep, see callTransport
    const mod = (eval('require') as (id: string) => any)('react-native-audio-api');
    driverCache = { AudioContext: mod.AudioContext };
  } catch {
    driverCache = null;
  }
  return driverCache;
}

export interface PersonaAudio {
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
  let panner: any | null = null;
  let cursor = 0; // ctx-time the next chunk starts at
  const live: any[] = [];

  const ensureGraph = (): boolean => {
    if (ctx) return true;
    const d = load();
    if (!d?.AudioContext) return false;
    ctx = new d.AudioContext();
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

  const schedule = (bytes: ArrayBuffer, inputRate: number): void => {
    if (!ensureGraph()) return;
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
    live.push(source);
    cursor = at + buffer.duration;
    timeline.feed(buffer.duration);
  };

  return {
    get available() {
      return ensureGraph();
    },

    pushPcm: (bytes, inputRate) => schedule(bytes, inputRate),

    setEmitter(position) {
      if (!ensureGraph()) return;
      const t = ctx.currentTime;
      aim(panner.positionX, position[0], t);
      aim(panner.positionY, position[1], t);
      aim(panner.positionZ, position[2], t);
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
      // Under the 200 ms interruption target: sources stop on this frame,
      // the backlog is dropped and the next chunk starts a fresh cursor.
      for (const s of live) {
        try {
          s.stop?.();
          s.disconnect?.();
        } catch {
          // already ended
        }
      }
      live.length = 0;
      timeline.interrupt();
      if (ctx) cursor = ctx.currentTime + lead;
    },

    position: () => timeline.position(),

    dispose() {
      for (const s of live) {
        try {
          s.stop?.();
        } catch {
          // ended
        }
      }
      live.length = 0;
      panner?.disconnect?.();
      void ctx?.close?.();
      ctx = null;
      panner = null;
    },
  };
}
