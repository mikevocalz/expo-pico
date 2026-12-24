"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PICO_OPTION_DEFAULTS = exports.PICO_SWAN_DEFAULTS = exports.PICO_PLATFORM_SERVICE_DEFAULTS = void 0;
exports.resolveOptions = resolveOptions;
exports.isPlaceholderAppId = isPlaceholderAppId;
exports.resolveTargetProfile = resolveTargetProfile;
exports.xrModeToNativeEnum = xrModeToNativeEnum;
const withPicoAppFunctions_1 = require("./withPicoAppFunctions");
/**
 * Default resolved platform-service state for an app with no identity
 * wired. `declareActivities` is `false` here because the resolver
 * activates it only when `hasIdentity` is true (no point declaring
 * login/browser activities for an app that cannot authenticate).
 */
exports.PICO_PLATFORM_SERVICE_DEFAULTS = {
    picoAppId: null,
    picoAppKey: null,
    picoMerchantId: null,
    picoPayKey: null,
    foreign: {
        picoAppId: null,
        picoAppKey: null,
        picoMerchantId: null,
        picoPayKey: null,
    },
    declareActivities: false,
    services: null,
    hasIdentity: false,
    hasIapIdentity: false,
};
exports.PICO_SWAN_DEFAULTS = {
    swanRuntimeProject: null,
    swanSdkArtifact: null,
    declareSpatialContainerCategory: true,
    swanMinSdkVersion: 33,
    scaffoldSwanSourceSet: false,
};
exports.PICO_OPTION_DEFAULTS = {
    enabled: true,
    isPicoEnabled: true,
    picoAppId: '',
    buildVariant: 'pico',
    xrMode: 'pico-os5',
    picoSwan: exports.PICO_SWAN_DEFAULTS,
    appType: 'vr',
    platformService: exports.PICO_PLATFORM_SERVICE_DEFAULTS,
    targetProfile: 'auto',
    targetDevices: [],
    spatialMode: '2d',
    defaultContainerMode: 'none',
    defaultWidth: null,
    defaultHeight: null,
    minWidth: null,
    minHeight: null,
    allowBackup: false,
    handTracking: false,
    passthrough: false,
    sceneUnderstanding: false,
    spatialData: false,
    entitlementCheck: false,
    eyeTracking: false,
    faceTracking: false,
    bodyTracking: false,
    spatialAudio: false,
    foveatedRendering: false,
    highSamplingRateSensors: false,
    refreshRates: [],
    boundary: false,
    sceneMesh: false,
    picoSenseController: false,
    motionTracker: false,
    controllerHaptics: false,
    ndkAbiFilters: true,
    openXrLoaderDeclaration: true,
    viroRendererOverlay: false,
    openXrLoaderOverlay: true,
    developerTools: false,
    enableEmulatorOptimizations: false,
    minSdkVersion: 32,
    targetSdkVersion: 34,
    windows: { translucentMainWindow: true, panelActivity: true },
    appFunctions: [],
};
/**
 * Options that configure the Meta Horizon `quest` flavor. They belong on the
 * `expo-horizon-core` plugin entry; core no longer owns that flavor.
 */
