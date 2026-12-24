import {
  guardService,
  invalidArgumentError,
  wrapNativeCall,
  resolveHybridObject,
  NULL_SUBSCRIPTION,
  type Subscription,
} from '@expo-pico/platform-service-common';

import { PicoSpatial, type SpatialBodyJoint } from './PicoSpatial.nitro';
import type {
  PicoSpaceState,
  PicoContainerType,
  SpatialCapabilities,
  WindowContainerConstraints,
  WindowContainerProperties,
  GazePose,
  BodyJoint,
  TrackingSupportState,
} from './types';
import { TrackingUnavailableError } from './TrackingUnavailableError';

export * from './types';
export * from './layout';
export * from './shell';
export * from './mainContent';
export { TrackingUnavailableError } from './TrackingUnavailableError';

import { layoutReadinessFromProbe, type PicoSpatialLayoutBridgeStatus } from './layout';

const PKG = '@expo-pico/spatial';

const NO_CAPABILITIES: SpatialCapabilities = {
  spatialSdkAvailable: false,
  spaceStates: false,
};

function native(): PicoSpatial | null {
  return resolveHybridObject('PicoSpatial', () => new PicoSpatial());
}

function subscribe(register: (h: PicoSpatial) => number): Subscription {
  const hybrid = native();
  if (!hybrid) return NULL_SUBSCRIPTION;
  const id = register(hybrid);
  return { remove: () => hybrid.removeListener(id) };
}

// ─── Space / container state ─────────────────────────────────────────────────

/**
 * The space the app is in right now. Reads the PICO Spatial SDK's
 * `ContextExt.getSelfSpaceState` on every call.
 *
 * `unknown` when the SDK reports it, when the Spatial SDK is not linked, on a
 * device that is not PICO OS 6, and without the native module.
 */
export function getSpaceState(): PicoSpaceState {
  const hybrid = native();
  if (!hybrid || typeof hybrid.getSpaceState !== 'function') return 'unknown';
  return hybrid.getSpaceState();
}

/**
 * Calls `cb` with the new space state after {@linkcode requestFullSpace} or
 * {@linkcode exitFullSpace} changes it, and when the Stage that
 * `requestFullSpace` opened reports a state event and the space state read
 * then differs from the last value delivered.
 *
 * PICO Spatial SDK 6.3.4 has no space-state callback. A change this package
 * did not cause and that produces no event on its Stage reaches
 * {@linkcode getSpaceState} and not this listener.
 *
 * Call `remove()` on the returned subscription to stop delivery.
 */
export function addSpaceStateListener(cb: (state: PicoSpaceState) => void): Subscription {
  return subscribe((h) => h.addSpaceStateListener(cb));
}

/** The container mode the app was built with (`containerMode` in the @expo-pico/core plugin). */
export function getContainerType(): PicoContainerType {
  const c = native()?.containerType;
  return c === 'window-container' || c === 'stage' ? c : 'none';
}

export function getSpatialCapabilities(): SpatialCapabilities {
  return native()?.capabilities ?? NO_CAPABILITIES;
}

export function getSpatialSdkVersion(): string | null {
  return native()?.spatialSdkVersion ?? null;
}

/** Which SDK classes are linked, keyed by a stable name. Empty without native. */
export function getSpatialSdkProbe(): Record<string, boolean> {
  return native()?.getSpatialSdkProbe() ?? {};
}

/**
 * Status of the native WindowContainer bridge. Never throws: a missing or
 * outdated native module is reported through `reason`.
 */
export function getLayoutBridgeStatus(): PicoSpatialLayoutBridgeStatus {
  const hybrid = native();
  if (!hybrid) {
    return unboundStatus(
      'NATIVE_MODULE_UNAVAILABLE: the PicoSpatial HybridObject is not in this binary.'
    );
  }
  if (typeof hybrid.getLayoutBridgeStatus !== 'function') {
    return unboundStatus(
      'NATIVE_BRIDGE_OUTDATED: this binary predates getLayoutBridgeStatus. Rebuild the app.'
    );
  }
  const raw = hybrid.getLayoutBridgeStatus();
  return {
    sdkLinked: raw.sdkLinked === true,
    spatialPlatform: raw.spatialPlatform === true,
    reason: raw.reason ?? null,
    lastError: raw.lastError ?? null,
  };
}

