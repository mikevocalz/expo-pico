import { type Subscription } from '@expo-pico/platform-service-common';
import type { PicoSpaceState, PicoContainerType, SpatialCapabilities, SpatialAnchorHandle, SpatialPose, WindowContainerProperties, GazePose, SceneMesh, FaceBlendShapes, BodyJoint, TrackingSupportState } from './types';
export * from './types';
export * from './layout';
export * from './shell';
export * from './mainContent';
export { TrackingUnavailableError } from './TrackingUnavailableError';
import { type PicoSpatialLayoutBridgeStatus } from './layout';
/**
 * Configured starting space state; live space transitions are not implemented.
 *
 * - 'shared-space': other apps visible; this one runs in a WindowContainer
 * - 'full-space': exclusive use of the spatial environment
 * - 'unknown': not PICO OS 6, or not yet determined
 */
export declare function getSpaceState(): PicoSpaceState;
export declare function getContainerType(): PicoContainerType;
export declare function getSpatialCapabilities(): SpatialCapabilities;
export declare function getSpatialSdkVersion(): string | null;
/** Which SDK classes are linked, keyed by a stable name. Empty without native. */
export declare function getSpatialSdkProbe(): Record<string, boolean>;
/**
 * Status of the native WindowContainer bridge. Never throws: a missing or
 * outdated native module is reported through `reason`.
 */
export declare function getLayoutBridgeStatus(): PicoSpatialLayoutBridgeStatus;
export declare function getSpatialLayoutReadiness(): import("./layout").PicoSpatialLayoutReadiness;
export interface WindowContainerOptions {
    /** Passed through to the SDK to tell apart containers that share an id. */
    tag?: string;
}
export type WindowContainerResult = {
    ok: true;
} | {
    ok: false;
    reason: string;
};
/**
 * Opens a PICO OS 6 WindowContainer named `id` hosting the app's current
 * activity. On PICO OS 5, phones, or builds without the Spatial SDK
 * (`enableSpatialSdk`), returns `{ ok: false, reason }` and never throws.
 *
 * `ok: true` means the SDK call returned without throwing. The SDK gives no
 * completion signal, so it does not confirm the window is on screen yet.
 */
export declare function openWindowContainer(id: string, options?: WindowContainerOptions): WindowContainerResult;
/** Closes the WindowContainer opened with the same `id` and `tag`. */
export declare function closeWindowContainer(id: string, options?: WindowContainerOptions): WindowContainerResult;
/**
 * Creates a spatial anchor at the given pose.
 *
 * The current native bridge rejects with NOT_IMPLEMENTED. Installing an SDK
 * or enabling plugin flags does not implement this API. A missing native
 * module still rejects with SERVICE_UNAVAILABLE.
 */
export declare function createSpatialAnchor(pose: SpatialPose): Promise<SpatialAnchorHandle>;
export declare function setWindowContainerProperties(props: WindowContainerProperties): Promise<void>;
export declare function requestFullSpace(): Promise<void>;
/**
 * Whether eye tracking can deliver data right now, and if not, why. Reads the
 * PICO Spatial SDK's `EyeTrackingProvider.supportState`. The answer changes
 * while the app runs: entering Full Space or granting the permission moves it
 * to `supported`.
 */
export declare function getEyeGazeSupportState(): TrackingSupportState;
/** True when {@linkcode getEyeGazeSupportState} is `supported`. */
export declare function isEyeGazeAvailable(): boolean;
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
export declare function addGazeListener(cb: (g: GazePose) => void): Subscription;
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
export declare function getGazeSnapshot(): Promise<GazePose | null>;
/**
 * Current scene mesh. Native returns flat number arrays; they are normalised
 * here to Float32Array / Uint32Array.
 *
 * The current native bridge rejects with NOT_IMPLEMENTED. A missing native
 * module rejects with SERVICE_UNAVAILABLE.
 */
export declare function getSceneMesh(): Promise<SceneMesh>;
/** Payload is normalised to typed arrays before the callback fires. */
export declare function addSceneMeshUpdateListener(cb: (m: SceneMesh) => void): Subscription;
export declare function isSceneMeshAvailable(): boolean;
/** Returns a removable subscription. Native delivery is not implemented, so it never fires. */
export declare function addFaceListener(cb: (b: FaceBlendShapes) => void): Subscription;
export declare function isFaceTrackingAvailable(): boolean;
/**
 * Whether body tracking can deliver data right now, and if not, why. Reads the
 * PICO Spatial SDK's `BodyTrackingProvider.supportState`. Body tracking needs
 * PICO Motion Trackers in Body Tracking mode and the app in Full Space.
 */
export declare function getBodyTrackingSupportState(): TrackingSupportState;
/** True when {@linkcode getBodyTrackingSupportState} is `supported`. */
export declare function isBodyTrackingAvailable(): boolean;
/**
 * Subscribes to body tracking frames. The first listener starts the SDK's
 * `BodyTrackingProvider` and removing the last one stops it. Starting does not
 * request Motion Tracker calibration.
 *
 * `timestamp` is the SDK's `BodyTrackingData.timestamp`; PICO does not
 * document the unit. Frames start once
 * {@linkcode getBodyTrackingSupportState} is `supported`.
 */
export declare function addBodyListener(cb: (joints: BodyJoint[], timestamp: number) => void): Subscription;
//# sourceMappingURL=index.d.ts.map