const QUEST_OPTION_KEYS = [
    'metaLayoutSdk',
    'detailPanel',
    'storeDeviceTargets',
    'questRemovePermissions',
    'questRemoveFeatures',
    'questExcludeDependencies',
];
function resolveOptions(options = {}) {
    const misplaced = QUEST_OPTION_KEYS.filter((key) => key in options);
    if (misplaced.length > 0) {
        throw new Error(`[expo-pico-core] ${misplaced.join(', ')} configure the Meta Horizon quest flavor. ` +
            'Move them to the expo-horizon-core plugin entry.');
    }
    assertRealAppId('picoAppId', options.picoAppId);
    assertRealAppId('platformService.picoAppId', options.platformService?.picoAppId);
    assertRealAppId('platformService.foreign.picoAppId', options.platformService?.foreign?.picoAppId);
    const platformService = resolvePlatformServiceOptions(options.platformService, 
    /* legacyPicoAppId */ options.picoAppId);
    // XR rendering must work without a PICO Platform Services account. The
    // native build flavor is an explicit choice, not a side effect of PPS
    // identity; account, achievements and IAP remain gated separately.
    const buildVariant = options.buildVariant ?? exports.PICO_OPTION_DEFAULTS.buildVariant;
    const isPicoEnabled = buildVariant !== 'mobile';
    const defaultXrMode = buildVariant === 'mobile' ? 'mobile' : 'pico-os5';
    const swan = {
        ...exports.PICO_SWAN_DEFAULTS,
        ...(options.picoSwan ?? {}),
        swanRuntimeProject: options.picoSwan?.swanRuntimeProject !== undefined
            ? (options.picoSwan.swanRuntimeProject ?? null)
            : exports.PICO_SWAN_DEFAULTS.swanRuntimeProject,
        swanSdkArtifact: options.picoSwan?.swanSdkArtifact !== undefined
            ? (options.picoSwan.swanSdkArtifact ?? null)
            : exports.PICO_SWAN_DEFAULTS.swanSdkArtifact,
    };
    const xrMode = options.xrMode ?? defaultXrMode;
    // The launcher contract follows XR mode, not PPS identity. The user can
    // still explicitly select vr/mr for diagnostic coverage on mobile builds.
    const appType = options.appType ?? (xrMode === 'mobile' ? '2d' : 'vr');
    // When xrMode is 'pico-swan', lift minSdkVersion floor to Swan's
    // documented requirement unless the user explicitly overrides it.
    const minSdkVersion = options.minSdkVersion ??
        (xrMode === 'pico-swan' ? swan.swanMinSdkVersion : exports.PICO_OPTION_DEFAULTS.minSdkVersion);
    // Toolchain / loader defaults. When the build is an
    // immersive PICO build, default to ABI-filtered arm64 and declare the
    // OpenXR loader. Mobile builds keep both off to stay ABI-flexible and
    // avoid an unused loader declaration.
    const ndkAbiFilters = options.ndkAbiFilters ?? xrMode !== 'mobile';
    const openXrLoaderDeclaration = options.openXrLoaderDeclaration ?? xrMode !== 'mobile';
    // Opt-in, and never on the mobile flavor: it replaces a library the app got
    // from another package, so it should not happen because someone set xrMode.
    const canOverlay = xrMode !== 'mobile' && buildVariant !== 'mobile';
    const viroRendererOverlay = (options.viroRendererOverlay ?? false) && canOverlay;
    const openXrLoaderOverlay = (options.openXrLoaderOverlay ?? true) && canOverlay;
    return {
        ...exports.PICO_OPTION_DEFAULTS,
        ...options,
        // `...options` copies an explicit `picoAppId: undefined` (an unset env var
        // in app.config) over the default; withPicoStrings needs a string.
        picoAppId: nonEmpty(options.picoAppId) ?? '',
        isPicoEnabled,
        buildVariant,
        xrMode,
        picoSwan: swan,
        appType,
        platformService,
        minSdkVersion,
        ndkAbiFilters,
        openXrLoaderDeclaration,
        viroRendererOverlay,
        openXrLoaderOverlay,
        targetDevices: options.targetDevices ?? exports.PICO_OPTION_DEFAULTS.targetDevices,
        appFunctions: (0, withPicoAppFunctions_1.resolveAppFunctions)(options.appFunctions),
        windows: {
            translucentMainWindow: options.windows?.translucentMainWindow ??
                exports.PICO_OPTION_DEFAULTS.windows.translucentMainWindow,
            panelActivity: options.windows?.panelActivity ?? exports.PICO_OPTION_DEFAULTS.windows.panelActivity,
        },
        defaultWidth: resolvePanelDimension('defaultWidth', options.defaultWidth),
        defaultHeight: resolvePanelDimension('defaultHeight', options.defaultHeight),
        minWidth: resolvePanelDimension('minWidth', options.minWidth),
        minHeight: resolvePanelDimension('minHeight', options.minHeight),
        allowBackup: options.allowBackup ?? exports.PICO_OPTION_DEFAULTS.allowBackup,
        // Copy refreshRates to avoid mutating user input, and filter out
        // non-positive / non-finite entries that would produce invalid
        // meta-data values.
        refreshRates: (options.refreshRates ?? exports.PICO_OPTION_DEFAULTS.refreshRates)
            .filter((hz) => Number.isFinite(hz) && hz > 0)
            .map((hz) => Math.round(hz)),
    };
}
/**
 * Resolve platform-service identity. Falls back to top-level `picoAppId`
 * (the legacy field already in `PicoPluginOptions`) when
 * `platformService.picoAppId` is not provided, so apps that only use the
 * legacy surface keep working without changes.
 */
