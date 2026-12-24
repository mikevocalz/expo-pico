import { Android, type HybridObject } from 'react-native-nitro-modules';

/**
 * Consolidates the five Expo Modules natives this package used to resolve
 * separately: ExpoPicoSpatial, ExpoPicoEyeGaze, ExpoPicoSceneMesh,
 * ExpoPicoFaceTracking and ExpoPicoBodyTracking. Availability stayed
 * per-surface, so each keeps its own `*Available` flag.
 *
 * Kotlin over the public PICO Spatial SDK 6 Maven artifacts. WindowContainers,
 * eye gaze and body tracking call the SDK; scene mesh, face tracking, anchors,
 * container properties and full-space requests have no native implementation.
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

export interface SpatialPose {
  position: SpatialVec3;
  orientation: SpatialQuat;
}

export interface SpatialAnchorResult {
  id: string;
  anchorId: string;
  persisted: boolean;
  position: SpatialVec3;
  rotation: SpatialQuat;
}

export interface SpatialCapabilities {
  spaceStates: boolean;
  spatialAnchors: boolean;
  sceneUnderstanding: boolean;
  passthrough: boolean;
  handTracking: boolean;
  /** False on pre-OS6 PICO devices and everything non-PICO. */
  spatialSdkAvailable: boolean;
}

export interface WindowContainerProperties {
  width?: number;
  height?: number;
  /** Depth offset from the default spawn position, in metres. */
  depthOffset?: number;
  resizable?: boolean;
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

/**
 * Flat vertex/index buffers. The TS layer normalises these into Float32Array
 * and Uint32Array. Nitro can carry ArrayBuffer directly, which would make this
 * zero-copy — worth doing once the surface is otherwise stable.
 */
export interface SceneMeshRaw {
  vertices: number[];
  indices: number[];
  normals?: number[];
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

  // ── Space state + containers ──────────────────────────────────────────────
  readonly spaceState: PicoSpaceState;
  readonly containerType: PicoContainerType;
  readonly spatialSdkVersion?: string;
  readonly capabilities: SpatialCapabilities;

  /** Classpath probe keyed by a stable name. Synchronous: class lookups only. */
  getSpatialSdkProbe(): Record<string, boolean>;
  createSpatialAnchor(pose: SpatialPose): Promise<SpatialAnchorResult>;
  setWindowContainerProperties(props: WindowContainerProperties): Promise<void>;
  requestFullSpace(): Promise<void>;

  // ── WindowContainers (PICO OS 6) ──────────────────────────────────────────
  getLayoutBridgeStatus(): SpatialLayoutBridgeStatus;
  /**
   * Opens a WindowContainer named `id` hosting the current activity. Returns
   * false, never throws, when the SDK isn't linked, the device isn't a
   * spatial platform, there is no activity, or the SDK call throws.
   */
  openWindowContainer(id: string, tag?: string): boolean;
  closeWindowContainer(id: string, tag?: string): boolean;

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

  // ── Scene mesh ────────────────────────────────────────────────────────────
  readonly sceneMeshAvailable: boolean;
  getSceneMesh(): Promise<SceneMeshRaw>;
  addSceneMeshUpdateListener(listener: (mesh: SceneMeshRaw) => void): number;

  // ── Face tracking ─────────────────────────────────────────────────────────
  readonly faceTrackingAvailable: boolean;
  /** Blendshape name -> weight. */
  addFaceListener(listener: (blendShapes: Record<string, number>) => void): number;

  // ── Body tracking ─────────────────────────────────────────────────────────
  /** Reads `BodyTrackingProvider.supportState`. A method because it calls the SDK. */
  getBodyTrackingSupportState(): TrackingSupportState;
  /**
   * Starts `BodyTrackingProvider` on the first listener. `timestamp` is
   * `BodyTrackingData.timestamp` as the SDK reports it.
   */
  addBodyListener(listener: (joints: SpatialBodyJoint[], timestamp: number) => void): number;

  /**
   * Stops delivery to the listener registered under `id`. Removing the last
   * gaze or body listener stops that provider. Unknown ids are ignored.
   */
  removeListener(id: number): void;
}

export * from '#nitro/PicoSpatial';
