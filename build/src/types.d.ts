/** One or both controllers, for `pulseHaptic()`. */
export type HapticHand = 'left' | 'right' | 'both';
export interface ExpoPicoHapticsModuleInterface {
    hapticsAvailable: boolean;
    pulseHaptic(hand: HapticHand, amplitude: number, durationMs: number): Promise<void>;
    isHapticsAvailable(): boolean;
}
export type PicoSpatialMode = '2d' | 'windowed' | 'shared-space' | 'full-space' | 'immersive' | 'volume';
export type PicoTargetProfileRuntime = 'legacy' | 'pico4' | 'pico4ultra' | 'swan' | 'unknown';
/**
 * Active PICO XR platform mode (runtime view of the plugin-time `xrMode`
 * option). Mirrors the native `PicoXRPlatform` enum.
 *   - `mobile`:    Standard Android; no PICO runtime registered.
 *   - `pico-os5`:  Standard PICO OS 6 runtime active.
 *   - `pico-swan`: Project Swan / next-gen spatial runtime active.
 *   - `quest`:     Meta Horizon OS `quest` flavor; no PICO runtime.
 */
export type PicoXRMode = 'mobile' | 'pico-os5' | 'pico-swan' | 'quest';
export type PicoAppType = 'vr' | 'mr' | '2d';
export interface PicoRuntimeInfo {
    isPicoBuild: boolean;
    isPicoDevice: boolean;
    spatialMode: PicoSpatialMode;
    targetProfile: PicoTargetProfileRuntime;
    containerMode: 'window-container' | 'stage' | 'none';
    xrMode: PicoXRMode;
    appType: PicoAppType;
    picoAppId: string | null;
    picoAppKey: string | null;
    /** True when `platformService.picoAppId` or `picoAppKey` (or their foreign siblings) is set. */
    hasPlatformIdentity: boolean;
    /** True when both `picoMerchantId` and `picoPayKey` are set (one region is enough). */
    hasIapIdentity: boolean;
    picoOsVersion: string | null;
    deviceModel: string | null;
    emulatorOptimizations: boolean;
    swanRuntimeInitialized: boolean;
    os5RuntimeInitialized: boolean;
    /** True when any PICO Platform SDK class resolves on the runtime classpath. */
    platformSdkPresent: boolean;
    /** SDK version read from `com.pvr.platform.sdk.BuildConfig.VERSION_NAME`, or null. */
    platformSdkVersion: string | null;
}
/**
 * Fine-grained per-surface PICO Platform SDK probe report. Each key is
 * a sibling-package domain (`account`, `iap`, ...); values are `true`
 * when the corresponding SDK class resolves on the classpath.
 */
export type PicoPlatformSdkProbe = Record<'account' | 'iap' | 'achievements' | 'leaderboards' | 'rooms' | 'social' | 'subscription' | 'notifications', boolean>;
export interface ExpoPicoModuleInterface {
    isPicoBuild: boolean;
    isPicoDevice: boolean;
    spatialMode: string;
    targetProfile: string;
    containerMode: string;
    xrMode: string;
    appType: string;
    picoAppId: string | null;
    picoAppKey: string | null;
    hasPlatformIdentity: boolean;
    hasIapIdentity: boolean;
    picoOsVersion: string | null;
    deviceModel: string | null;
    emulatorOptimizations: boolean;
    swanRuntimeInitialized: boolean;
    os5RuntimeInitialized: boolean;
    platformSdkPresent: boolean;
    platformSdkVersion: string | null;
    declaredCapabilities: PicoDeclaredCapabilities;
    declaredRefreshRates: number[];
    declaredTargetDevices: string[];
    hasSystemFeature(name: string): Promise<boolean>;
    getDeclaredFeatures(): Promise<DeclaredFeature[]>;
    getDeclaredPermissions(): Promise<DeclaredPermission[]>;
    getPlatformSdkProbe(): Promise<PicoPlatformSdkProbe>;
    getCapabilitySnapshot(): Promise<PicoCapabilitySnapshotEntry[]>;
    isCapabilityAvailable(name: PicoCapabilityName): Promise<boolean | null>;
}
export interface DeclaredFeature {
    name: string;
    required: boolean;
    glEsVersion?: string;
}
export interface DeclaredPermission {
    name: string;
    granted: boolean;
}
/**
 * Severity of a diagnostic finding. `ok` means the check passed;
 * `info` is an informational note; `warning` is a likely misconfig that
 * will still run; `error` is a state that will definitely fail at
 * runtime.
 */
