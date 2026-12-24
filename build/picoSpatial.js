"use strict";
// Wrapper over @expo-pico/spatial: window container properties, Full Space,
// eye gaze and body tracking, all backed by the public PICO Spatial SDK 6
// artifacts. Each helper degrades when its surface is unavailable: listeners
// stay quiet, snapshot getters resolve null, async calls resolve to false.
Object.defineProperty(exports, "__esModule", { value: true });
exports.setWindowContainerProperties = setWindowContainerProperties;
exports.onGaze = onGaze;
exports.getGazeSnapshot = getGazeSnapshot;
exports.onBody = onBody;
exports.requestFullSpace = requestFullSpace;
exports.exitFullSpace = exitFullSpace;
const picoCapabilities_1 = require("./picoCapabilities");
const NULL_SUB = { remove: () => { } };
let spatialModuleCache;
function spatial() {
    if (spatialModuleCache !== undefined)
        return spatialModuleCache;
    try {
        spatialModuleCache = require('@expo-pico/spatial');
    }
    catch {
        spatialModuleCache = null;
    }
    return spatialModuleCache;
}
let warnedTable = {};
function warnOnce(feature, reason) {
    if (warnedTable[feature])
        return;
    warnedTable[feature] = true;
    console.warn(`[pico/spatial] ${feature}: ${reason}`);
}
/**
 * Resizes, minimizes or restores the window hosting the app. Resolves false
 * when the Spatial SDK is not linked or `@expo-pico/spatial` rejects, for
 * example for a size outside the OS limits.
 */
async function setWindowContainerProperties(props) {
    if (!(0, picoCapabilities_1.getPicoCapabilities)().windowContainer) {
        warnOnce('windowContainer', 'PICO Spatial SDK is not linked, so the manifest <layout> size applies. Set enableSpatialSdk: true on the @expo-pico/spatial plugin to resize at runtime.');
        return false;
    }
    try {
        await spatial().setWindowContainerProperties(props);
        return true;
    }
    catch {
        return false;
    }
}
// Not gated on getPicoCapabilities(): that snapshot is cached, and eye
// tracking becomes supported later, once the app is in Full Space and the
// permission is granted. A listener registered early starts receiving then.
function onGaze(cb) {
    try {
        const s = spatial();
        const sub = s.addGazeListener?.(cb);
        return sub && typeof sub.remove === 'function' ? sub : NULL_SUB;
    }
    catch {
        return NULL_SUB;
    }
}
/** Latest gaze frame, or null when eye tracking is unavailable or has no frame yet. */
async function getGazeSnapshot() {
    try {
        return (await spatial()?.getGazeSnapshot?.()) ?? null;
    }
    catch {
        return null;
    }
}
function onBody(cb) {
    try {
        const sub = spatial()?.addBodyListener?.(cb);
        return sub && typeof sub.remove === 'function' ? sub : NULL_SUB;
    }
    catch {
        return NULL_SUB;
    }
}
// ───────── Space transitions ─────────
// Eye and body tracking only report `supported` in Full Space, so the cached
// capability snapshot is rebuilt after each transition.
async function changeSpace(method) {
    if (!(0, picoCapabilities_1.getPicoCapabilities)().windowContainer)
        return false;
    try {
        await spatial()[method]();
        return true;
    }
    catch {
        return false;
    }
    finally {
        (0, picoCapabilities_1.refreshPicoCapabilities)();
    }
}
/** Asks PICO OS for Full Space. Resolves true once the OS allows it. */
function requestFullSpace() {
    return changeSpace('requestFullSpace');
}
/** Leaves the Full Space `requestFullSpace` entered. */
function exitFullSpace() {
    return changeSpace('exitFullSpace');
}
//# sourceMappingURL=picoSpatial.js.map