function resolvePlatformServiceOptions(options, legacyPicoAppId) {
    const raw = options ?? {};
    const foreignRaw = raw.foreign ?? {};
    const picoAppId = nonEmpty(raw.picoAppId) ?? nonEmpty(legacyPicoAppId);
    const picoAppKey = nonEmpty(raw.picoAppKey);
    const picoMerchantId = nonEmpty(raw.picoMerchantId);
    const picoPayKey = nonEmpty(raw.picoPayKey);
    const foreign = {
        picoAppId: nonEmpty(foreignRaw.picoAppId),
        picoAppKey: nonEmpty(foreignRaw.picoAppKey),
        picoMerchantId: nonEmpty(foreignRaw.picoMerchantId),
        picoPayKey: nonEmpty(foreignRaw.picoPayKey),
    };
    const hasIdentity = Boolean(picoAppId ||
        picoAppKey ||
        foreign.picoAppId ||
        foreign.picoAppKey ||
        picoMerchantId ||
        picoPayKey ||
        foreign.picoMerchantId ||
        foreign.picoPayKey);
    const hasIapIdentity = Boolean((picoMerchantId && picoPayKey) || (foreign.picoMerchantId && foreign.picoPayKey));
    return {
        picoAppId,
        picoAppKey,
        picoMerchantId,
        picoPayKey,
        foreign,
        declareActivities: raw.declareActivities ?? hasIdentity,
        services: raw.services && raw.services.length > 0
            ? [...new Set(raw.services)].sort()
            : null,
        hasIdentity,
        hasIapIdentity,
    };
}
/**
 * Values that stand in for a PICO app ID in docs, templates and samples. PICO
 * OS ends an app at launch when its ID is not registered for the package
 * (docs/PICO-ENTITLEMENT-BLOCKS-LAUNCH.md), so a build carrying one of these
 * can never run; prebuild stops instead.
 */
const PLACEHOLDER_APP_IDS = new Set([
    '1234567',
    '12345678',
    '123456789',
    '1234567890',
    'my-app',
    'your-pico-app-id',
    'your_pico_app_id',
    'replace_with_pico_app_id',
    'replace-with-pico-app-id',
    'ci-placeholder-app-id',
]);
const PLACEHOLDER_APP_ID_PATTERN = /^(?:0+|x+|<.*>|\$\{.*\}|(?:your|replace|placeholder|changeme|todo|insert)\b.*)$/i;
/** True when `value` is a stand-in such as `1234567` or `your-pico-app-id`. */
function isPlaceholderAppId(value) {
    const id = value.trim();
    return PLACEHOLDER_APP_IDS.has(id.toLowerCase()) || PLACEHOLDER_APP_ID_PATTERN.test(id);
}
function assertRealAppId(field, value) {
    const id = nonEmpty(value);
    if (id === null || !isPlaceholderAppId(id))
        return;
    throw new Error(`[expo-pico-core] ${field} is set to the placeholder ${JSON.stringify(id)}. PICO OS ` +
        'closes an app at launch unless its app ID is registered for the package in the ' +
        'PICO Developer Console. Set ' +
        field +
        ' to that ID (for example from the PICO_APP_ID environment variable), or leave it ' +
        'unset: the pico flavor still builds, but PICO OS will not launch it on a headset.');
}
/**
 * A panel dimension option, or `null` when unset or blank. Anything but a
 * positive dp string stops prebuild here, with the option's name, instead of
 * failing later in the Gradle resource step.
 */
function resolvePanelDimension(field, value) {
    if (value == null)
        return null;
    if (typeof value === 'string') {
        const dimension = value.trim();
        if (dimension === '')
            return null;
        if (/^\d+(?:\.\d+)?dp$/.test(dimension) && parseFloat(dimension) > 0)
            return dimension;
    }
    throw new Error(`[expo-pico-core] ${field} must be a positive dp dimension such as "640dp", got ${JSON.stringify(value)}.`);
}
function nonEmpty(value) {
    if (value == null)
        return null;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
}
/**
 * Resolve the effective target profile from options.
 * When 'auto', infer from targetDevices, then from xrMode.
 */
function resolveTargetProfile(options) {
    if (options.targetProfile !== 'auto') {
        return options.targetProfile;
    }
    const devices = options.targetDevices;
    if (devices.includes('swan'))
        return 'swan';
    if (devices.includes('pico-4-ultra'))
        return 'pico4ultra';
    if (devices.includes('pico-4'))
        return 'pico4';
    if (devices.includes('neo3'))
        return 'legacy';
    // When no devices are listed, fall back to xrMode-derived guess.
    if (options.xrMode === 'pico-swan')
        return 'swan';
    return 'pico4';
}
/**
 * Map the plugin-facing xrMode string to the native PicoXRPlatform enum
 * value rendered into MainApplication and BuildConfig.
 */
function xrModeToNativeEnum(mode) {
    switch (mode) {
        case 'mobile':
            return 'MOBILE';
        case 'pico-os5':
            return 'PICO_OS5';
        case 'pico-swan':
            return 'PICO_SWAN';
    }
}
//# sourceMappingURL=types.js.map