export function getSpatialLayoutReadiness() {
  return layoutReadinessFromProbe(getSpatialSdkProbe(), getLayoutBridgeStatus());
}

function unboundStatus(reason: string): PicoSpatialLayoutBridgeStatus {
  return { sdkLinked: false, spatialPlatform: false, reason, lastError: null };
}

// ─── WindowContainers (PICO OS 6) ────────────────────────────────────────────

export interface WindowContainerOptions {
  /** Passed through to the SDK to tell apart containers that share an id. */
  tag?: string;
}

export type WindowContainerResult = { ok: true } | { ok: false; reason: string };

type WindowContainerCall = 'openWindowContainer' | 'closeWindowContainer';

function callWindowContainer(
  method: WindowContainerCall,
  id: string,
  options: WindowContainerOptions
): WindowContainerResult {
  if (typeof id !== 'string' || id.trim() === '') {
    return { ok: false, reason: 'INVALID_ID: id must be a non-empty string.' };
  }
  const status = getLayoutBridgeStatus();
  if (!status.sdkLinked || !status.spatialPlatform) {
    return { ok: false, reason: status.reason ?? 'BRIDGE_NOT_READY' };
  }
  const hybrid = native();
  if (!hybrid || typeof hybrid[method] !== 'function') {
    return { ok: false, reason: `NATIVE_BRIDGE_OUTDATED: this binary has no ${method}.` };
  }
  if (hybrid[method](id, options.tag) === true) return { ok: true };
  const after = getLayoutBridgeStatus();
  return {
    ok: false,
    reason:
      after.lastError ??
      `SDK_CALL_FAILED: ${method} returned false; see logcat tag ExpoPicoSpatial.`,
  };
}

/**
 * Registers a PICO OS 6 WindowContainer named `id` hosting the app's current
 * activity with the SDK, if it is not registered yet, and opens it. On PICO OS 5, phones, or builds without the Spatial SDK
 * (`enableSpatialSdk`), returns `{ ok: false, reason }` and never throws.
 *
 * `ok: true` means the SDK call returned without throwing. The SDK gives no
 * completion signal, so it does not confirm the window is on screen yet.
 */
export function openWindowContainer(
  id: string,
  options: WindowContainerOptions = {}
): WindowContainerResult {
  return callWindowContainer('openWindowContainer', id, options);
}

/** Closes the WindowContainer opened with the same `id` and `tag`. */
export function closeWindowContainer(
  id: string,
  options: WindowContainerOptions = {}
): WindowContainerResult {
  return callWindowContainer('closeWindowContainer', id, options);
}

// ─── Window properties ───────────────────────────────────────────────────────

/**
 * The size range the OS allows for the WindowContainer hosting the app's
 * current activity, from the SDK's `getWindowContainerSystemConstraints`.
 *
 * `null` without the native module or the Spatial SDK, on a device that is
 * not PICO OS 6, and when the SDK holds no container for the activity.
 */
export function getWindowContainerConstraints(): WindowContainerConstraints | null {
  const hybrid = native();
  if (!hybrid || typeof hybrid.getWindowContainerConstraints !== 'function') return null;
  return hybrid.getWindowContainerConstraints() ?? null;
}

function assertInRange(what: string, value: number, min: number, max: number): void {
  if (value >= min && value <= max) return;
  throw invalidArgumentError(
    PKG,
    'setWindowContainerProperties',
    `${what} ${value} is outside the ${min} to ${max} dp the OS allows`
  );
}

