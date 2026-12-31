/**
 * Capability-detection seam for the native splat-pass module. Mirrors the
 * legacy `@viro-external/core/splat/NativeSplatRenderer.ts` pattern so the
 * combined capability probe can union them.
 *
 * The native module is registered by libviro_renderer.so on builds that
 * include this pass; absent on stock Viro builds. Honest errors only —
 * never fake a splat.
 */

import { NativeModules, Platform } from 'react-native';
import type { DeviceProfile, SplatPassMetrics } from './types';

export interface NativeSplatPassModule {
  /** True iff the native render pass is registered with VROChoreographer. */
  isAvailable(): boolean;

  /** Device profile id as the native side knows it. */
  deviceProfile(): string;

  /**
   * Register a new splat pass against the choreographer owned by the
   * Viro scene-navigator at `sceneNavTag`. Returns the native pass id.
   * Throws if the native module is absent or the tag is not a
   * `VRT3DSceneNavigator`.
   */
  registerPass(
    sceneNavTag: number,
    opts: {
      uri: string;
      format: string;
      maxSplats: number;
      priority: number;
      has4D: boolean;
    }
  ): Promise<string>;

  /** Detach and free. Idempotent. */
  unregisterPass(id: string): Promise<void>;

  /**
   * Bind an SPD1 expression-deform basis (URI fetch happens natively).
   * Absent on pre-deform builds — callers must feature-check.
   */
  bindBasis?(id: string, uri: string): Promise<void>;

  /**
   * One frame of expression coefficients, rig order, ≤256 floats.
   * No-op on pre-deform builds.
   */
  setExpression?(id: string, coeffs: number[] | Float32Array): void;

  /**
   * True once a worker-sorted draw order is resident on the GPU — the
   * pass draws correctly ordered splats. Absent on pre-sort-gate builds.
   */
  isSplatSorted?(id: string): boolean;

  /** True when GaussianExpo is loaded with a splat API this pass speaks. */
  isGaussianAvailable?(): boolean;

  /**
   * Register a pass drawn from a GaussianExpo scene (`GaussianScene.id`).
   * Every frame the pass takes the scene's posed splats natively.
   */
  registerGaussianPass?(
    sceneNavTag: number,
    sceneId: number,
    opts: { priority: number; reserveSplats?: number }
  ): Promise<string>;

  /**
   * Bind a hand rig (hand-rig.bin) to a GaussianExpo pass, drawn after its
   * head in the same sort. Rejects a malformed rig or too little reserved room.
   */
  bindHands?(id: string, uri: string): Promise<void>;

  /**
   * Queue Viro's render-thread placeholder textures, before mounting a large
   * texture such as a 360 background. Call inside an XR scene.
   */
  prepareRenderThread?(): boolean;

  /** One pose of both hands (HAND_POSE_FLOATS values). False when refused. */
  setHandPose?(id: string, pose: number[]): boolean;

  /** Drive a file-sourced pass's SPD1 deform from a GaussianExpo scene, natively. */
  feedExpression?(id: string, sceneId: number): Promise<void>;

  /**
   * Place a GaussianExpo pass: [x, y, z, qx, qy, qz, qw, scale].
   * False when the pass has no GaussianExpo feed.
   */
  setPlacement?(id: string, placement: number[]): boolean;

  /** Read the live splat count for a registered pass. */
  splatCount(id: string): number;

  /** Pull the rolling-average metrics for inspection / overlay. */
  metrics(id: string): SplatPassMetrics;

  /** Read the active device profile. */
  getDeviceProfile(): DeviceProfile;
}

const RAW = (NativeModules as Record<string, unknown>)['ViroSplatPass'];

export function getNativeSplatPass(): NativeSplatPassModule | null {
  if (!RAW) return null;
  const mod = RAW as Partial<NativeSplatPassModule>;
  if (typeof mod.isAvailable !== 'function') return null;
  if (typeof mod.registerPass !== 'function') return null;
  if (typeof mod.unregisterPass !== 'function') return null;
  return mod as NativeSplatPassModule;
}

export function isNativeSplatPassAvailable(): boolean {
  return getNativeSplatPass()?.isAvailable() ?? false;
}

/**
 * Best-effort device profile id without the native module. Used only as
 * a display fallback when consumers introspect before the native bridge
 * has loaded.
 */
export function fallbackDeviceProfile(): DeviceProfile {
  const baseline: DeviceProfile = {
    id: Platform.OS === 'ios' ? 'arkit' : 'unknown',
    maxSplats: 500_000,
    sortWorkgroupSize: 32,
    expectedFps: 60,
  };
  return baseline;
}
