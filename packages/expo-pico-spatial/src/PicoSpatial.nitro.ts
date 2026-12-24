import { Android, type HybridObject } from 'react-native-nitro-modules';

/**
 * Kotlin over the public PICO Spatial SDK 6 Maven artifacts, checked against
 * `com.pico.spatial.core:core:6.3.4` and `com.pico.spatial.tracking:tracking:6.3.4`.
 * Every member calls the SDK or reads the runtime. None of it has been run on
 * a headset or emulator.
 */

/**
 * `ContextExt.getSelfSpaceState`: `SHARED_SPACE`, `FULL_SPACE`, or `unknown`
 * when the SDK reports `UNKNOWN`, isn't linked, or isn't on a spatial platform.
 */
export type PicoSpaceState = 'shared-space' | 'full-space' | 'unknown';
export type PicoContainerType = 'window-container' | 'stage' | 'none';

export interface SpatialVec3 {
  x: number;
  y: number;
  z: number;
}

export interface SpatialQuat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface SpatialCapabilities {
  /** `com.pico.spatial.core:core` classes are in this APK. */
  spatialSdkAvailable: boolean;
  /**
   * The SDK is linked and `SpatialBuild.isSpatialPlatform()` is true, so
   * `getSpaceState`, `requestFullSpace` and `exitFullSpace` reach the OS.
   */
  spaceStates: boolean;
}

/** Sizes are in dp, the unit of `getWindowContainerSystemConstraints`. */
export interface WindowContainerProperties {
  /** New width. Set together with `heightDp`. */
  widthDp?: number;
  /** New height. Set together with `widthDp`. */
  heightDp?: number;
  /** `true` minimizes the container, `false` restores it. Full Space only. */
  minimized?: boolean;
}

/** `SpatialContainerManager.getWindowContainerSystemConstraints` for the app's container. */
export interface WindowContainerConstraints {
  minWidthDp: number;
  maxWidthDp: number;
  minHeightDp: number;
  maxHeightDp: number;
}

/**
 * What a PICO Spatial SDK tracking provider says about its own data, plus the
 * two reasons the provider cannot be asked at all.
 *
 * - `supported`: `DataProvider.supportState` is `SUPPORTED`.
 * - `device-not-supported`: `DEVICE_NOT_SUPPORTED`, for example no PICO Motion
 *   Tracker is connected for body tracking.
 * - `not-in-full-space`: `NOT_IN_FULL_SPACE`. Tracking data only flows while
 *   the app is in Full Space.
 * - `without-permission`: `WITHOUT_PERMISSION`.
 * - `sdk-not-linked`: `com.pico.spatial.tracking:tracking` is not in the APK.
 * - `not-spatial-platform`: `SpatialBuild.isSpatialPlatform()` is false.
 * - `unknown`: the SDK returned `NONE` or `UNKNOWN`, or the read threw.
 */
export type TrackingSupportState =
  | 'supported'
  | 'device-not-supported'
  | 'not-in-full-space'
  | 'without-permission'
  | 'sdk-not-linked'
  | 'not-spatial-platform'
  | 'unknown';

/**
 * One eye tracking sample from `EyeTrackingProvider`, in the coordinate system
 * of the current Stage.
 */
export interface GazePose {
  /** `EyePose.position`. */
  position: SpatialVec3;
  /** `EyePose.rotation`. */
  rotation: SpatialQuat;
  /**
   * `rotation` applied to (0, 0, -1) with the SDK's `Quat.rotateVector`. PICO's
   * eye tracking sample places its marker at local (0, 0, -0.2) under the gaze
   * rotation and calls that "in front of the gaze".
   */
  direction: SpatialVec3;
  /** `EyeTrackingData.timestamp` as the SDK reports it. PICO does not document the unit. */
  timestamp: number;
}

/** The SDK's `BodyJoint.Index` constants, lowercased with hyphens. */
export type BodyJointName =
  | 'pelvis'
  | 'left-hip'
  | 'right-hip'
  | 'spine1'
  | 'left-knee'
  | 'right-knee'
  | 'spine2'
  | 'left-ankle'
  | 'right-ankle'
  | 'spine3'
  | 'left-foot'
  | 'right-foot'
  | 'neck'
  | 'left-collar'
  | 'right-collar'
  | 'head'
  | 'left-shoulder'
  | 'right-shoulder'
  | 'left-elbow'
  | 'right-elbow'
  | 'left-wrist'
  | 'right-wrist'
  | 'left-hand'
  | 'right-hand'
  | 'unknown';

/** One `BodyJoint` from `BodyTrackingProvider`, in the current Stage's coordinate system. */
export interface SpatialBodyJoint {
  /** `BodyJoint.index`. */
  name: BodyJointName;
  position: SpatialVec3;
  rotation: SpatialQuat;
}

/**
 * What the native WindowContainer bridge reports about itself. The JS layer
 * maps this onto the public `PicoSpatialLayoutBridgeStatus` in `layout.ts`.
 */
