"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.capabilities = exports.sensors = exports.controllers = exports.hand = exports.display = void 0;
exports.getDeclaredCapabilities = getDeclaredCapabilities;
exports.getDeclaredRefreshRates = getDeclaredRefreshRates;
exports.getDeclaredTargetDevices = getDeclaredTargetDevices;
exports.getCapabilitySnapshot = getCapabilitySnapshot;
exports.isCapabilityAvailable = isCapabilityAvailable;
const ExpoPicoModule_1 = __importDefault(require("./ExpoPicoModule"));
const eyeTrackingPermission_1 = require("./eyeTrackingPermission");
const picoTrackingPermissions_1 = require("./picoTrackingPermissions");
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
function getDeclaredCapabilities() {
    return (ExpoPicoModule_1.default.declaredCapabilities ?? {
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
    });
}
/** Refresh rates (Hz) declared at prebuild time. Empty when none. */
function getDeclaredRefreshRates() {
    return ExpoPicoModule_1.default.declaredRefreshRates ?? [];
}
/** PICO device codenames declared in `targetDevices`. Empty when unconstrained. */
function getDeclaredTargetDevices() {
    return ExpoPicoModule_1.default.declaredTargetDevices ?? [];
}
// ─── Snapshot ────────────────────────────────────────────────────────
/**
 * Full capability snapshot (declared × systemFeature × sdk). `fullyAvailable`
 * also requires that this package implements the capability.
 * Preferred entry point for a diagnostics panel.
 */
async function getCapabilitySnapshot() {
    return (await ExpoPicoModule_1.default.getCapabilitySnapshot()) ?? [];
}
/**
 * Single-capability availability check. Returns `true` when this
 * package implements it, it was declared, the device supports it, and the SDK
 * class resolves; `false` when any of those is missing; `null` when the capability name is unknown.
 */
async function isCapabilityAvailable(name) {
    return ExpoPicoModule_1.default.isCapabilityAvailable(name);
}
// ─── Display (refresh rate, foveation, passthrough) ─────────────────
exports.display = {
    /**
     * The refresh rates the app declared with the plugin's `refreshRates`
     * option. Null when it declared none. This does not ask the headset.
     */
    async getSupportedRefreshRates() {
        return ExpoPicoModule_1.default.getSupportedRefreshRates();
    },
    /**
     * Set the fixed-foveation level. True once the Viro renderer took the
     * request; the renderer has no getter for the level in effect.
     *
     * Rejects with `NOT_SUPPORTED:` on the @reactvision/react-viro 3.6.0
     * renderer, whose view has no `setFoveationLevel`. The mikevocalz/virocore
     * fork has it.
     */
    async setFoveationLevel(level) {
        return ExpoPicoModule_1.default.setFoveationLevel(level);
    },
    /**
     * Enable or disable passthrough. True once the Viro renderer took the
     * request; the renderer does not report whether the headset composited it.
     * Rejects with a `SERVICE_UNAVAILABLE:` message outside the immersive scene.
     */
    async setPassthroughEnabled(enabled) {
        return ExpoPicoModule_1.default.setPassthroughEnabled(enabled);
    },
    /**
     * The passthrough value this package last requested for the live immersive
     * view, not the composited state. Null when it has requested none, or when
     * the native library is absent. Rejects with a `SERVICE_UNAVAILABLE:`
     * message outside the immersive scene.
     */
    async isPassthroughActive() {
        return ExpoPicoModule_1.default.isPassthroughActive();
    },
};
// ─── Hand tracking ──────────────────────────────────────────────────
exports.hand = {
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
    async enable() {
        await (0, picoTrackingPermissions_1.ensureHandTrackingPermission)((0, eyeTrackingPermission_1.buildXrMode)());
        return ExpoPicoModule_1.default.enableHandTracking();
    },
    /** Turn the Viro renderer's hand tracking off. */
    async disable() {
        return ExpoPicoModule_1.default.disableHandTracking();
    },
};
// ─── Controller haptics ─────────────────────────────────────────────
exports.controllers = {
    /**
     * Fire a haptic pulse on one controller. `amplitude` is clamped to 0..1,
     * `durationMs` must be above 0. True once the Viro renderer took the pulse.
     *
     * Rejects with a message that starts with `SERVICE_UNAVAILABLE:` outside the
     * immersive scene, `NOT_SUPPORTED:` when the renderer build has no
     * `ViroViewOpenXR.triggerHaptic` (the @reactvision/react-viro 3.6.0 renderer
     * does not), and `INVALID_ARGUMENT:` for a bad duration.
     */
    async triggerHaptic(side, amplitude, durationMs) {
        return ExpoPicoModule_1.default.triggerHaptic(side, amplitude, durationMs);
    },
};
// ─── Sensors ────────────────────────────────────────────────────────
exports.sensors = {
    /**
     * IMU sensor rate report. Reflects actual device capability; won't
     * exceed 200Hz on devices where HIGH_SAMPLING_RATE_SENSORS is not
     * honored even with the permission granted.
     */
    async getHighRate() {
        return (await ExpoPicoModule_1.default.getHighRateSensors()) ?? [];
    },
};
// ─── Umbrella export for consumer discoverability ───────────────────
exports.capabilities = {
    getDeclared: getDeclaredCapabilities,
    getDeclaredRefreshRates,
    getDeclaredTargetDevices,
    getSnapshot: getCapabilitySnapshot,
    isAvailable: isCapabilityAvailable,
    display: exports.display,
    hand: exports.hand,
    controllers: exports.controllers,
    sensors: exports.sensors,
};
//# sourceMappingURL=capabilities.js.map