/**
 * Resizes, minimizes or restores the WindowContainer hosting the app's current
 * activity, with the SDK's `resizeWindowContainer`,
 * `minimizeWindowContainerById` and `restoreWindowContainerById`.
 *
 * A size is checked against {@linkcode getWindowContainerConstraints} before
 * the SDK is called. The SDK keeps the container's depth.
 *
 * @throws {PicoServiceError} `INVALID_ARGUMENT` when `props` sets nothing,
 * when only one of `widthDp` and `heightDp` is set, when either is not a whole number, or when the size is
 * outside the OS limits. `NOT_FOUND` when the SDK holds no container for the
 * activity. `NOT_SUPPORTED` when `minimized` is set outside Full Space, and on
 * a device that is not PICO OS 6. `SERVICE_UNAVAILABLE` without the native
 * module or the Spatial SDK.
 */
export async function setWindowContainerProperties(
  props: WindowContainerProperties
): Promise<void> {
  const method = 'setWindowContainerProperties';
  const hybrid = native();
  guardService(hybrid != null, PKG, method);
  const { widthDp, heightDp } = props;
  if (widthDp === undefined && heightDp === undefined && props.minimized === undefined) {
    throw invalidArgumentError(PKG, method, 'set a size, minimized, or both');
  }
  if ((widthDp === undefined) !== (heightDp === undefined)) {
    throw invalidArgumentError(PKG, method, 'widthDp and heightDp have to be set together');
  }
  if (widthDp !== undefined && heightDp !== undefined) {
    if (!Number.isInteger(widthDp) || !Number.isInteger(heightDp)) {
      throw invalidArgumentError(PKG, method, 'widthDp and heightDp have to be whole numbers');
    }
    const limits = hybrid!.getWindowContainerConstraints();
    if (limits) {
      assertInRange('widthDp', widthDp, limits.minWidthDp, limits.maxWidthDp);
      assertInRange('heightDp', heightDp, limits.minHeightDp, limits.maxHeightDp);
    }
  }
  await wrapNativeCall(PKG, method, hybrid!.setWindowContainerProperties(props));
}

// ─── Full Space ──────────────────────────────────────────────────────────────

/**
 * Asks PICO OS to move the app into Full Space. Registers a Stage that hosts
 * the app's current activity and opens it with the SDK's
 * `SpatialContainerManager.openStageForResult`. Resolves when the OS answers
 * `OpenResult.Allowed`, or at once when the app is in Full Space already.
 *
 * The Stage exists so tracking data flows. Rendering stays with Viro and
 * OpenXR.
 *
 * The promise stays pending if the OS never answers: the SDK swallows a
 * failure of its own framework call. A later `requestFullSpace()` rejects the
 * earlier promise with `CANCELLED`.
 *
 * @throws {PicoServiceError} `PERMISSION_DENIED` when the OS answers
 * `OpenResult.NotAllowed`. `UNKNOWN` when it answers `OpenResult.Failure`; the
 * message carries the SDK result code. `CANCELLED` when a newer request
 * replaced this one. `NOT_SUPPORTED` on a device that is not PICO OS 6.
 * `INITIALIZATION_FAILED` when there is no foreground activity.
 * `SERVICE_UNAVAILABLE` without the native module or the Spatial SDK.
 */
export async function requestFullSpace(): Promise<void> {
  guardService(native() != null, PKG, 'requestFullSpace');
  await wrapNativeCall(PKG, 'requestFullSpace', native()!.requestFullSpace());
}

/**
 * Leaves Full Space by closing the Stage {@linkcode requestFullSpace} opened,
 * with the SDK's `SpatialContainerApis.closeSpatialContainer`. Resolves when
 * that returns true, or at once when the app is in Shared Space already.
 *
 * @throws {PicoServiceError} `UNKNOWN` when the SDK returns false, which is
 * what happens for a Full Space this package did not open.
 * `NOT_SUPPORTED` on a device that is not PICO OS 6. `SERVICE_UNAVAILABLE`
 * without the native module or the Spatial SDK.
 */
export async function exitFullSpace(): Promise<void> {
  guardService(native() != null, PKG, 'exitFullSpace');
  await wrapNativeCall(PKG, 'exitFullSpace', native()!.exitFullSpace());
}

