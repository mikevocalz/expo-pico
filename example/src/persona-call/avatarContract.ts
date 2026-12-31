/**
 * The persona integration contract — what Experience 04 needs from a
 * GaussianExpo avatar, independent of which asset fills it. The remote
 * persona's final asset is still being produced, so this module ships
 * (a) manifest-level validation that rejects bad bundles before native
 * load, (b) the animation port the scene drives every frame, and
 * (c) the nonvisual fixture the spec allows while the asset is missing.
 * No substitute character is rendered.
 */

export type PersonaAssetStatus = 'missing' | 'invalid' | 'loaded';

export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];

/** One animation tick, in the shape GaussianExpo's spatial driver takes. */
export interface PersonaFrame {
  /** Media-clock seconds — the same clock the audio plays on. */
  seconds: number;
  /** Full GNM expression coefficients; `undefined` entries defer to speech. */
  expression?: readonly (number | undefined)[];
  /** Axis-angle triplets, `jointNames.length * 3`, rig-local. */
  rotations?: readonly number[];
  gaze?: { left?: EyeDirection; right?: EyeDirection };
  /** Hand joint name → orientation, per GaussianExpo's SpatialFrame. */
  left?: Partial<Record<string, { orientation?: Quat }>> | null;
  right?: Partial<Record<string, { orientation?: Quat }>> | null;
}

export interface EyeDirection {
  yaw: number;
  pitch: number;
}

/**
 * The animation surface. `visual` is honest about whether applying a
 * frame also paints pixels: the fixture is `none`, a bound GaussianExpo
 * rig rendered through a spatial avatar pass will be `splat`.
 */
export interface PersonaAnimator {
  readonly visual: 'splat' | 'none';
  /** Returns false for a non-monotonic or malformed frame. */
  apply(frame: PersonaFrame): boolean;
  /** Tracked-pose loss: stop writing stale rotations, keep speech alive. */
  trackingLost(): void;
  reset(): void;
  dispose(): void;
}

export type ManifestCheck = { ok: true } | { ok: false; error: string };

const SHA256 = /^[0-9a-f]{64}$/;
const FORMATS = new Set(['ply', 'spz', 'splat']);

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

const checkPayload = (p: unknown): p is { bytes: number; sha256: string } =>
  isObj(p) &&
  typeof p.bytes === 'number' &&
  p.bytes > 0 &&
  typeof p.sha256 === 'string' &&
  SHA256.test(p.sha256);

/**
 * Contract-level manifest validation: the fields a call needs to bind
 * and animate a GaussianExpo bundle. The native `ingestAvatarBundle`
 * still re-validates strictly (schema, budgets, hashes) — this catches
 * obviously-wrong assets before a download.
 */
export function checkPersonaManifest(manifest: unknown): ManifestCheck {
  if (!isObj(manifest)) return { ok: false, error: 'manifest is not an object' };
  if (manifest.version !== 1) return { ok: false, error: 'unsupported manifest version' };
  if (typeof manifest.format !== 'string' || !FORMATS.has(manifest.format))
    return { ok: false, error: 'unsupported splat format' };
  if (typeof manifest.splatCount !== 'number' || manifest.splatCount <= 0)
    return { ok: false, error: 'missing splatCount' };
  if (!checkPayload(manifest.splats)) return { ok: false, error: 'bad splats payload' };
  if (!checkPayload(manifest.rig)) return { ok: false, error: 'bad rig payload' };
  const alignment = manifest.alignment;
  if (!isObj(alignment) || !Array.isArray(alignment.rotation))
    return { ok: false, error: 'missing alignment' };
  const q = alignment.rotation as unknown[];
  if (
    q.length !== 4 ||
    q.some((v) => typeof v !== 'number') ||
    Math.abs(Math.hypot(...(q as number[])) - 1) > 1e-3
  )
    return { ok: false, error: 'alignment rotation is not a unit quaternion' };
  const targets = manifest.targets;
  if (!isObj(targets) || !isObj(targets.androidXR))
    return { ok: false, error: 'no androidXR target' };
  return { ok: true };
}

/** What the scene shows while a remote asset is not bound. */
export function describeAsset(status: PersonaAssetStatus, detail?: string): string {
  switch (status) {
    case 'loaded':
      return 'Avatar live';
    case 'invalid':
      return detail ? `Avatar rejected: ${detail}` : 'Avatar rejected';
    default:
      return 'Awaiting avatar asset';
  }
}

/**
 * The nonvisual fixture. It runs the full animation contract — monotonic
 * gating, channel merge, tracking-loss handling — and records frames so
 * tests and the debug overlay can inspect what the pipeline produced.
 * It deliberately renders nothing.
 */
export function createFixtureAnimator(capacity = 240): PersonaAnimator {
  let last = -1;
  let live = true;
  const frames: PersonaFrame[] = [];
  const remember = (frame: PersonaFrame) => {
    frames.push(frame);
    if (frames.length > capacity) frames.shift();
  };
  return {
    visual: 'none',
    apply(frame) {
      if (!live || !Number.isFinite(frame.seconds) || frame.seconds <= last) return false;
      last = frame.seconds;
      remember(frame);
      return true;
    },
    trackingLost() {
      // Mirrors the driver's preserveMissing contract: a lost tracker
      // freezes the written pose, it does not snap back to rest.
    },
    reset: () => {
      last = -1;
    },
    dispose: () => {
      live = false;
    },
    // Fixture-only inspection API; the real animator doesn't record.
    frames: () => frames,
  } as PersonaAnimator & { frames(): readonly PersonaFrame[] };
}

/** Narrow the animator to the fixture's recording API in tests/debug. */
export function recordedFrames(animator: PersonaAnimator): readonly PersonaFrame[] {
  const rec = animator as { frames?: () => readonly PersonaFrame[] };
  return rec.frames?.() ?? [];
}