export type DiagnosticSeverity = 'ok' | 'info' | 'warning' | 'error';
export interface DiagnosticFinding {
    /** Stable identifier — safe to branch on in code. */
    id: string;
    severity: DiagnosticSeverity;
    /** One-line human-readable summary. */
    message: string;
    /** Optional remediation hint. */
    hint?: string;
}
export interface PicoDiagnosticsReport {
    /** Summary booleans derived from the findings. */
    summary: {
        hasError: boolean;
        hasWarning: boolean;
        declaredFeatureCount: number;
        declaredPermissionCount: number;
        missingSystemFeatureCount: number;
    };
    /** Detail — ordered by severity then id. */
    findings: DiagnosticFinding[];
    /** Raw PackageManager output so consumers can build their own views. */
    raw: {
        declaredFeatures: DeclaredFeature[];
        declaredPermissions: DeclaredPermission[];
        systemFeatureHits: Record<string, boolean>;
    };
}
/**
 * Stable names for every PICO capability the plugin can declare. Matches
 * `PicoCapabilityOptions` keys on the plugin side.
 */
export type PicoCapabilityName = 'handTracking' | 'passthrough' | 'sceneUnderstanding' | 'eyeTracking' | 'faceTracking' | 'bodyTracking' | 'spatialAudio' | 'foveatedRendering' | 'highSamplingRateSensors' | 'boundary' | 'sceneMesh' | 'picoSenseController' | 'motionTracker' | 'controllerHaptics' | 'openXrLoader' | 'developerTools' | 'entitlementCheck';
/** Read-only mirror of the prebuild-declared capability flags. */
export type PicoDeclaredCapabilities = {
    handTracking: boolean;
    passthrough: boolean;
    sceneUnderstanding: boolean;
    eyeTracking: boolean;
    faceTracking: boolean;
    bodyTracking: boolean;
    spatialAudio: boolean;
    foveatedRendering: boolean;
    highSamplingRateSensors: boolean;
    boundary: boolean;
    sceneMesh: boolean;
    picoSenseController: boolean;
    motionTracker: boolean;
    controllerHaptics: boolean;
    openXrLoader: boolean;
    ndkAbiFilters: boolean;
    developerTools: boolean;
    entitlementCheck: boolean;
};
/**
 * Per-capability three-layer snapshot:
 *   - `declared`:               was it flipped on at prebuild?
 *   - `systemFeatureAvailable`: does the device report it? (null when no feature key)
 *   - `sdkAvailable`:           did a PICO SDK class resolve on the classpath? For
 *                               passthrough, hand tracking, foveated rendering and
 *                               controller haptics: does the linked Viro renderer
 *                               build have the call?
 *   - `fullyAvailable`:         all three green and this package implements the
 *                               capability — safe to use the runtime API.
 */
export interface PicoCapabilitySnapshotEntry {
    name: PicoCapabilityName;
    declared: boolean;
    systemFeature: string | null;
    systemFeatureAvailable: boolean | null;
    sdkClassFound: string | null;
    sdkAvailable: boolean;
    fullyAvailable: boolean;
}
export type PicoFoveationLevel = 'off' | 'low' | 'medium' | 'high' | 'dynamic';
export interface PicoHighRateSensor {
    type: 'accelerometer' | 'gyroscope' | 'magnetometer';
    vendor: string;
    name: string;
    maxHz: number;
    minDelayMicros: number;
}
//# sourceMappingURL=types.d.ts.map