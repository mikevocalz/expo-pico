import ExpoPicoModule from './ExpoPicoModule';
import { buildXrMode } from './eyeTrackingPermission';
import { ensureHandTrackingPermission } from './picoTrackingPermissions';
import type {
  PicoCapabilityName,
  PicoCapabilitySnapshotEntry,
  PicoDeclaredCapabilities,
  PicoFoveationLevel,
  PicoHighRateSensor,
} from './types';

/**
 * Unified capability runtime surface.
 *
 * Every method here performs a real native call. A capability the plugin can
 * declare but that has no method below (eye, face and body tracking, boundary,
 * scene understanding, scene mesh, motion trackers, spatial audio) is a
 * manifest declaration only: `isAvailable()` resolves `false` for it.
 *
 * The XR calls go to the Viro renderer and reject with a message that starts
 * with `SERVICE_UNAVAILABLE:` outside the immersive scene and `NOT_SUPPORTED:`
 * on a renderer build without the call, so gate them on `isAvailable()`:
 *
 *   if (await capabilities.isAvailable('handTracking')) {
 *     await capabilities.hand.enable();
 *   }
 *
 * Grouped by domain:
 *   - capabilities.getDeclared()  plain mirror of the prebuild flags
 *   - capabilities.getSnapshot()  full snapshot of all capabilities
 *   - capabilities.isAvailable()  single-shot query for one capability
 *   - capabilities.display        declared refresh rates, foveation, passthrough
 *   - capabilities.hand           hand tracking on and off
 *   - capabilities.controllers    controller haptics
 *   - capabilities.sensors        high-rate IMU sensors
 */

// ─── Build-time declared capability mirror ────────────────────────────

/**
 * Plain mirror of what the prebuild plugin declared. Reads a BuildConfig
 * constant — cheap and synchronous. Useful for gating UI without waiting
 * for a native async call.
 */
export function getDeclaredCapabilities(): PicoDeclaredCapabilities {
  return (
    ExpoPicoModule.declaredCapabilities ?? {
      handTracking: false,
      passthrough: false,
      sceneUnderstanding: false,
      eyeTracking: false,
      faceTracking: false,
      bodyTracking: false,
      spatialAudio: false,
      foveatedRendering: false,
      highSamplingRateSensors: false,
      boundary: false,
      sceneMesh: false,
      picoSenseController: false,
      motionTracker: false,
      controllerHaptics: false,
      openXrLoader: false,
      ndkAbiFilters: false,
      developerTools: false,
      entitlementCheck: false,
    }
  );
}

/** Refresh rates (Hz) declared at prebuild time. Empty when none. */
export function getDeclaredRefreshRates(): number[] {
  return ExpoPicoModule.declaredRefreshRates ?? [];
}

/** PICO device codenames declared in `targetDevices`. Empty when unconstrained. */
export function getDeclaredTargetDevices(): string[] {
  return ExpoPicoModule.declaredTargetDevices ?? [];
}

// ─── Snapshot ────────────────────────────────────────────────────────

/**
 * Full capability snapshot (declared × systemFeature × sdk). `fullyAvailable`
 * also requires that this package implements the capability.
 * Preferred entry point for a diagnostics panel.
 */
export async function getCapabilitySnapshot(): Promise<PicoCapabilitySnapshotEntry[]> {
  return (await ExpoPicoModule.getCapabilitySnapshot()) ?? [];
}

/**
 * Single-capability availability check. Returns `true` when this
 * package implements it, it was declared, the device supports it, and the SDK
 * class resolves; `false` when any of those is missing; `null` when the capability name is unknown.
 */
export async function isCapabilityAvailable(name: PicoCapabilityName): Promise<boolean | null> {
  return ExpoPicoModule.isCapabilityAvailable(name);
}

// ─── Display (refresh rate, foveation, passthrough) ─────────────────

