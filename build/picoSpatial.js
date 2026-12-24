"use strict";
// Wrapper over @expo-pico/spatial: window container resize, eye gaze, scene
// mesh, face tracking, body tracking. Eye gaze and body tracking are backed
// by the public PICO Spatial SDK 6 tracking artifact; the other surfaces
// have no native implementation yet. Each helper degrades when its surface
// is unavailable: listeners stay quiet, snapshot getters resolve null, async
// calls resolve to false.
Object.defineProperty(exports, "__esModule", { value: true });
exports.setWindowContainerProperties = setWindowContainerProperties;
exports.onGaze = onGaze;
exports.getGazeSnapshot = getGazeSnapshot;
exports.getSceneMesh = getSceneMesh;
exports.onSceneMeshUpdate = onSceneMeshUpdate;
exports.onFace = onFace;
exports.onBody = onBody;
exports.requestFullSpace = requestFullSpace;
exports.createAnchor = createAnchor;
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
async function setWindowContainerProperties(props) {
    if (!(0, picoCapabilities_1.getPicoCapabilities)().windowContainer) {
        warnOnce('windowContainer', 'Spatial SDK AAR not on classpath. Manifest <layout> defaults apply on first install; subsequent launches use Pico spatial-container cache. Drop pico-spatial-sdk-*.aar into android/app/libs/ to enable runtime resize.');
        return false;
    }
    try {
        const s = spatial();
        await s.setWindowContainerProperties?.(props);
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
async function getSceneMesh() {
    if (!(0, picoCapabilities_1.getPicoCapabilities)().sceneMesh) {
        warnOnce('sceneMesh', 'Spatial SDK AAR not on classpath — room mesh unavailable.');
        return null;
    }
    try {
        return (await spatial()?.getSceneMesh?.()) ?? null;
    }
    catch {
        return null;
    }
}
function onSceneMeshUpdate(cb) {
    if (!(0, picoCapabilities_1.getPicoCapabilities)().sceneMesh)
        return NULL_SUB;
    try {
        const sub = spatial()?.addSceneMeshUpdateListener?.(cb);
        return sub && typeof sub.remove === 'function' ? sub : NULL_SUB;
    }
    catch {
        return NULL_SUB;
    }
}
function onFace(cb) {
    if (!(0, picoCapabilities_1.getPicoCapabilities)().faceTracking) {
        warnOnce('faceTracking', 'Spatial SDK AAR not on classpath — face blendshapes unavailable.');
        return NULL_SUB;
    }
    try {
        const sub = spatial()?.addFaceListener?.(cb);
        return sub && typeof sub.remove === 'function' ? sub : NULL_SUB;
    }
    catch {
        return NULL_SUB;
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
async function requestFullSpace() {
    if (!(0, picoCapabilities_1.getPicoCapabilities)().windowContainer)
        return false;
    try {
        await spatial()?.requestFullSpace?.();
        return true;
    }
    catch {
        return false;
    }
}
async function createAnchor(pose) {
    if (!(0, picoCapabilities_1.getPicoCapabilities)().windowContainer)
        return null;
    try {
        const result = await spatial()?.createSpatialAnchor?.(pose);
        return result ?? null;
    }
    catch {
        return null;
    }
}
//# sourceMappingURL=picoSpatial.js.map