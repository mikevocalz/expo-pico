/**
 * Space state — the top-level context the app is running in.
 * Aligned with PICO OS 6 Spatial SDK spatial container model.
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
/**
 * Spatial anchor handle — an opaque reference returned by createSpatialAnchor.
 * The actual anchor is managed by the PICO Spatial SDK on the native side.
 *
 * Extension seam: when the PICO Spatial SDK Kotlin bindings are stable and
 * publicly documented with a concrete Expo Module API, this will be replaced
 * by a proper native handle type.
 *
 * @see https://developer.picoxr.com/document/spatial-sdk/spatial-anchor
 */
export interface SpatialAnchorHandle {
    /** Opaque anchor ID string returned by the PICO Spatial SDK. */
    anchorId: string;
    /** Whether this anchor has been persisted across sessions. */
    persisted: boolean;
}
/**
 * 3D pose — position + orientation.
 */
export interface SpatialPose {
    position: {
        x: number;
        y: number;
        z: number;
    };
    orientation: {
        x: number;
        y: number;
        z: number;
        w: number;
    };
}
/**
 * Spatial capability flags available at runtime.
 * These reflect what the current device + OS version can do.
 */
export interface SpatialCapabilities {
    /** Whether the device supports Shared Space / Full Space APIs. */
    spaceStates: boolean;
    /** Whether spatial anchors are supported. */
    spatialAnchors: boolean;
    /** Whether scene understanding (plane/mesh detection) is supported. */
    sceneUnderstanding: boolean;
    /** Whether video passthrough / mixed reality is available. */
    passthrough: boolean;
    /** Whether hand tracking hardware is present. */
    handTracking: boolean;
    /**
     * Whether the Spatial SDK runtime is available on this device.
     * Will be false on pre-OS6 PICO devices and non-PICO devices.
     *
     * Extension seam: actual Spatial SDK availability check requires
     * PICO Spatial SDK bindings. Until those bindings are publicly
     * documented with a stable API, this returns false on all devices.
     */
    spatialSdkAvailable: boolean;
}
/**
 * WindowContainer properties that can be set before opening.
 * Subset of properties documented at:
 * @see https://developer.picoxr.com/document/spatial-sdk/set-properties-for-window-containers/
 */
export interface WindowContainerProperties {
    width?: number;
    height?: number;
    /** Depth offset from the default spawn position, in meters. */
    depthOffset?: number;
    resizable?: boolean;
}
export interface ExpoPicoSpatialModuleInterface {
    spaceState: string;
    containerType: string;
    spatialSdkVersion: string | null;
    capabilities: {
        spaceStates: boolean;
        spatialAnchors: boolean;
        sceneUnderstanding: boolean;
        passthrough: boolean;
        handTracking: boolean;
        spatialSdkAvailable: boolean;
    };
    getSpatialSdkProbe(): Promise<Record<string, boolean>>;
    createSpatialAnchor(pose: SpatialPose): Promise<{
        id: string;
        anchorId: string;
        persisted: boolean;
        position: {
            x: number;
            y: number;
            z: number;
        };
        rotation: {
            x: number;
            y: number;
            z: number;
            w: number;
        };
    }>;
    setWindowContainerProperties(props: WindowContainerProperties): Promise<void>;
    requestFullSpace(): Promise<void>;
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
 * Scene mesh types.
 *
 * Native returns plain number arrays; JS normalizes to TypedArrays.
 */
export interface SceneMesh {
    vertices: Float32Array;
    indices: Uint32Array;
    normals?: Float32Array;
}
export interface SceneMeshRaw {
    vertices: number[];
    indices: number[];
    normals?: number[];
}
export interface ExpoPicoSceneMeshModuleInterface {
    sceneMeshAvailable: boolean;
    getSceneMesh(): Promise<SceneMeshRaw>;
    isSceneMeshAvailable(): boolean;
}
/**
 * Face tracking types.
 */
export type FaceBlendShapes = Record<string, number>;
export interface ExpoPicoFaceTrackingModuleInterface {
    faceTrackingAvailable: boolean;
    isFaceTrackingAvailable(): boolean;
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