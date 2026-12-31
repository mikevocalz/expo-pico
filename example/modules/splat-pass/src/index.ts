/**
 * @viro-external/splat-pass — public API.
 *
 * Two-call registrar surface for the native VROSplatRenderPass injected
 * into VROChoreographer via setCustomPostOpaquePass(). The native side
 * owns the lifecycle; this module is just the typed bridge + a Zustand
 * mirror for introspection.
 *
 * Consumers compose this into their own component (e.g.
 * `@viro-external/core/splat/ViroGaussianSplat.tsx`) — there is no
 * Provider, no useEffect lifecycle dance. The native pass is removed
 * from the Choreographer when `release()` is called.
 */

import { createSplatHandle } from './lifecycle';
import { validateSplatOptions } from './validate';
import defaults from '../config/defaults.json';
import {
  getNativeSplatPass,
  isNativeSplatPassAvailable,
  fallbackDeviceProfile,
} from './NativeSplatPass';
import { useSplatPassStore } from './store';
import type { SplatPassHandle, SplatPassOpts } from './types';

export type {
  DeviceProfile,
  SplatPassHandle,
  SplatPassMetrics,
  SplatPassOpts,
  SplatQuality,
  SplatSource,
  SplatSourceFormat,
} from './types';

export { isNativeSplatPassAvailable, fallbackDeviceProfile } from './NativeSplatPass';

export {
  useSplatPassStore,
  useSplatPass,
  useSplatPassAvailable,
  useSplatPassDeviceProfile,
} from './store';

// A release via id and a concurrent component cleanup must share a detach.
const registrations = new Map<string, SplatPassHandle>();

class SplatPassNotAvailableError extends Error {
  constructor() {
    super(
      '@viro-external/splat-pass: native module ViroSplatPass not registered. ' +
        'This build does not include the splat render pass. ' +
        'See README.md for AAR drop-in instructions.'
    );
    this.name = 'SplatPassNotAvailableError';
  }
}

/**
 * Register a splat pass against the active VROChoreographer. Returns a
 * handle whose `release()` detaches the pass and frees native resources.
 *
 * Async because the native side may need to fetch and decode the source
 * URI before the pass is live. Resolves when native registration completes. This is not a
 * first-render acknowledgement.
 *
 * Throws SplatPassNotAvailableError if the native module is absent.
 */
export async function registerSplatPass(opts: SplatPassOpts): Promise<SplatPassHandle> {
  validateSplatOptions(opts);
  const native = getNativeSplatPass();
  if (!native?.isAvailable()) throw new SplatPassNotAvailableError();

  const maxSplats =
    opts.quality?.maxSplats ||
    useSplatPassStore.getState().deviceProfile.maxSplats ||
    defaults.maxSplatsDefault;

  const id = await native.registerPass(opts.sceneNavTag, {
    uri: opts.source.uri,
    format: opts.source.format,
    maxSplats,
    priority: opts.priority ?? 0,
    has4D: false,
  });

  const handle = createSplatHandle(
    id,
    () => native.splatCount(id),
    () => native.unregisterPass(id),
    () => {
      registrations.delete(id);
      useSplatPassStore.getState().untrackPass(id);
    }
  );
  registrations.set(id, handle);
  useSplatPassStore.getState().trackPass({
    id,
    uri: opts.source.uri,
    priority: opts.priority ?? 0,
  });
  return handle;
}

/** Where a GaussianExpo-fed pass stands in the world. */
export interface SplatPlacement {
  position: [number, number, number];
  /** Quaternion x, y, z, w. */
  rotation: [number, number, number, number];
  /** Uniform scale. */
  scale: number;
}

/** True when this build can draw GaussianExpo scenes through the pass. */
export function isGaussianSplatPassAvailable(): boolean {
  const native = getNativeSplatPass();
  return (
    !!native?.isAvailable() && !!native.registerGaussianPass && !!native.isGaussianAvailable?.()
  );
}

/**
 * Register a pass drawn from a GaussianExpo scene. Every frame the pass takes
 * the scene's posed splats (moved by the avatar's driver) on the render
 * thread; nothing passes through JavaScript per frame.
 *
 * Throws SplatPassNotAvailableError when the build lacks the pass or
 * GaussianExpo's splat API.
 */
