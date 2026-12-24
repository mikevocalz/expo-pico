import { type Subscription } from '@expo-pico/platform-service-common';
import type { PicoSpaceState, PicoContainerType, SpatialCapabilities, WindowContainerConstraints, WindowContainerProperties, GazePose, BodyJoint, TrackingSupportState } from './types';
export * from './types';
export * from './layout';
export * from './shell';
export * from './mainContent';
export { TrackingUnavailableError } from './TrackingUnavailableError';
import { type PicoSpatialLayoutBridgeStatus } from './layout';
/**
 * The space the app is in right now. Reads the PICO Spatial SDK's
 * `ContextExt.getSelfSpaceState` on every call.
 *
 * `unknown` when the SDK reports it, when the Spatial SDK is not linked, on a
 * device that is not PICO OS 6, and without the native module.
 */
export declare function getSpaceState(): PicoSpaceState;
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
export declare function addSpaceStateListener(cb: (state: PicoSpaceState) => void): Subscription;
/** The container mode the app was built with (`containerMode` in the @expo-pico/core plugin). */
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
 * Registers a PICO OS 6 WindowContainer named `id` hosting the app's current
 * activity with the SDK, if it is not registered yet, and opens it. On PICO OS 5, phones, or builds without the Spatial SDK
 * (`enableSpatialSdk`), returns `{ ok: false, reason }` and never throws.
 *
 * `ok: true` means the SDK call returned without throwing. The SDK gives no
 * completion signal, so it does not confirm the window is on screen yet.
 */
export declare function openWindowContainer(id: string, options?: WindowContainerOptions): WindowContainerResult;
/** Closes the WindowContainer opened with the same `id` and `tag`. */
export declare function closeWindowContainer(id: string, options?: WindowContainerOptions): WindowContainerResult;
/**
 * The size range the OS allows for the WindowContainer hosting the app's
 * current activity, from the SDK's `getWindowContainerSystemConstraints`.
 *
 * `null` without the native module or the Spatial SDK, on a device that is
 * not PICO OS 6, and when the SDK holds no container for the activity.
 */
export declare function getWindowContainerConstraints(): WindowContainerConstraints | null;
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
export declare function setWindowContainerProperties(props: WindowContainerProperties): Promise<void>;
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
export declare function requestFullSpace(): Promise<void>;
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
export declare function exitFullSpace(): Promise<void>;
/**
 * Whether eye tracking can deliver data right now, and if not, why. Reads the
 * PICO Spatial SDK's `EyeTrackingProvider.supportState`. The answer changes
 * while the app runs: entering Full Space with {@linkcode requestFullSpace}
 * or granting the permission moves it to `supported`.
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