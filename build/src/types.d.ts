/**
 * The space the app is in right now, read from the PICO Spatial SDK's
 * `ContextExt.getSelfSpaceState`.
 *
 * - `shared-space`: other apps are visible and this one runs in a WindowContainer.
 * - `full-space`: the app has the spatial environment to itself.
 * - `unknown`: the SDK reports `UNKNOWN`, isn't linked, or the device isn't PICO OS 6.
 *
 * @see https://developer.picoxr.com/document/spatial-sdk/learn-about-spatial-containers-and-space-states/
 */
export type PicoSpaceState = 'shared-space' | 'full-space' | 'unknown';
/**
 * Container type for spatial content within a space state.
 * - 'window-container': A 2D panel floating in space (WindowContainer)
 * - 'stage': A 3D stage that hosts immersive content (Stage)
 *
 * @see https://developer.picoxr.com/document/spatial-sdk/set-properties-for-window-containers/
 * @see https://developer.picoxr.com/document/spatial-sdk/open-or-close-stages
 */
export type PicoContainerType = 'window-container' | 'stage' | 'none';
/** What the runtime reports about the PICO Spatial SDK. Both flags are read, not configured. */
export interface SpatialCapabilities {
    /** `com.pico.spatial.core:core` classes are in this binary. */
    spatialSdkAvailable: boolean;
    /**
     * The SDK is linked and `SpatialBuild.isSpatialPlatform()` is true, so
     * `getSpaceState`, `requestFullSpace` and `exitFullSpace` reach the OS.
     */
    spaceStates: boolean;
}
/**
 * What `setWindowContainerProperties` can change on the WindowContainer
 * hosting the app's current activity. Sizes are in dp, the unit of
 * {@linkcode WindowContainerConstraints}.
 *
 * @see https://developer.picoxr.com/document/spatial-sdk/set-properties-for-window-containers/
 */
export interface WindowContainerProperties {
    /** New width. Set together with `heightDp`. */
    widthDp?: number;
    /** New height. Set together with `widthDp`. */
    heightDp?: number;
    /** `true` minimizes the container, `false` restores it. Needs Full Space. */
    minimized?: boolean;
}
/** The SDK's `getWindowContainerSystemConstraints` for the app's container, in dp. */
export interface WindowContainerConstraints {
    minWidthDp: number;
    maxWidthDp: number;
    minHeightDp: number;
    maxHeightDp: number;
}
/**
 * Whether a tracking stream can deliver data, and if not, why.
 *
 * The first four values are the PICO Spatial SDK's `DataProvider.SupportState`.
 * The rest say the provider could not be asked.
 *
 * - `supported`: frames are flowing or will flow to registered listeners.
 * - `device-not-supported`: the device cannot supply this data right now, for
 *   example no PICO Motion Tracker is connected for body tracking.
 * - `not-in-full-space`: the app is not in Full Space. PICO only supplies
 *   tracking data there.
 * - `without-permission`: the user has not granted the permission. Eye
 *   tracking needs the runtime permission `com.picovr.permission.EYE_TRACKING`.
 * - `sdk-not-linked`: `com.pico.spatial.tracking:tracking` is not in the APK.
 *   Set `enableSpatialSdk: true` on the plugin and build a pico flavor.
 * - `not-spatial-platform`: the device is not running PICO OS 6.
 * - `native-module-unavailable`: this binary has no `PicoSpatial` native
 *   module, or one that predates these calls.
 * - `unknown`: the SDK reported `NONE` or `UNKNOWN`, or the read failed.
 *
 * @see {@linkcode TrackingUnavailableError.supportState}
 */
export type TrackingSupportState = 'supported' | 'device-not-supported' | 'not-in-full-space' | 'without-permission' | 'sdk-not-linked' | 'not-spatial-platform' | 'native-module-unavailable' | 'unknown';
/**
 * One eye tracking sample, in the coordinate system of the current Stage.
 * Every field comes from the SDK's `EyeTrackingData`.
 */
export interface GazePose {
    /** Gaze origin, `EyePose.position`. */
    position: {
        x: number;
        y: number;
        z: number;
    };
    /** Gaze orientation, `EyePose.rotation`. */
    rotation: {
        x: number;
        y: number;
        z: number;
        w: number;
    };
    /**
     * Unit vector along the gaze: `rotation` applied to (0, 0, -1). PICO's eye
     * tracking sample treats local -Z under this rotation as "in front of the
     * gaze". Not yet checked on a headset.
     */
    direction: {
        x: number;
        y: number;
        z: number;
    };
    /** `EyeTrackingData.timestamp` as the SDK reports it. PICO does not document the unit. */
    timestamp: number;
}
export interface ExpoPicoEyeGazeModuleInterface {
    getEyeGazeSupportState(): TrackingSupportState;
    getGazeSnapshot(): Promise<GazePose | null>;
    isEyeGazeAvailable(): boolean;
}
/**
 * The 24 joints the PICO Spatial SDK tracks, named after its
 * `BodyJoint.Index` constants, plus `unknown` for an index this release does
 * not know.
 */
export type BodyJointName = 'pelvis' | 'left-hip' | 'right-hip' | 'spine1' | 'left-knee' | 'right-knee' | 'spine2' | 'left-ankle' | 'right-ankle' | 'spine3' | 'left-foot' | 'right-foot' | 'neck' | 'left-collar' | 'right-collar' | 'head' | 'left-shoulder' | 'right-shoulder' | 'left-elbow' | 'right-elbow' | 'left-wrist' | 'right-wrist' | 'left-hand' | 'right-hand' | 'unknown';
/** One tracked joint, in the coordinate system of the current Stage. */
export interface BodyJoint {
    /** Which joint this is, from the SDK's `BodyJoint.index`. */
    name: BodyJointName;
    /** `[x, y, z]`. */
    position: [number, number, number];
    /** Quaternion as `[x, y, z, w]`. */
    rotation: [number, number, number, number];
}
export interface ExpoPicoBodyTrackingModuleInterface {
    getBodyTrackingSupportState(): TrackingSupportState;
    isBodyTrackingAvailable(): boolean;
}
//# sourceMappingURL=types.d.ts.map