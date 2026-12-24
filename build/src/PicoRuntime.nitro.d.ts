import { type HybridObject } from 'react-native-nitro-modules';
/**
 * XR display, tracking, spatial, controller and sensor surfaces.
 *
 * Tuple types from the Expo Modules surface are structs here — Nitro has no
 * tuple. `[number,number,number]` became PicoVec3, `[number,number,number,
 * number]` PicoQuat, `[number,number]` PicoExtent. Same data, named fields.
 *
 * Every `| null` became an optional. Callers that checked `=== null` need to
 * check `=== undefined`.
 */
export interface PicoVec3 {
    x: number;
    y: number;
    z: number;
}
export interface PicoQuat {
    x: number;
    y: number;
    z: number;
    w: number;
}
export interface PicoExtent {
    width: number;
    height: number;
}
export type PicoFoveationLevel = 'off' | 'low' | 'medium' | 'high' | 'dynamic';
export type PicoHand = 'left' | 'right';
export type PicoControllerHand = 'left' | 'right' | 'unknown';
export type PicoTrackerAttachment = 'waist' | 'leftFoot' | 'rightFoot' | 'unknown';
export type PicoSensorType = 'accelerometer' | 'gyroscope' | 'magnetometer';
export interface PicoEyePose {
    leftGazeOrigin?: PicoVec3;
    leftGazeDirection?: PicoVec3;
    rightGazeOrigin?: PicoVec3;
    rightGazeDirection?: PicoVec3;
    leftOpenness?: number;
    rightOpenness?: number;
    leftPupilDiameterMm?: number;
    rightPupilDiameterMm?: number;
}
export interface PicoJoint {
    position: PicoVec3;
    rotation: PicoQuat;
}
export interface PicoBodyJoint {
    joint: string;
    position: PicoVec3;
    rotation: PicoQuat;
    confidence: number;
}
export interface PicoHandPoseSide {
    joints: PicoJoint[];
    confidence: number;
}
export interface PicoHandPose {
    leftHand?: PicoHandPoseSide;
    rightHand?: PicoHandPoseSide;
    aimEnabled: boolean;
}
export interface PicoDetectedPlane {
    id: string;
    /** 'floor' | 'wall' | 'ceiling' | 'table' | 'other', or a vendor value. */
    label: string;
    center: PicoVec3;
    extent: PicoExtent;
    normal: PicoVec3;
}
export interface PicoController {
    hand: PicoControllerHand;
    connected: boolean;
    batteryPct: number;
    model: string;
}
export interface PicoMotionTracker {
    id: string;
    attachment: PicoTrackerAttachment;
    connected: boolean;
    position: PicoVec3;
    rotation: PicoQuat;
    batteryPct: number;
}
export interface PicoHighRateSensor {
    type: PicoSensorType;
    vendor: string;
    name: string;
    maxHz: number;
    minDelayMicros: number;
}
export type PicoHapticHand = 'left' | 'right' | 'both';
/**
 * Stroke mesh built by the Eskiu runtime: `vertices` holds x, y pairs in the
 * icon's own units, `indices` three vertex indices per triangle.
 */
export interface PicoIconMeshData {
    vertices: number[];
    indices: number[];
    vertexCount: number;
    indexCount: number;
}
/** Fired by the physical transparency dial on PICO 4 / 4 Ultra. */
export interface PassthroughLevelEvent {
    level: number;
    enabled: boolean;
}
/**
 * XR display, tracking, controller and sensor calls.
 *
 * Passthrough and controller haptics are the implemented XR calls. They reach
 * the Viro renderer's OpenXR view in this app's immersive activity, so they
 * work only while the immersive scene is mounted, and each needs a renderer
 * build that has the call:
 *
 * - {@linkcode PicoRuntime.setPassthroughEnabled} and
 *   {@linkcode PicoRuntime.setPassthroughLevel}: `@reactvision/react-viro`
 *   3.5.0 and the `mikevocalz/virocore` fork.
 * - {@linkcode PicoRuntime.triggerHaptic} and
 *   {@linkcode PicoRuntime.pulseHaptic}: the `mikevocalz/virocore` fork only.
 *
 * Those calls reject with a message that starts with one of:
 *
 * - `SERVICE_UNAVAILABLE:` no immersive Viro view exists right now, or the app
 *   has no Viro renderer.
 * - `NOT_SUPPORTED:` the linked renderer build does not have the call.
 * - `INVALID_ARGUMENT:` an argument is out of range.
 *
 * Other XR methods still reject with `NOT_IMPLEMENTED:`.
 */