export async function registerGaussianSplatPass(opts: {
  sceneNavTag: number;
  sceneId: number;
  priority?: number;
  /** Room past the head for splats bound later, such as `bindSplatHands`. */
  reserveSplats?: number;
}): Promise<SplatPassHandle> {
  const native = getNativeSplatPass();
  if (!native?.registerGaussianPass || !isGaussianSplatPassAvailable()) {
    throw new SplatPassNotAvailableError();
  }
  const priority = opts.priority ?? 0;
  const id = await native.registerGaussianPass(opts.sceneNavTag, opts.sceneId, {
    priority,
    reserveSplats: opts.reserveSplats ?? 0,
  });
  const handle = createSplatHandle(
    id,
    () => native.splatCount(id),
    () => native.unregisterPass(id),
    () => {
      registrations.delete(id);
      useSplatPassStore.getState().untrackPass(id);
    }
  );
  registrations.set(id, handle);
  useSplatPassStore
    .getState()
    .trackPass({ id, uri: `gaussianexpo:scene/${opts.sceneId}`, priority });
  return handle;
}

/**
 * Drive a file-sourced pass's SPD1 deform from a GaussianExpo scene's solved
 * expression weights, natively each frame. Returns false on builds without it.
 */
export async function feedSplatExpression(id: string, sceneId: number): Promise<boolean> {
  const native = getNativeSplatPass();
  if (!native?.feedExpression) return false;
  await native.feedExpression(id, sceneId);
  return true;
}

/** Place a GaussianExpo-fed pass. False when the pass has no GaussianExpo feed. */
export function setSplatPlacement(id: string, placement: SplatPlacement): boolean {
  const native = getNativeSplatPass();
  if (!native?.setPlacement) return false;
  return native.setPlacement(id, [...placement.position, ...placement.rotation, placement.scale]);
}

/**
 * Readies Viro's OpenXR render thread for a texture still uploading when it
 * is first drawn, such as a large 360 background, which otherwise crashes it:
 * Viro creates its placeholder textures on another thread. Call inside the XR
 * scene before mounting such a texture. False on builds without the pass.
 */
export function prepareSplatRenderThread(): boolean {
  const native = getNativeSplatPass();
  return native?.prepareRenderThread?.() ?? false;
}

/**
 * Floats in one `setSplatHandPose` pose: persona-to-world 3x4, then the
 * right hand and the left, each opacity, hand-to-persona 3x4, hand rotation
 * 3x3, forearm rotation 3x3 and 20 bones of rotation 3x3 plus offset (mm).
 * Matrices are row-major.
 */
export const HAND_POSE_FLOATS = 12 + 3 + 2 * (1 + 12 + 9 + 9 + 20 * 12);

/**
 * Bind a hand rig to a GaussianExpo pass registered with enough
 * `reserveSplats`. Returns false on builds without hands; rejects when the
 * native side refuses the rig.
 */
export async function bindSplatHands(id: string, uri: string): Promise<boolean> {
  const native = getNativeSplatPass();
  if (!native?.bindHands) return false;
  await native.bindHands(id, uri);
  return true;
}

/** Pose a pass's hands. False when the pass has no hands or the pose is malformed. */
export function setSplatHandPose(id: string, pose: ArrayLike<number>): boolean {
  const native = getNativeSplatPass();
  if (!native?.setHandPose || pose.length !== HAND_POSE_FLOATS) return false;
  return native.setHandPose(id, Array.from(pose));
}

/**
 * Bind an SPD1 deform basis to a live pass. Returns false on builds
 * whose native module predates the deform surface — the splat stays
 * static rather than crashing.
 */
export async function bindSplatBasis(id: string, uri: string): Promise<boolean> {
  const native = getNativeSplatPass();
  if (!native?.bindBasis) return false;
  await native.bindBasis(id, uri);
  return true;
}

/**
 * Push one frame of expression coefficients to a live pass. Cheap enough
 * for per-frame use while a persona speaks. Returns false on pre-deform
 * builds.
 */
export function setSplatExpression(id: string, coeffs: number[] | Float32Array): boolean {
  const native = getNativeSplatPass();
  if (!native?.setExpression) return false;
  native.setExpression(id, coeffs);
  return true;
}

/**
 * True once a worker-sorted draw order is resident on the GPU — the
 * pass draws correctly ordered splats. `null` on pre-sort-gate builds:
 * callers should treat null as "unknown", not "unsorted".
 */
export function splatPassSorted(id: string): boolean | null {
  const native = getNativeSplatPass();
  if (!native?.isSplatSorted) return null;
  return native.isSplatSorted(id);
}

/**
 * Detach a previously registered pass. Idempotent. Use this when you
 * already have the id (e.g. from a Zustand selector) and not a handle.
 */
export async function unregisterSplatPass(id: string): Promise<void> {
  const handle = registrations.get(id);
  if (handle) return handle.release();
  const native = getNativeSplatPass();
  if (!native) return;
  await native.unregisterPass(id);
  useSplatPassStore.getState().untrackPass(id);
}