export interface SpatialLayoutBridgeStatus {
  /** PICO Spatial SDK 6 classes are on the classpath. */
  sdkLinked: boolean;
  /** `SpatialBuild.isSpatialPlatform()` returned true at runtime. */
  spatialPlatform: boolean;
  /** Why the bridge can't run; absent when it can. */
  reason?: string;
  /** Message from the most recent SDK call that threw. */
  lastError?: string;
}

// Android only: PICO OS is Android. On other platforms `new PicoSpatial()` throws,
// and the package's resolver turns that into its native-absent default.
@Android({ language: 'kotlin', implementation: { className: 'HybridPicoSpatial' } })
export declare class PicoSpatial extends HybridObject {
  constructor();

  // ── Space state ───────────────────────────────────────────────────────────
  /** The container mode the app was built with (`containerMode` in @expo-pico/core). */
  readonly containerType: PicoContainerType;
  /** The linked SDK's `pico.spatial.sdk_version_string` manifest value, e.g. `6.3.4`. */
  readonly spatialSdkVersion?: string;
  readonly capabilities: SpatialCapabilities;

  /** Classpath probe keyed by a stable name. Synchronous: class lookups only. */
  getSpatialSdkProbe(): Record<string, boolean>;

  /** Reads `ContextExt.getSelfSpaceState`. A method because it calls the OS. */
  getSpaceState(): PicoSpaceState;
  /**
   * Calls `listener` when the space state read after one of these differs
   * from the last value delivered: a `requestFullSpace` result, an
   * `exitFullSpace` call, or a `SpatialContainerStateObservable` event of the
   * Stage `requestFullSpace` opened. SDK 6.3.4 has no space-state callback, so
   * a change caused by anything else shows in `getSpaceState()` only.
   * Returns the id for `removeListener`.
   */
  addSpaceStateListener(listener: (state: PicoSpaceState) => void): number;
  /**
   * Registers a Stage hosting the current activity and opens it with
   * `SpatialContainerManager.openStageForResult`. Resolves on
   * `OpenResult.Allowed`, or at once when already in Full Space. Rejects with
   * `PERMISSION_DENIED` on `OpenResult.NotAllowed`, `UNKNOWN` on
   * `OpenResult.Failure`, `CANCELLED` when a newer request replaces this one,
   * and `SDK_NOT_LINKED`, `NOT_SPATIAL_PLATFORM` or `NO_ACTIVITY` up front.
   */
  requestFullSpace(): Promise<void>;
  /**
   * Closes the Stage `requestFullSpace` opened with
   * `SpatialContainerApis.closeSpatialContainer`. Resolves when that returns
   * true, or at once when already in Shared Space.
   */
  exitFullSpace(): Promise<void>;

  // ── WindowContainers (PICO OS 6) ──────────────────────────────────────────
  getLayoutBridgeStatus(): SpatialLayoutBridgeStatus;
  /**
   * Registers a WindowContainer named `id` hosting the current activity with
   * the SDK, if it isn't registered yet, and opens it. Returns
   * false, never throws, when the SDK isn't linked, the device isn't a
   * spatial platform, there is no activity, or the SDK call throws.
   */
  openWindowContainer(id: string, tag?: string): boolean;
  closeWindowContainer(id: string, tag?: string): boolean;

  /**
   * Size limits for the WindowContainer hosting the current activity.
   * Undefined when the SDK can't be asked or holds no container for it.
   */
  getWindowContainerConstraints(): WindowContainerConstraints | undefined;
  /**
   * Resizes (`SpatialContainerManager.resizeWindowContainer`), minimizes or
   * restores (`minimizeWindowContainerById` / `restoreWindowContainerById`)
   * the WindowContainer hosting the current activity. Rejects with
   * `NOT_FOUND` when the SDK holds no container for it and
   * `NOT_IN_FULL_SPACE` when `minimized` is set outside Full Space.
   */
  setWindowContainerProperties(props: WindowContainerProperties): Promise<void>;

  // ── Eye gaze ──────────────────────────────────────────────────────────────
  /** Reads `EyeTrackingProvider.supportState`. A method because it calls the SDK. */
  getEyeGazeSupportState(): TrackingSupportState;
  /**
   * The provider's `latestData`. Undefined until a frame has arrived, which
   * needs a registered gaze listener: the provider only runs while one exists.
   */
  getGazeSnapshot(): Promise<GazePose | undefined>;
  /**
   * Starts `EyeTrackingProvider` on the first listener. Frames arrive once
   * the SDK reports `supported`. Returns the id for `removeListener`.
   */
  addGazeListener(listener: (gaze: GazePose) => void): number;

  // ── Body tracking ─────────────────────────────────────────────────────────
  /** Reads `BodyTrackingProvider.supportState`. A method because it calls the SDK. */
  getBodyTrackingSupportState(): TrackingSupportState;
  /**
   * Starts `BodyTrackingProvider` on the first listener. `timestamp` is
   * `BodyTrackingData.timestamp` as the SDK reports it.
   */
  addBodyListener(listener: (joints: SpatialBodyJoint[], timestamp: number) => void): number;

  /**
   * Stops delivery to the space-state, gaze or body listener registered under
   * `id`. Removing the last gaze or body listener stops that provider.
   * Unknown ids are ignored.
   */
  removeListener(id: number): void;
}

export * from '#nitro/PicoSpatial';
