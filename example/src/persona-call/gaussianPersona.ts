/**
 * A persona that GaussianExpo animates: one verified Avatar Bundle v1, its
 * native driver, and the splat pass that draws it.
 *
 * Every frame the store hands the driver what is known — tracked hands, the
 * audio-derived mouth, where to look, whether she is speaking — and leaves
 * the rest untracked, so GaussianExpo's idle motion fills it: blinks,
 * saccades, breathing, sway, head drift and beat gestures while speaking.
 *
 * The pass reads the driver's result natively on the render thread, so no
 * splat data crosses JavaScript per frame. Two ways to draw:
 *   - `splats`: the pass draws the scene's posed splats, placed in the world.
 *   - `expression`: a file-sourced pass with an SPD1 deform basis draws the
 *     persona and takes only the driver's 68 face weights.
 */

import type {
  Avatar,
  AvatarDriver,
  ConversationState,
  EyeDirection,
  FaceSample,
  HandSample,
  XrHandJoint,
} from 'gaussianexpo';
import {
  bindSplatHands,
  feedSplatExpression,
  isGaussianSplatPassAvailable,
  registerGaussianSplatPass,
  setSplatHandPose,
  setSplatPlacement,
  type SplatPassHandle,
  type SplatPlacement,
} from '@viro-external/splat-pass';

import {
  packHandPose,
  parseHandRigJoints,
  personaToWorld,
  type HandPose,
  type HandRigJoints,
} from './handRig';
import { PERSONA_SCALE, type PersonaPlacement, type RemoteId, type Vec3 } from './layout';
import type { HandFrame } from './tracking';

/** OpenXR joint order GaussianExpo's `HandSample` uses. */
export const XR_HAND_JOINTS: readonly XrHandJoint[] = [
  'palm',
  'wrist',
  'thumb-metacarpal',
  'thumb-proximal',
  'thumb-distal',
  'thumb-tip',
  'index-metacarpal',
  'index-proximal',
  'index-intermediate',
  'index-distal',
  'index-tip',
  'middle-metacarpal',
  'middle-proximal',
  'middle-intermediate',
  'middle-distal',
  'middle-tip',
  'ring-metacarpal',
  'ring-proximal',
  'ring-intermediate',
  'ring-distal',
  'ring-tip',
  'little-metacarpal',
  'little-proximal',
  'little-intermediate',
  'little-distal',
  'little-tip',
];

/** Viro's `ViroHandJoints` key for an OpenXR joint: `index-tip` → `indexTip`. */
const viroJointName = (joint: XrHandJoint): string =>
  joint.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

/**
 * A tracked Viro hand as GaussianExpo's `HandSample`. Joints Viro does not
 * report (the palm) or reports without an orientation are marked invalid,
 * so the driver falls back to the pose for them.
 */
export function handSample(frame: HandFrame | null): HandSample | undefined {
  if (!frame) return undefined;
  const orientations = new Float32Array(XR_HAND_JOINTS.length * 4);
  const valid = new Uint8Array(XR_HAND_JOINTS.length);
  let any = false;
  XR_HAND_JOINTS.forEach((joint, i) => {
    const q = frame.joints[viroJointName(joint)]?.orientation;
    if (!q) return;
    orientations.set(q, i * 4);
    valid[i] = 1;
    any = true;
  });
  return any ? { orientations: orientations.buffer, orientationValid: valid.buffer } : undefined;
}

/**
 * The audio-derived mouth as tracked face channels. Only `channels` are
 * marked tracked; every other channel stays untracked, so idle blinks and
 * resting expressions drive them.
 */
export function mouthFace(
  expression: readonly number[],
  channels: readonly number[],
  expressionCount: number
): FaceSample {
  const weights = new Float32Array(expressionCount);
  const tracked = new Uint8Array(expressionCount);
  for (const c of channels) {
    if (c < 0 || c >= expressionCount) continue;
    weights[c] = expression[c] ?? 0;
    tracked[c] = 1;
  }
  return { weights: weights.buffer, trackedChannels: tracked.buffer };
}

/** Distance from the top of a head to the eye line, in metres. */
export const EYE_BELOW_CROWN = 0.12;

/**
 * The persona's eye point in scene space, from its bounds: centred in X and
 * Z, `EYE_BELOW_CROWN` under the top. Scene space is +Y up and faces +Z.
 */
export function eyeAnchor(min: Vec3, max: Vec3): Vec3 {
  return [(min[0] + max[0]) / 2, max[1] - EYE_BELOW_CROWN, (min[2] + max[2]) / 2];
}

/**
 * The placement that puts the scene's `eye` point at `p.position`, turned
 * `p.yaw` degrees about +Y. Both spaces face +Z at yaw 0.
 */
