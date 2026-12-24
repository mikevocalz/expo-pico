"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPicoRuntimeAdapter = getPicoRuntimeAdapter;
const hybrid_1 = require("./hybrid");
/**
 * Nitro-backed replacement for the former Expo Modules default export.
 *
 * Keeps the shape the rest of the package consumes: sync properties and
 * `| null` where the Nitro spec has optionals. The undefined/null translation
 * happens here and nowhere else.
 */
function core() {
    return (0, hybrid_1.resolvePicoCore)();
}
function runtime() {
    return (0, hybrid_1.resolvePicoRuntime)();
}
/** The PicoRuntime HybridObject, or null when the native library is absent. */
function getPicoRuntimeAdapter() {
    return runtime();
}
const nn = (v) => (v === undefined ? null : v);
const UNAVAILABLE = 'PICO native library not present in this build';
function requireRuntime() {
    const r = runtime();
    if (!r)
        throw new Error(UNAVAILABLE);
    return r;
}
const EMPTY_CAPABILITIES = {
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
};
const ExpoPicoModule = {
    // ── Build + device identity ───────────────────────────────────────────────
    get isPicoBuild() {
        return core()?.isPicoBuild ?? false;
    },
    get isPicoDevice() {
        return core()?.isPicoDevice ?? false;
    },
    get spatialMode() {
        return core()?.spatialMode ?? 'none';
    },
    get targetProfile() {
        return core()?.targetProfile ?? 'unknown';
    },
    get containerMode() {
        return core()?.containerMode ?? 'none';
    },
    get xrMode() {
        return core()?.xrMode ?? 'mobile';
    },
    get appType() {
        return core()?.appType ?? '2d';
    },
    get picoAppId() {
        return nn(core()?.picoAppId);
    },
    get picoAppKey() {
        return nn(core()?.picoAppKey);
    },
    get hasPlatformIdentity() {
        return core()?.hasPlatformIdentity ?? false;
    },
    get hasIapIdentity() {
        return core()?.hasIapIdentity ?? false;
    },
    get picoOsVersion() {
        return nn(core()?.picoOsVersion);
    },
    get deviceModel() {
        return nn(core()?.deviceModel);
    },
    get emulatorOptimizations() {
        return core()?.emulatorOptimizations ?? false;
    },
    get swanRuntimeInitialized() {
        return core()?.swanRuntimeInitialized ?? false;
    },
    get os5RuntimeInitialized() {
        return core()?.os5RuntimeInitialized ?? false;
    },
    // ── Platform SDK reflection probe ─────────────────────────────────────────
    get platformSdkPresent() {
        return core()?.platformSdkPresent ?? false;
    },
    get platformSdkVersion() {
        return nn(core()?.platformSdkVersion);
    },
    // ── Prebuild-declared config ──────────────────────────────────────────────
    get declaredCapabilities() {
        return core()?.declaredCapabilities ?? EMPTY_CAPABILITIES;
    },
    get declaredRefreshRates() {
        return core()?.declaredRefreshRates ?? [];
    },
    get declaredTargetDevices() {
        return core()?.declaredTargetDevices ?? [];
    },
    // ── Runtime introspection ─────────────────────────────────────────────────
    async hasSystemFeature(name) {
        return (await core()?.hasSystemFeature(name)) ?? false;
    },
    async getDeclaredFeatures() {
        return (await core()?.getDeclaredFeatures()) ?? [];
    },
    async getDeclaredPermissions() {
        return (await core()?.getDeclaredPermissions()) ?? [];
    },
    async getPlatformSdkProbe() {
        return (await core()?.getPlatformSdkProbe()) ?? {};
    },
    async enterImmersiveScene() {
        return (await core()?.enterImmersiveScene()) ?? false;
    },
    async exitImmersiveScene() {
        return (await core()?.exitImmersiveScene()) ?? false;
    },
    async requestImmersivePermission(permission) {
        return (await core()?.requestImmersivePermission(permission)) ?? 'no_immersive_activity';
    },
    async hasImmersiveActivity() {
        return (await core()?.hasImmersiveActivity()) ?? false;
    },
    async getCapabilitySnapshot() {
        const entries = (await core()?.getCapabilitySnapshot()) ?? [];
        // The spec uses optionals; types.ts uses nulls. Normalise per entry —
        // scalars are handled by nn() but nested structs need mapping.
        return entries.map((e) => ({
            name: e.name,
            declared: e.declared,
            systemFeature: nn(e.systemFeature),
            systemFeatureAvailable: nn(e.systemFeatureAvailable),
            sdkClassFound: nn(e.sdkClassFound),
            sdkAvailable: e.sdkAvailable,
            fullyAvailable: e.fullyAvailable,
        }));
    },
    async isCapabilityAvailable(name) {
        return nn(await core()?.isCapabilityAvailable(name));
    },
    // ── XR display ────────────────────────────────────────────────────────────
    async getSupportedRefreshRates() {
        return nn(await runtime()?.getSupportedRefreshRates());
    },
    async setFoveationLevel(level) {
        return requireRuntime().setFoveationLevel(level);
    },
    async setPassthroughEnabled(enabled) {
        return requireRuntime().setPassthroughEnabled(enabled);
    },
    async isPassthroughActive() {
        return nn(await runtime()?.isPassthroughActive());
    },
    // ── Hand tracking ─────────────────────────────────────────────────────────
    async enableHandTracking() {
        return requireRuntime().enableHandTracking();
    },
    async disableHandTracking() {
        return requireRuntime().disableHandTracking();
    },
    // ── Controller haptics ────────────────────────────────────────────────────
    async triggerHaptic(hand, amplitude, durationMs) {
        return requireRuntime().triggerHaptic(hand, amplitude, durationMs);
    },
    // ── Sensors ───────────────────────────────────────────────────────────────
    async getHighRateSensors() {
        return (await runtime()?.getHighRateSensors()) ?? [];
    },
};
exports.default = ExpoPicoModule;
//# sourceMappingURL=ExpoPicoModule.js.map