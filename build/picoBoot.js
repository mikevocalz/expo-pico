"use strict";
// Boot-time wiring. Call once from app/_layout.tsx inside a useEffect.
//
// 1. Builds the capability cache: synchronous probes against every
//    expo-pico-* package, then @expo-pico/core's asynchronous check for
//    handTracking and passthrough. Later getPicoCapabilities() calls return
//    this snapshot, so UI surfaces can read it without probing again.
// 2. Logs the capability table once in dev builds.
// 3. Applies the requested window size or minimized state with
//    setWindowContainerProperties. Resolves false, and the manifest
//    <layout> size stays, when the Spatial SDK is not linked.
Object.defineProperty(exports, "__esModule", { value: true });
exports.bootPico = bootPico;
const picoCapabilities_1 = require("./picoCapabilities");
const picoSpatial_1 = require("./picoSpatial");
let booted = false;
async function bootPico(options = {}) {
    if (booted) {
        return (0, picoCapabilities_1.loadPicoCapabilities)();
    }
    booted = true;
    const caps = await (0, picoCapabilities_1.loadPicoCapabilities)();
    if (__DEV__)
        (0, picoCapabilities_1.logPicoCapabilities)();
    // Not awaited: boot does not wait on the window call, which resolves false
    // instead of rejecting.
    if (Object.keys(options).length > 0) {
        void (0, picoSpatial_1.setWindowContainerProperties)(options);
    }
    return caps;
}
//# sourceMappingURL=picoBoot.js.map