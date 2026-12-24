"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TrackingUnavailableError = void 0;
exports.getSpaceState = getSpaceState;
exports.addSpaceStateListener = addSpaceStateListener;
exports.getContainerType = getContainerType;
exports.getSpatialCapabilities = getSpatialCapabilities;
exports.getSpatialSdkVersion = getSpatialSdkVersion;
exports.getSpatialSdkProbe = getSpatialSdkProbe;
exports.getLayoutBridgeStatus = getLayoutBridgeStatus;
exports.getSpatialLayoutReadiness = getSpatialLayoutReadiness;
exports.openWindowContainer = openWindowContainer;
exports.closeWindowContainer = closeWindowContainer;
exports.getWindowContainerConstraints = getWindowContainerConstraints;
exports.setWindowContainerProperties = setWindowContainerProperties;
exports.requestFullSpace = requestFullSpace;
exports.exitFullSpace = exitFullSpace;
exports.getEyeGazeSupportState = getEyeGazeSupportState;
exports.isEyeGazeAvailable = isEyeGazeAvailable;
exports.addGazeListener = addGazeListener;
exports.getGazeSnapshot = getGazeSnapshot;
exports.getBodyTrackingSupportState = getBodyTrackingSupportState;
exports.isBodyTrackingAvailable = isBodyTrackingAvailable;
exports.addBodyListener = addBodyListener;
const platform_service_common_1 = require("@expo-pico/platform-service-common");
const PicoSpatial_nitro_1 = require("./PicoSpatial.nitro");
const TrackingUnavailableError_1 = require("./TrackingUnavailableError");
__exportStar(require("./types"), exports);
__exportStar(require("./layout"), exports);
__exportStar(require("./shell"), exports);
__exportStar(require("./mainContent"), exports);
var TrackingUnavailableError_2 = require("./TrackingUnavailableError");
Object.defineProperty(exports, "TrackingUnavailableError", { enumerable: true, get: function () { return TrackingUnavailableError_2.TrackingUnavailableError; } });
const layout_1 = require("./layout");
const PKG = '@expo-pico/spatial';
const NO_CAPABILITIES = {
    spatialSdkAvailable: false,
    spaceStates: false,
};
function native() {
    return (0, platform_service_common_1.resolveHybridObject)('PicoSpatial', () => new PicoSpatial_nitro_1.PicoSpatial());
}
function subscribe(register) {
    const hybrid = native();
    if (!hybrid)
        return platform_service_common_1.NULL_SUBSCRIPTION;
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
function getSpaceState() {
    const hybrid = native();
    if (!hybrid || typeof hybrid.getSpaceState !== 'function')
        return 'unknown';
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
function addSpaceStateListener(cb) {
    return subscribe((h) => h.addSpaceStateListener(cb));
}
/** The container mode the app was built with (`containerMode` in the @expo-pico/core plugin). */
function getContainerType() {
    const c = native()?.containerType;
    return c === 'window-container' || c === 'stage' ? c : 'none';
}
function getSpatialCapabilities() {
    return native()?.capabilities ?? NO_CAPABILITIES;
}
function getSpatialSdkVersion() {
    return native()?.spatialSdkVersion ?? null;
}
/** Which SDK classes are linked, keyed by a stable name. Empty without native. */
function getSpatialSdkProbe() {
    return native()?.getSpatialSdkProbe() ?? {};
}
/**
 * Status of the native WindowContainer bridge. Never throws: a missing or
 * outdated native module is reported through `reason`.
 */
function getLayoutBridgeStatus() {
    const hybrid = native();
    if (!hybrid) {
        return unboundStatus('NATIVE_MODULE_UNAVAILABLE: the PicoSpatial HybridObject is not in this binary.');
    }
    if (typeof hybrid.getLayoutBridgeStatus !== 'function') {
        return unboundStatus('NATIVE_BRIDGE_OUTDATED: this binary predates getLayoutBridgeStatus. Rebuild the app.');
    }
    const raw = hybrid.getLayoutBridgeStatus();
    return {
        sdkLinked: raw.sdkLinked === true,
        spatialPlatform: raw.spatialPlatform === true,
        reason: raw.reason ?? null,
        lastError: raw.lastError ?? null,
    };
}
function getSpatialLayoutReadiness() {
    return (0, layout_1.layoutReadinessFromProbe)(getSpatialSdkProbe(), getLayoutBridgeStatus());
}
function unboundStatus(reason) {
    return { sdkLinked: false, spatialPlatform: false, reason, lastError: null };
}
function callWindowContainer(method, id, options) {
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
    if (hybrid[method](id, options.tag) === true)
        return { ok: true };
    const after = getLayoutBridgeStatus();
    return {
        ok: false,
        reason: after.lastError ??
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
function openWindowContainer(id, options = {}) {
    return callWindowContainer('openWindowContainer', id, options);
}
/** Closes the WindowContainer opened with the same `id` and `tag`. */
function closeWindowContainer(id, options = {}) {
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
function getWindowContainerConstraints() {
    const hybrid = native();
    if (!hybrid || typeof hybrid.getWindowContainerConstraints !== 'function')
        return null;
    return hybrid.getWindowContainerConstraints() ?? null;
}
function assertInRange(what, value, min, max) {
    if (value >= min && value <= max)
        return;
    throw (0, platform_service_common_1.invalidArgumentError)(PKG, 'setWindowContainerProperties', `${what} ${value} is outside the ${min} to ${max} dp the OS allows`);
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
async function setWindowContainerProperties(props) {
    const method = 'setWindowContainerProperties';
    const hybrid = native();
    (0, platform_service_common_1.guardService)(hybrid != null, PKG, method);
    const { widthDp, heightDp } = props;
    if (widthDp === undefined && heightDp === undefined && props.minimized === undefined) {
        throw (0, platform_service_common_1.invalidArgumentError)(PKG, method, 'set a size, minimized, or both');
    }
    if ((widthDp === undefined) !== (heightDp === undefined)) {
        throw (0, platform_service_common_1.invalidArgumentError)(PKG, method, 'widthDp and heightDp have to be set together');
    }
    if (widthDp !== undefined && heightDp !== undefined) {
        if (!Number.isInteger(widthDp) || !Number.isInteger(heightDp)) {
            throw (0, platform_service_common_1.invalidArgumentError)(PKG, method, 'widthDp and heightDp have to be whole numbers');
        }
        const limits = hybrid.getWindowContainerConstraints();
        if (limits) {
            assertInRange('widthDp', widthDp, limits.minWidthDp, limits.maxWidthDp);
            assertInRange('heightDp', heightDp, limits.minHeightDp, limits.maxHeightDp);
        }
    }
    await (0, platform_service_common_1.wrapNativeCall)(PKG, method, hybrid.setWindowContainerProperties(props));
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
async function requestFullSpace() {
    (0, platform_service_common_1.guardService)(native() != null, PKG, 'requestFullSpace');
    await (0, platform_service_common_1.wrapNativeCall)(PKG, 'requestFullSpace', native().requestFullSpace());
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
async function exitFullSpace() {
    (0, platform_service_common_1.guardService)(native() != null, PKG, 'exitFullSpace');
    await (0, platform_service_common_1.wrapNativeCall)(PKG, 'exitFullSpace', native().exitFullSpace());
}
function supportState(method) {
    const hybrid = native();
    if (!hybrid || typeof hybrid[method] !== 'function')
        return 'native-module-unavailable';
    return hybrid[method]();
}
// ─── Eye gaze ────────────────────────────────────────────────────────────────
/**
 * Whether eye tracking can deliver data right now, and if not, why. Reads the
 * PICO Spatial SDK's `EyeTrackingProvider.supportState`. The answer changes
 * while the app runs: entering Full Space with {@linkcode requestFullSpace}
 * or granting the permission moves it to `supported`.
 */
function getEyeGazeSupportState() {
    return supportState('getEyeGazeSupportState');
}
/** True when {@linkcode getEyeGazeSupportState} is `supported`. */
function isEyeGazeAvailable() {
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
function addGazeListener(cb) {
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
async function getGazeSnapshot() {
    const hybrid = native();
    if (!hybrid)
        return null;
    const state = getEyeGazeSupportState();
    if (state !== 'supported')
        throw new TrackingUnavailableError_1.TrackingUnavailableError(PKG, 'getGazeSnapshot', state);
    return (await (0, platform_service_common_1.wrapNativeCall)(PKG, 'getGazeSnapshot', hybrid.getGazeSnapshot())) ?? null;
}
// ─── Body tracking ───────────────────────────────────────────────────────────
/**
 * Whether body tracking can deliver data right now, and if not, why. Reads the
 * PICO Spatial SDK's `BodyTrackingProvider.supportState`. Body tracking needs
 * PICO Motion Trackers in Body Tracking mode and the app in Full Space.
 */
function getBodyTrackingSupportState() {
    return supportState('getBodyTrackingSupportState');
}
/** True when {@linkcode getBodyTrackingSupportState} is `supported`. */
function isBodyTrackingAvailable() {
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
function addBodyListener(cb) {
    return subscribe((h) => h.addBodyListener((joints, timestamp) => cb(joints.map((j) => ({
        name: j.name,
        position: [j.position.x, j.position.y, j.position.z],
        rotation: [j.rotation.x, j.rotation.y, j.rotation.z, j.rotation.w],
    })), timestamp)));
}
//# sourceMappingURL=index.js.map