export function splatPlacement(p: PersonaPlacement, eye: Vec3, scale = 1): SplatPlacement {
  const half = (p.yaw * Math.PI) / 360;
  const s = Math.sin(half);
  const c = Math.cos(half);
  // Rotating (x, z) by yaw about +Y: x' = x cos + z sin, z' = -x sin + z cos.
  const cos = Math.cos(2 * half);
  const sin = Math.sin(2 * half);
  const ex = eye[0] * scale;
  const ey = eye[1] * scale;
  const ez = eye[2] * scale;
  return {
    position: [
      p.position[0] - (ex * cos + ez * sin),
      p.position[1] - ey,
      p.position[2] - (-ex * sin + ez * cos),
    ],
    rotation: [0, s, 0, c],
    scale,
  };
}

/**
 * Where to look from `from` (facing `from.yaw`) to the world point `target`,
 * in the persona's local frame, clamped to a comfortable eye range.
 */
export function lookDirectionTo(from: PersonaPlacement, target: Vec3): EyeDirection {
  const dx = target[0] - from.position[0];
  const dy = target[1] - from.position[1];
  const dz = target[2] - from.position[2];
  const yaw = (from.yaw * Math.PI) / 180;
  const lx = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const lz = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  return {
    yawRadians: Math.max(-0.42, Math.min(0.42, Math.atan2(lx, lz))),
    pitchRadians: Math.max(-0.32, Math.min(0.32, Math.atan2(dy, Math.hypot(lx, lz)))),
  };
}

/** The call's state as GaussianExpo's conversation input. */
export function conversationOf(
  ai: 'offline' | 'idle' | 'listening' | 'thinking' | 'speaking',
  speaking: boolean
): ConversationState {
  if (speaking) return 'speaking';
  return ai === 'thinking' ? 'thinking' : 'listening';
}

