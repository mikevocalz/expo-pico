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
exports.getContainerType = getContainerType;
exports.getSpatialCapabilities = getSpatialCapabilities;
exports.getSpatialSdkVersion = getSpatialSdkVersion;
exports.getSpatialSdkProbe = getSpatialSdkProbe;
exports.getLayoutBridgeStatus = getLayoutBridgeStatus;
exports.getSpatialLayoutReadiness = getSpatialLayoutReadiness;
exports.openWindowContainer = openWindowContainer;
exports.closeWindowContainer = closeWindowContainer;
exports.createSpatialAnchor = createSpatialAnchor;
exports.setWindowContainerProperties = setWindowContainerProperties;
exports.requestFullSpace = requestFullSpace;
exports.getEyeGazeSupportState = getEyeGazeSupportState;
exports.isEyeGazeAvailable = isEyeGazeAvailable;
exports.addGazeListener = addGazeListener;
exports.getGazeSnapshot = getGazeSnapshot;
exports.getSceneMesh = getSceneMesh;
exports.addSceneMeshUpdateListener = addSceneMeshUpdateListener;
exports.isSceneMeshAvailable = isSceneMeshAvailable;
exports.addFaceListener = addFaceListener;
exports.isFaceTrackingAvailable = isFaceTrackingAvailable;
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
    spaceStates: false,
    spatialAnchors: false,
    sceneUnderstanding: false,
    passthrough: false,
    handTracking: false,
    spatialSdkAvailable: false,
};
function native() {
    return (0, platform_service_common_1.resolveHybridObject)('PicoSpatial', () => new PicoSpatial_nitro_1.PicoSpatial());
}
function toTypedMesh(raw) {
    return {
        vertices: new Float32Array(raw.vertices),
        indices: new Uint32Array(raw.indices),
        normals: raw.normals ? new Float32Array(raw.normals) : undefined,
    };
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
 * Configured starting space state; live space transitions are not implemented.
 *
 * - 'shared-space': other apps visible; this one runs in a WindowContainer
 * - 'full-space': exclusive use of the spatial environment
 * - 'unknown': not PICO OS 6, or not yet determined
 */
function getSpaceState() {
    const s = native()?.spaceState;
    return s === 'shared-space' || s === 'full-space' ? s : 'unknown';
}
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
 * Opens a PICO OS 6 WindowContainer named `id` hosting the app's current
 * activity. On PICO OS 5, phones, or builds without the Spatial SDK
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
// ─── Spatial anchors ─────────────────────────────────────────────────────────
/**
 * Creates a spatial anchor at the given pose.
 *
 * The current native bridge rejects with NOT_IMPLEMENTED. Installing an SDK
 * or enabling plugin flags does not implement this API. A missing native
 * module still rejects with SERVICE_UNAVAILABLE.
 */
async function createSpatialAnchor(pose) {
    (0, platform_service_common_1.guardService)(native() != null, PKG, 'createSpatialAnchor');
    const result = await (0, platform_service_common_1.wrapNativeCall)(PKG, 'createSpatialAnchor', native().createSpatialAnchor(pose));
    return {
        anchorId: result.anchorId || result.id || 'unknown',
        persisted: result.persisted,
    };
}
async function setWindowContainerProperties(props) {
    (0, platform_service_common_1.guardService)(native() != null, PKG, 'setWindowContainerProperties');
    await (0, platform_service_common_1.wrapNativeCall)(PKG, 'setWindowContainerProperties', native().setWindowContainerProperties(props));
}
async function requestFullSpace() {
    (0, platform_service_common_1.guardService)(native() != null, PKG, 'requestFullSpace');
    await (0, platform_service_common_1.wrapNativeCall)(PKG, 'requestFullSpace', native().requestFullSpace());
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
 * while the app runs: entering Full Space or granting the permission moves it
 * to `supported`.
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
// ─── Scene mesh ──────────────────────────────────────────────────────────────
/**
 * Current scene mesh. Native returns flat number arrays; they are normalised
 * here to Float32Array / Uint32Array.
 *
 * The current native bridge rejects with NOT_IMPLEMENTED. A missing native
 * module rejects with SERVICE_UNAVAILABLE.
 */
async function getSceneMesh() {
    // Let the native method distinguish unfinished wiring from a missing SDK.
    // A false capability flag alone does not mean the SDK is absent.
    (0, platform_service_common_1.guardService)(native() != null, PKG, 'getSceneMesh');
    const raw = await (0, platform_service_common_1.wrapNativeCall)(PKG, 'getSceneMesh', native().getSceneMesh());
    return toTypedMesh(raw);
}
/** Payload is normalised to typed arrays before the callback fires. */
function addSceneMeshUpdateListener(cb) {
    return subscribe((h) => h.addSceneMeshUpdateListener((raw) => cb(toTypedMesh(raw))));
}
function isSceneMeshAvailable() {
    return native()?.sceneMeshAvailable ?? false;
}
// ─── Face tracking ───────────────────────────────────────────────────────────
/** Returns a removable subscription. Native delivery is not implemented, so it never fires. */
function addFaceListener(cb) {
    return subscribe((h) => h.addFaceListener(cb));
}
function isFaceTrackingAvailable() {
    return native()?.faceTrackingAvailable ?? false;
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