export const display = {
  /**
   * The refresh rates the app declared with the plugin's `refreshRates`
   * option. Null when it declared none. This does not ask the headset.
   */
  async getSupportedRefreshRates(): Promise<number[] | null> {
    return ExpoPicoModule.getSupportedRefreshRates();
  },
  /**
   * Set the fixed-foveation level. True once the Viro renderer took the
   * request; the renderer has no getter for the level in effect.
   *
   * Rejects with `NOT_SUPPORTED:` on the @reactvision/react-viro 3.6.0
   * renderer, whose view has no `setFoveationLevel`. The mikevocalz/virocore
   * fork has it.
   */
  async setFoveationLevel(level: PicoFoveationLevel): Promise<boolean> {
    return ExpoPicoModule.setFoveationLevel(level);
  },
  /**
   * Enable or disable passthrough. True once the Viro renderer took the
   * request; the renderer does not report whether the headset composited it.
   * Rejects with a `SERVICE_UNAVAILABLE:` message outside the immersive scene.
   */
  async setPassthroughEnabled(enabled: boolean): Promise<boolean> {
    return ExpoPicoModule.setPassthroughEnabled(enabled);
  },
  /**
   * The passthrough value this package last requested for the live immersive
   * view, not the composited state. Null when it has requested none, or when
   * the native library is absent. Rejects with a `SERVICE_UNAVAILABLE:`
   * message outside the immersive scene.
   */
  async isPassthroughActive(): Promise<boolean | null> {
    return ExpoPicoModule.isPassthroughActive();
  },
};

// ─── Hand tracking ──────────────────────────────────────────────────

export const hand = {
  /**
   * Turn on the Viro renderer's hand tracking. True once the renderer took the
   * request; it does not report whether the headset started tracking.
   *
   * On PICO builds, asks for `com.picovr.permission.HAND_TRACKING` first
   * (PICO Spatial SDK 6.2.8 made it a runtime grant). The dialog opens only
   * from the immersive activity; see `ensureHandTrackingPermission`.
   *
   * Joints are not delivered by this package. Read them from the
   * `onHandUpdate` prop of react-viro's `ViroXRSceneNavigator`.
   */
  async enable(): Promise<boolean> {
    await ensureHandTrackingPermission(buildXrMode());
    return ExpoPicoModule.enableHandTracking();
  },
  /** Turn the Viro renderer's hand tracking off. */
  async disable(): Promise<boolean> {
    return ExpoPicoModule.disableHandTracking();
  },
};

// ─── Controller haptics ─────────────────────────────────────────────

export const controllers = {
  /**
   * Fire a haptic pulse on one controller. `amplitude` is clamped to 0..1,
   * `durationMs` must be above 0. True once the Viro renderer took the pulse.
   *
   * Rejects with a message that starts with `SERVICE_UNAVAILABLE:` outside the
   * immersive scene, `NOT_SUPPORTED:` when the renderer build has no
   * `ViroViewOpenXR.triggerHaptic` (the @reactvision/react-viro 3.6.0 renderer
   * does not), and `INVALID_ARGUMENT:` for a bad duration.
   */
  async triggerHaptic(
    side: 'left' | 'right',
    amplitude: number,
    durationMs: number
  ): Promise<boolean> {
    return ExpoPicoModule.triggerHaptic(side, amplitude, durationMs);
  },
};

// ─── Sensors ────────────────────────────────────────────────────────

export const sensors = {
  /**
   * IMU sensor rate report. Reflects actual device capability; won't
   * exceed 200Hz on devices where HIGH_SAMPLING_RATE_SENSORS is not
   * honored even with the permission granted.
   */
  async getHighRate(): Promise<PicoHighRateSensor[]> {
    return (await ExpoPicoModule.getHighRateSensors()) ?? [];
  },
};

// ─── Umbrella export for consumer discoverability ───────────────────

export const capabilities = {
  getDeclared: getDeclaredCapabilities,
  getDeclaredRefreshRates,
  getDeclaredTargetDevices,
  getSnapshot: getCapabilitySnapshot,
  isAvailable: isCapabilityAvailable,
  display,
  hand,
  controllers,
  sensors,
};