// ─── Tracking support ────────────────────────────────────────────────────────

type SupportStateCall = 'getEyeGazeSupportState' | 'getBodyTrackingSupportState';

function supportState(method: SupportStateCall): TrackingSupportState {
  const hybrid = native();
  if (!hybrid || typeof hybrid[method] !== 'function') return 'native-module-unavailable';
  return hybrid[method]();
}

// ─── Eye gaze ────────────────────────────────────────────────────────────────

/**
 * Whether eye tracking can deliver data right now, and if not, why. Reads the
 * PICO Spatial SDK's `EyeTrackingProvider.supportState`. The answer changes
 * while the app runs: entering Full Space with {@linkcode requestFullSpace}
 * or granting the permission moves it to `supported`.
 */
export function getEyeGazeSupportState(): TrackingSupportState {
  return supportState('getEyeGazeSupportState');
}

/** True when {@linkcode getEyeGazeSupportState} is `supported`. */
export function isEyeGazeAvailable(): boolean {
  return getEyeGazeSupportState() === 'supported';
}

/**
 * Subscribes to eye tracking frames. The first listener starts the SDK's
 * `EyeTrackingProvider` and removing the last one stops it.
 *
 * Registering does not require {@linkcode getEyeGazeSupportState} to be
 * `supported`: frames start once it is. On a build without the tracking
 * artifact or a device that is not PICO OS 6 the subscription never fires.
 *
 * Call `remove()` on the returned subscription to stop delivery.
 */
export function addGazeListener(cb: (g: GazePose) => void): Subscription {
  return subscribe((h) => h.addGazeListener(cb));
}

/**
 * The most recent eye tracking frame.
 *
 * Resolves `null` when the native module is absent, when no gaze listener is
 * registered (the provider only runs while one is), and before the first
 * frame arrives.
 *
 * @throws {TrackingUnavailableError} when the native module is present and
 * {@linkcode getEyeGazeSupportState} is anything but `supported`.
 */
export async function getGazeSnapshot(): Promise<GazePose | null> {
  const hybrid = native();
  if (!hybrid) return null;
  const state = getEyeGazeSupportState();
  if (state !== 'supported') throw new TrackingUnavailableError(PKG, 'getGazeSnapshot', state);
  return (await wrapNativeCall(PKG, 'getGazeSnapshot', hybrid.getGazeSnapshot())) ?? null;
}

// ─── Body tracking ───────────────────────────────────────────────────────────

/**
 * Whether body tracking can deliver data right now, and if not, why. Reads the
 * PICO Spatial SDK's `BodyTrackingProvider.supportState`. Body tracking needs
 * PICO Motion Trackers in Body Tracking mode and the app in Full Space.
 */
export function getBodyTrackingSupportState(): TrackingSupportState {
  return supportState('getBodyTrackingSupportState');
}

/** True when {@linkcode getBodyTrackingSupportState} is `supported`. */
export function isBodyTrackingAvailable(): boolean {
  return getBodyTrackingSupportState() === 'supported';
}

/**
 * Subscribes to body tracking frames. The first listener starts the SDK's
 * `BodyTrackingProvider` and removing the last one stops it. Starting does not
 * request Motion Tracker calibration.
 *
 * `timestamp` is the SDK's `BodyTrackingData.timestamp`; PICO does not
 * document the unit. Frames start once
 * {@linkcode getBodyTrackingSupportState} is `supported`.
 */
export function addBodyListener(
  cb: (joints: BodyJoint[], timestamp: number) => void
): Subscription {
  return subscribe((h) =>
    h.addBodyListener((joints: SpatialBodyJoint[], timestamp: number) =>
      cb(
        joints.map((j) => ({
          name: j.name,
          position: [j.position.x, j.position.y, j.position.z] as [number, number, number],
          rotation: [j.rotation.x, j.rotation.y, j.rotation.z, j.rotation.w] as [
            number,
            number,
            number,
            number,
          ],
        })),
        timestamp
      )
    )
  );
}