export declare class PicoRuntime extends HybridObject {
    constructor();
    getCurrentRefreshRate(): Promise<number | undefined>;
    getSupportedRefreshRates(): Promise<number[] | undefined>;
    setRefreshRate(hz: number): Promise<boolean>;
    getFoveationLevel(): Promise<PicoFoveationLevel | undefined>;
    setFoveationLevel(level: PicoFoveationLevel): Promise<boolean>;
    /**
     * Asks the renderer to show or hide the real-world camera feed behind the
     * scene.
     *
     * Resolves `true` once the renderer has taken the request. The renderer
     * does not report whether the headset composited it: on a runtime with no
     * passthrough path it logs a warning and stays virtual.
     *
     * @see {@linkcode PicoRuntime.passthroughAvailable}
     */
    setPassthroughEnabled(enabled: boolean): Promise<boolean>;
    /**
     * The value this object last requested with
     * {@linkcode PicoRuntime.setPassthroughEnabled} or
     * {@linkcode PicoRuntime.setPassthroughLevel} for the immersive view that is
     * live now. `undefined` when it has requested none for that view.
     *
     * This is not the composited state. The renderer has no getter for it, so a
     * change made by a Viro component prop or refused by the headset does not
     * show here.
     */
    isPassthroughActive(): Promise<boolean | undefined>;
    enableEyeTracking(): Promise<boolean>;
    disableEyeTracking(): Promise<boolean>;
    getEyePose(): Promise<PicoEyePose | undefined>;
    enableFaceTracking(): Promise<boolean>;
    disableFaceTracking(): Promise<boolean>;
    /** Blendshape name -> weight. */
    getFaceWeights(): Promise<Record<string, number> | undefined>;
    enableBodyTracking(): Promise<boolean>;
    disableBodyTracking(): Promise<boolean>;
    getBodyJoints(): Promise<PicoBodyJoint[] | undefined>;
    enableHandTracking(): Promise<boolean>;
    disableHandTracking(): Promise<boolean>;
    getHandPose(): Promise<PicoHandPose | undefined>;
    isBoundaryVisible(): Promise<boolean | undefined>;
    setBoundaryVisible(visible: boolean): Promise<boolean>;
    /** Boundary polygon vertices; was number[][]. */
    getBoundaryGeometry(): Promise<PicoVec3[] | undefined>;
    refreshSceneMesh(): Promise<boolean>;
    getSceneMeshTriangleCount(): Promise<number | undefined>;
    getDetectedPlanes(): Promise<PicoDetectedPlane[] | undefined>;
    refreshScene(): Promise<boolean>;
    getControllers(): Promise<PicoController[] | undefined>;
    /**
     * Fires one haptic pulse on a controller.
     *
     * `amplitude` is clamped to 0.0-1.0. `durationMs` must be a finite number
     * above 0. Resolves `true` once the renderer has taken the pulse. The
     * renderer drops it without an error when the OpenXR session has not started
     * or the headset bound no haptic output for that hand, for example while the
     * controllers are asleep.
     *
     * @see {@linkcode PicoRuntime.hapticsAvailable}
     */
    triggerHaptic(hand: PicoHand, amplitude: number, durationMs: number): Promise<boolean>;
    getMotionTrackers(): Promise<PicoMotionTracker[] | undefined>;
    getHighRateSensors(): Promise<PicoHighRateSensor[]>;
    isSpatialAudioEnabled(): Promise<boolean | undefined>;
    setSpatialAudioEnabled(enabled: boolean): Promise<boolean>;
    getHrtfProfile(): Promise<string | undefined>;
    /**
     * Whether {@linkcode PicoRuntime.triggerHaptic} and
     * {@linkcode PicoRuntime.pulseHaptic} can be attempted now: the linked
     * renderer build has the haptic call and the immersive activity is alive.
     *
     * `false` on the 2D panel, and on any build whose renderer lacks the call.
     * It changes as the app enters and leaves the immersive scene, so read it
     * when needed and do not cache it. It can be `true` for a moment before the
     * immersive scene has mounted; a call made then rejects with
     * `SERVICE_UNAVAILABLE:`.
     */
    readonly hapticsAvailable: boolean;
    /**
     * {@linkcode PicoRuntime.triggerHaptic} with a `'both'` hand, which pulses
     * the left and right controllers.
     */
    pulseHaptic(hand: PicoHapticHand, amplitude: number, durationMs: number): Promise<void>;
    /**
     * Whether {@linkcode PicoRuntime.setPassthroughEnabled} and
     * {@linkcode PicoRuntime.setPassthroughLevel} can be attempted now. Same
     * rules as {@linkcode PicoRuntime.hapticsAvailable}.
     */
    readonly passthroughAvailable: boolean;
    /**
     * {@linkcode PicoRuntime.setPassthroughEnabled} with an opacity for the
     * camera feed.
     *
     * `level` runs from 0.0, fully virtual, to 1.0, fully real-world, and is
     * clamped to that range. It is applied only when `enabled` is `true`, and it
     * clears any passthrough edge highlight a Viro component set.
     */
    setPassthroughLevel(enabled: boolean, level: number): Promise<void>;
    addPassthroughDialListener(listener: (event: PassthroughLevelEvent) => void): number;
    /**
     * Meshes the stroke of SVG element markup (e.g. a Lucide icon's children)
     * with the Eskiu runtime. Synchronous: the work is proportional to the mesh,
     * about 1,000 vertices for the busiest curated icon. Throws
     * `ESKIU_RUNTIME_UNAVAILABLE` on builds without the runtime.
     */
    getIconMesh(svgElements: string, strokeWidth: number, tolerance: number): PicoIconMeshData;
    removeListener(id: number): void;
}
export * from '#nitro/PicoRuntime';
//# sourceMappingURL=PicoRuntime.nitro.d.ts.map