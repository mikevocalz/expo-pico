import { type HybridObject } from 'react-native-nitro-modules';
/**
 * XR display, hand tracking, controller haptics, sensor and icon-mesh calls.
 */
/**
 * A foveated-rendering level for {@linkcode PicoRuntime.setFoveationLevel}.
 * `dynamic` asks for `high` and lets the headset lower it while the GPU has
 * headroom.
 */
export type PicoFoveationLevel = 'off' | 'low' | 'medium' | 'high' | 'dynamic';
/** One controller, for {@linkcode PicoRuntime.triggerHaptic}. */
export type PicoHand = 'left' | 'right';
/** The kind of a {@linkcode PicoHighRateSensor}. */
export type PicoSensorType = 'accelerometer' | 'gyroscope' | 'magnetometer';
/** A motion sensor from {@linkcode PicoRuntime.getHighRateSensors}. */
export interface PicoHighRateSensor {
    type: PicoSensorType;
    vendor: string;
    name: string;
    maxHz: number;
    minDelayMicros: number;
}
/** One or both controllers, for {@linkcode PicoRuntime.pulseHaptic}. */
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
/**
 * XR display, hand tracking, controller haptics, sensor and icon-mesh calls.
 *
 * Every member performs a real call. The XR members reach the Viro renderer's
 * OpenXR view in this app's immersive activity, so they work only while the
 * immersive scene is mounted, and each needs a renderer build that has the
 * call:
 *
 * - {@linkcode PicoRuntime.setPassthroughEnabled},
 *   {@linkcode PicoRuntime.setPassthroughLevel},
 *   {@linkcode PicoRuntime.enableHandTracking} and
 *   {@linkcode PicoRuntime.disableHandTracking}: `@reactvision/react-viro`
 *   3.6.0 and the `mikevocalz/virocore` fork.
 * - {@linkcode PicoRuntime.triggerHaptic}, {@linkcode PicoRuntime.pulseHaptic}
 *   and {@linkcode PicoRuntime.setFoveationLevel}: the `mikevocalz/virocore`
 *   fork only. Published `@reactvision/react-viro` 3.6.0 has no method for
 *   them.
 *
 * Those calls reject with a message that starts with one of:
 *
 * - `SERVICE_UNAVAILABLE:` no immersive Viro view exists right now, or the app
 *   has no Viro renderer.
 * - `NOT_SUPPORTED:` the linked renderer build does not have the call.
 * - `INVALID_ARGUMENT:` an argument is out of range.
 *
 * None of this has been run on a headset.
 */
export declare class PicoRuntime extends HybridObject {
    constructor();
    /**
     * The refresh rates, in Hz, that the app declared with the plugin's
     * `refreshRates` option. `undefined` when it declared none. This reads the
     * build configuration and does not ask the headset.
     */
    getSupportedRefreshRates(): Promise<number[] | undefined>;
    /**
     * Sets the fixed-foveation level of the immersive view.
     *
     * Resolves `true` once the renderer has taken the request. The renderer
     * applies it through XR_FB_foveation and does nothing on a headset without
     * that extension. It has no getter for the level in effect, so keep the
     * value you set.
     *
     * @throws `NOT_SUPPORTED:` on `@reactvision/react-viro` 3.6.0, whose view has
     * no `setFoveationLevel`. The `mikevocalz/virocore` fork has it.
     */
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
    /**
     * Turns on the renderer's hand tracking for the immersive view.
     *
     * Resolves `true` once the renderer has taken the request. The renderer does
     * not report whether the headset started tracking. `@reactvision/react-viro`
     * documents its hand tracking for Meta Quest; it has not been run on a PICO
     * headset. The `handTrackingEnabled` prop of a Viro scene navigator sets the
     * same renderer switch, and the last write wins.
     *
     * Joint positions are not delivered here. Read them from the `onHandUpdate`
     * prop of `ViroXRSceneNavigator` in `@reactvision/react-viro`.
     */
    enableHandTracking(): Promise<boolean>;
    /** Turns the renderer's hand tracking off. See {@linkcode PicoRuntime.enableHandTracking}. */
    disableHandTracking(): Promise<boolean>;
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
    /**
     * Android motion sensors that sample continuously, with the fastest rate
     * each one reports.
     */
    getHighRateSensors(): Promise<PicoHighRateSensor[]>;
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
    /**
     * Meshes the stroke of SVG element markup (e.g. a Lucide icon's children)
     * with the Eskiu runtime. Synchronous: the work is proportional to the mesh,
     * about 1,000 vertices for the busiest curated icon. Throws
     * `ESKIU_RUNTIME_UNAVAILABLE` on builds without the runtime.
     */
    getIconMesh(svgElements: string, strokeWidth: number, tolerance: number): PicoIconMeshData;
}
export * from '#nitro/PicoRuntime';
//# sourceMappingURL=PicoRuntime.nitro.d.ts.map