/** Fetches a bundle's files next to its manifest; never outside that folder or host. */
export function bundleSource(manifestUrl: string, manifest: string, fetcher: typeof fetch = fetch) {
  const folder = /^(?:https?|file):\/\/[^/?#]*\/(?:[^?#]*\/)?/.exec(manifestUrl)?.[0];
  if (!folder) throw new Error(`manifest URL ${JSON.stringify(manifestUrl)} has no folder`);
  return {
    manifest,
    read: async (path: string, expectedBytes: number): Promise<ArrayBuffer> => {
      if (
        !/^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/.test(path) ||
        path.split('/').some((p) => /^\.+$/.test(p))
      ) {
        throw new Error(`bundle path ${JSON.stringify(path)} is not inside the bundle`);
      }
      const res = await fetcher(folder + path);
      if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
      const declared = Number(res.headers?.get('content-length'));
      if (Number.isFinite(declared) && declared > 0 && declared !== expectedBytes) {
        throw new Error(`${path}: ${declared} bytes, manifest says ${expectedBytes}`);
      }
      const bytes = await res.arrayBuffer();
      if (bytes.byteLength !== expectedBytes) {
        throw new Error(`${path}: ${bytes.byteLength} bytes, manifest says ${expectedBytes}`);
      }
      return bytes;
    },
  };
}

export type PersonaId = RemoteId | 'self';

export interface GaussianPersona {
  readonly id: PersonaId;
  readonly mode: 'splats' | 'expression';
  readonly avatar: Avatar;
  readonly driver: AvatarDriver;
  /** The pass drawing this persona; released with the persona. */
  readonly pass: SplatPassHandle;
  /** Moves a `splats` persona. A no-op in `expression` mode or when unchanged. */
  place(p: PersonaPlacement): void;
  /** The hand rig's joints when the persona has hands, else null. */
  readonly handRig: HandRigJoints | null;
  /** Poses the hands of a persona placed at `p`. A no-op without hands. */
  poseHands(p: PersonaPlacement, right: HandPose, left: HandPose): void;
  dispose(): Promise<void>;
}

const personas = new Map<PersonaId, GaussianPersona>();
const attaching = new Map<PersonaId, Promise<GaussianPersona>>();

export function gaussianPersona(id: PersonaId): GaussianPersona | null {
  return personas.get(id) ?? null;
}

/** Whether this build has GaussianExpo and a splat pass that can draw it. */
export function gaussianPersonaAvailable(): boolean {
  try {
    return isGaussianSplatPassAvailable() && typeof loadGaussianexpo().Avatar.load === 'function';
  } catch {
    return false;
  }
}

const loadGaussianexpo = (): typeof import('gaussianexpo') => require('gaussianexpo');

export interface AttachPersonaOptions {
  id: PersonaId;
  manifestUrl: string;
  sceneNavTag: number;
  /** Idle-motion seed; give each persona its own so they never blink together. */
  seed: number;
  /**
   * A file-sourced pass already drawing this persona with an SPD1 basis.
   * Given, the persona feeds it face weights instead of drawing splats.
   */
  deformPass?: SplatPassHandle;
  /**
   * hand-rig.bin for the persona's hands, with hand-rig.json beside it. Only
   * a persona whose splats this pass draws gets hands.
   */
  handsUrl?: string;
  fetcher?: typeof fetch;
}

/** hand-rig.json's joints, hand splat count and body splat count, for a hand-rig.bin URL. */
async function loadHandRigJoints(
  handsUrl: string,
  fetcher: typeof fetch
): Promise<{ joints: HandRigJoints; splats: number; bodySplats: number }> {
  const res = await fetcher(handsUrl.replace(/\.bin(\?|$)/, '.json$1'));
  if (!res.ok) throw new Error(`hand rig: HTTP ${res.status}`);
  const json = (await res.json()) as { splats?: unknown; bodySplats?: unknown };
  const splats = json.splats;
  if (typeof splats !== 'number' || !Number.isInteger(splats) || splats <= 0) {
    throw new Error('hand rig: splat count missing');
  }
  const bodySplats = json.bodySplats ?? 0;
  if (typeof bodySplats !== 'number' || !Number.isInteger(bodySplats) || bodySplats < 0) {
    throw new Error('hand rig: body splat count invalid');
  }
  return { joints: parseHandRigJoints(json), splats, bodySplats };
}

/**
 * Loads the bundle, starts its driver with idle motion, and draws it. Fails
 * (and frees what it made) when GaussianExpo or the pass refuses.
 */
export function attachGaussianPersona(opts: AttachPersonaOptions): Promise<GaussianPersona> {
  const existing = personas.get(opts.id);
  if (existing) return Promise.resolve(existing);
  const pending = attaching.get(opts.id);
  if (pending) return pending;
  const attempt = createGaussianPersona(opts).finally(() => attaching.delete(opts.id));
  attaching.set(opts.id, attempt);
  return attempt;
}

async function createGaussianPersona(opts: AttachPersonaOptions): Promise<GaussianPersona> {
  const fetcher = opts.fetcher ?? fetch;
  const res = await fetcher(opts.manifestUrl);
  if (!res.ok) throw new Error(`manifest: HTTP ${res.status}`);
  const { Avatar } = loadGaussianexpo();
  const avatar = await Avatar.load(bundleSource(opts.manifestUrl, await res.text(), fetcher), {
    target: 'androidXR',
  });

  let driver: AvatarDriver | null = null;
  let pass: SplatPassHandle | null = null;
  let handRig: HandRigJoints | null = null;
  try {
    driver = avatar.createDriver({ idle: { seed: opts.seed } });
    const mode = opts.deformPass ? 'expression' : 'splats';
    if (opts.deformPass) {
      if (!(await feedSplatExpression(opts.deformPass.id, avatar.scene.id))) {
        throw new Error('this splat pass build cannot take GaussianExpo expression weights');
      }
      pass = opts.deformPass;
    } else {
      const rig = opts.handsUrl
        ? await loadHandRigJoints(opts.handsUrl, fetcher).catch((e: unknown) => {
            console.warn(
              `[persona] ${opts.id} hands unavailable: ${e instanceof Error ? e.message : String(e)}`
            );
            return null;
          })
        : null;
      pass = await registerGaussianSplatPass({
        sceneNavTag: opts.sceneNavTag,
        sceneId: avatar.scene.id,
        // Both hands and the body, drawn after the head in the same sort.
        reserveSplats: rig ? 2 * rig.splats + rig.bodySplats : 0,
      });
      if (rig && opts.handsUrl) {
        try {
          if (await bindSplatHands(pass.id, opts.handsUrl)) handRig = rig.joints;
        } catch (e) {
          console.warn(
            `[persona] ${opts.id} hands refused: ${e instanceof Error ? e.message : String(e)}`
          );
        }
      }
    }
    const min = avatar.scene.min;
    const max = avatar.scene.max;
    const eye = eyeAnchor([min.x, min.y, min.z], [max.x, max.y, max.z]);
    const live = pass;
    const liveDriver = driver;
    const liveHands = handRig;
    const bodyOffset: Vec3 = [-eye[0], -eye[1], -eye[2]];
    let placed: string | null = null;
    const persona: GaussianPersona = {
      id: opts.id,
      mode,
      avatar,
      driver: liveDriver,
      pass: live,
      place(p) {
        if (mode !== 'splats') return;
        const key = `${p.position.join(',')},${p.yaw}`;
        if (key === placed) return;
        if (setSplatPlacement(live.id, splatPlacement(p, eye, PERSONA_SCALE))) placed = key;
      },
      handRig: liveHands,
      poseHands(p, right, left) {
        if (!liveHands) return;
        setSplatHandPose(
          live.id,
          packHandPose(liveHands, personaToWorld(p, PERSONA_SCALE), bodyOffset, right, left)
        );
      },
      async dispose() {
        personas.delete(opts.id);
        await live.release();
        liveDriver.dispose();
        avatar.dispose();
      },
    };
    personas.set(opts.id, persona);
    return persona;
  } catch (e) {
    if (pass && pass !== opts.deformPass) await pass.release();
    driver?.dispose();
    avatar.dispose();
    throw e;
  }
}

export async function detachGaussianPersonas(): Promise<void> {
  await Promise.all([...personas.values()].map((p) => p.dispose()));
}
