"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PICO_FLAVOR_ABI_FILTERS = exports.PICO_NATIVE_LIBRARIES = exports.PICO_PROHIBITED_PERMISSIONS = exports.PROFILE_MIN_SDK = exports.TARGET_PROFILE_MAP = exports.DEVICE_TARGET_MAP = exports.PICO_PERMISSIONS = exports.PICO_FEATURES = exports.PICO_SETTINGS_MARKER = exports.PICO_MAIN_APP_TRACKER_IMPORT_MARKER = exports.PICO_MAIN_APP_TRACKER_MARKER = exports.PICO_MAIN_APP_FLAGS_IMPORT_MARKER = exports.PICO_MAIN_APP_FLAGS_MARKER = exports.PICO_MAIN_APP_IMPORT_MARKER = exports.PICO_MAIN_APP_MARKER = exports.XR_MODE_MANIFEST_VALUE = exports.PICO_QUERY_PACKAGES = exports.LAUNCHER_CATEGORIES = exports.APP_TYPE_MANIFEST_VALUE = exports.MANIFEST_META = exports.PICO_RUNTIME_META = exports.DEAD_PICO_MAVEN_REPO = exports.PICO_MAVEN_REPO = void 0;
/**
 * PICO's public Maven, hosted by Bytedance. It serves the Platform Service SDK
 * (com.pico.pps:*, com.pico:*) and the Spatial SDK (com.pico.spatial.*).
 */
exports.PICO_MAVEN_REPO = 'https://artifact.bytedance.com/repository/Volcengine/';
/**
 * The repository older versions of this plugin wrote into the project
 * build.gradle. It now answers 302 with a redirect to PICO's homepage, and no
 * dependency resolves from it. `withPicoProjectBuildGradle` removes it.
 */
exports.DEAD_PICO_MAVEN_REPO = 'https://developer.pico-interactive.com/maven';
/**
 * `<application>` meta-data the PICO runtime reads to switch a feature on for
 * the app. Each is written with the value `"1"`.
 *
 * Names and value come from the manifest writers in PICO's own SDKs, which
 * agree on all of them:
 *   github.com/Pico-Developer/PICO-Unity-OpenXR-SDK  Editor/PICOModifyAndroidManifest.cs
 *   github.com/Pico-Developer/PICO-Unity-Integration-SDK  Editor/PXR_BuildProcessor.cs
 * Both write `handtracking` together with the HAND_TRACKING permission, and
 * `controller` beside it when controllers stay in use; without `controller`
 * the app is declared hands-only.
 */
exports.PICO_RUNTIME_META = {
    HAND_TRACKING: 'handtracking',
    CONTROLLER: 'controller',
    EYE_TRACKING: 'picovr.software.eye_tracking',
    BODY_TRACKING: 'PICO.swift.feature',
    SPATIAL_ANCHOR: 'enable_spatial_anchor',
    SCENE_ANCHOR: 'enable_scene_anchor',
    MESH_ANCHOR: 'enable_mesh_anchor',
};
exports.MANIFEST_META = {
    PICO_APP_ID: 'pvr.app.id',
    /**
     * Launcher contract meta-data. Read by the PICO OS 6 launcher to decide
     * how to enumerate the APK (immersive VR, mixed reality, or 2D fallback).
     * Source: PICO OpenXR Mobile SDK, Chapter 4.
     *   sdk.picovr.com/docs/OpenXRMobileSDKv2/en/chapter_four.html
     * Lives at <application> scope.
     */
    PVR_APP_TYPE: 'pvr.app.type',
    SUPPORTED_DEVICES: 'com.pico.supportedDevices',
    /**
     * NOTE: Provisional / spatial-runtime metadata, NOT the launcher contract.
     * The launcher contract for immersive enumeration is the combination of
     * `pvr.app.type` (above) plus the OpenXR + PICO launcher-activity
     * categories declared by withPicoLauncherActivity. Do not conflate the
     * two: removing `com.pico.spatial.mode` would not affect immersive
     * enumeration; removing `pvr.app.type` or the launcher categories
     * would.
     */
    SPATIAL_MODE: 'com.pico.spatial.mode',
    CONTAINER_MODE: 'com.pico.spatial.containerMode',
    TARGET_PROFILE: 'com.pico.targetProfile',
    XR_MODE: 'com.pico.xrMode',
    ENTITLEMENT_CHECK: 'pvr.app.entitlement.check',
    DEVELOPER_TOOLS: 'com.pico.developerTools',
    SWAN_SPATIAL_CONTAINER: 'com.pico.swan.spatialContainer',
    SWAN_RUNTIME_VERSION: 'com.pico.swan.runtimeVersion',
    /**
     * Supported display refresh rates in Hz, comma-separated. Read by
     * the PICO OS compositor at boot to decide which refresh-rate target
     * to offer the app. EXTENSION SEAM — the exact meta-data key is not
     * confirmed in open PICO docs. Best-known key; emitted only when the
     * consumer explicitly populates `refreshRates`.
     */
    REFRESH_RATES: 'com.pico.refreshRates',
    /**
     * Foveated rendering opt-in. Value is `"true"` when enabled.
     * EXTENSION SEAM — key name unconfirmed. Emitted only when the
     * consumer explicitly enables `foveatedRendering`.
     */
    FOVEATION_ENABLED: 'com.pico.foveation.enabled',
};
/**
 * Plugin-facing `appType` value → manifest meta-data value rendered into
 * `pvr.app.type`. Confirmed values from PICO OpenXR Mobile SDK Ch. 4.
 */
exports.APP_TYPE_MANIFEST_VALUE = {
    vr: 'vr',
    mr: 'mr',
    '2d': '2d',
};
/**
 * Launcher activity intent-filter categories that flag an APK as an
 * immersive HMD app to OpenXR loaders and the PICO OS launcher.
 *
 *   - IMMERSIVE_HMD is the Khronos-mandated category any OpenXR runtime
 *     (PICO included) uses to enumerate immersive apps. Source:
 *     khronos.org/openxr (loader spec).
 *   - com.pico.intent.category.VR is the modern PICO launcher category.
 *   - com.picovr.intent.category.VR is the legacy category retained for
 *     PICO OS releases that pre-date the `com.pico` namespace migration.
 *     Adding both is additive and harmless under manifest merging — the
 *     launcher only needs to find one.
 */
exports.LAUNCHER_CATEGORIES = {
    OPENXR_IMMERSIVE_HMD: 'org.khronos.openxr.intent.category.IMMERSIVE_HMD',
    PICO_VR: 'com.pico.intent.category.VR',
    PICOVR_VR_LEGACY: 'com.picovr.intent.category.VR',
};
/**
 * PICO system packages an immersive app needs to query at runtime once
 * `targetSdkVersion >= 30` (Android 11 package visibility). Listed in the
 * `<queries>` block of the PICO-flavor manifest so binders to PICO OS
 * services do not silently fail.
 *
 * Conservative list — only the packages an immersive app talks to at boot.
 * Sibling packages (account, IAP, RTC) may add more queries via their own
 * config plugins as their native SDKs are wired.
 */
exports.PICO_QUERY_PACKAGES = ['com.pico.os.systemui', 'com.pico.platform'];
/**
 * Plugin-facing xrMode string → manifest meta-data value rendered into
 * `com.pico.xrMode`. The native PicoXRPlatform enum reads this at boot via
 * BuildConfig.PICO_XR_MODE; the manifest copy lets PICO OS launchers and
 * entitlement checks inspect it without instantiating the app.
 */
exports.XR_MODE_MANIFEST_VALUE = {
    mobile: 'mobile',
    'pico-os5': 'pico-os5',
    'pico-swan': 'pico-swan',
};
/**
 * Marker used by the MainApplication mod for idempotent insertion. When
 * present in the file the mod is a no-op. The value is part of the
 * inserted block so dedupe works on a re-run with the same xrMode.
 */
exports.PICO_MAIN_APP_MARKER = '// expo-pico-core: PicoCorePackage registration';
exports.PICO_MAIN_APP_IMPORT_MARKER = '// expo-pico-core: PicoCorePackage import';
exports.PICO_MAIN_APP_FLAGS_MARKER = '// expo-pico-core: New Architecture flag guard for the Viro VR activity hop';
exports.PICO_MAIN_APP_FLAGS_IMPORT_MARKER = '// expo-pico-core: New Architecture flag guard imports';
exports.PICO_MAIN_APP_TRACKER_MARKER = '// expo-pico-core: immersive activity tracker';
exports.PICO_MAIN_APP_TRACKER_IMPORT_MARKER = '// expo-pico-core: immersive activity tracker import';
exports.PICO_SETTINGS_MARKER = '// expo-pico-core: pico subprojects';
exports.PICO_FEATURES = {
    HAND_TRACKING: 'pico.hardware.handtracking',
    PASSTHROUGH: 'pico.hardware.passthrough',
    SCENE_UNDERSTANDING: 'pico.software.scene',
    VR_HEADTRACKING: 'android.hardware.vr.headtracking',
    SPATIAL_ANCHOR: 'pico.software.spatialanchor',
    /**
     * PICO 4 Pro / 4 Ultra / Enterprise eye-tracking hardware feature.
     * Follows the `pico.hardware.*` naming pattern used by the
     * hand-tracking and passthrough declarations confirmed in the PICO
     * sample manifests.
     */
    EYE_TRACKING: 'pico.hardware.eyetracking',
    /**
     * PICO 4 Pro / Enterprise face-tracking hardware feature (upper +
     * lower face). Confirmed in PICO Unity face-tracking docs; Android
     * feature key follows the `pico.hardware.*` pattern.
     */
    FACE_TRACKING: 'pico.hardware.facetracking',
    /**
     * PICO Motion Tracker body-tracking feature. EXTENSION SEAM — the
     * feature key is not confirmed in open PICO docs as of this writing.
     * When PICO publishes the canonical name, update this constant.
     */
    BODY_TRACKING: 'pico.hardware.bodytracking',
    /**
     * PICO spatial audio hardware feature. EXTENSION SEAM — referenced in
     * the PICO developer nav but the feature key is gated behind a JS-
     * rendered doc page. Best-known name pending confirmation.
     */
    SPATIAL_AUDIO: 'pico.hardware.spatialaudio',
    /**
     * PICO foveated rendering hardware feature. EXTENSION SEAM — key name
     * unconfirmed. Follows the `pico.hardware.*` pattern.
     */
    FOVEATION: 'pico.hardware.foveation',
    /**
     * PICO boundary / guardian system hardware feature. Corresponds to the
     * `XR_PICO_boundary_ext` OpenXR extension.
     * EXTENSION SEAM — Android feature key pending doc confirmation.
     */
    BOUNDARY: 'pico.hardware.boundary',
    /**
     * PICO scene mesh capability — distinct from `SCENE_UNDERSTANDING`
     * (planes-only). Emitted separately so consumers can declare mesh
     * support without the plane-only scene API. EXTENSION SEAM — key name
     * pending doc confirmation.
     */
    SCENE_MESH: 'pico.software.scenemesh',
    /**
     * PICO Sense / 6DoF controller hardware. EXTENSION SEAM — the feature
     * key is the best-known naming pattern (`pico.hardware.controller`)
     * but is not confirmed in open PICO developer documentation as of
     * this writing. See `docs/DEVICE-TESTING-REQUIRED.md` for the
     * validation list.
     */
    CONTROLLER: 'pico.hardware.controller',
    /**
     * PICO Motion Tracker accessory (waist / foot trackers sold as
     * peripherals). EXTENSION SEAM — both the feature key and its
     * USB-host coupling are unconfirmed; shipped opt-in with
     * `android:required="false"` so mis-named declarations are install
     * safe.
     */
    CONTROLLER_MOTION_TRACKER: 'pico.hardware.motiontracker',
    /**
     * PICO controller haptic-feedback capability. EXTENSION SEAM — apps
     * using controller haptics declare this so the PICO OS can gate
     * low-latency actuator access. Name pending doc confirmation.
     */
    CONTROLLER_HAPTIC: 'pico.hardware.controller.haptic',
};
/**
 * PICO / Android permission strings relevant to hardware capabilities.
 * Split from `PICO_PROHIBITED_PERMISSIONS` (which lists permissions this
 * plugin *removes*) because these are permissions this plugin *adds*
 * when the corresponding capability option is enabled.
 */
exports.PICO_PERMISSIONS = {
    /** Confirmed in PICO Unity Eye Tracking docs and the crx PICO wiki. */
    EYE_TRACKING: 'com.picovr.permission.EYE_TRACKING',
    /** Confirmed via the same sources as EYE_TRACKING. */
    FACE_TRACKING: 'com.picovr.permission.FACE_TRACKING',
    /**
     * Hand joint data. PICO's Unity OpenXR build processor writes it when hand
     * tracking is on, and the runtime returns no hand joints without it. From
     * PICO Spatial SDK 6.2.8 the user must also grant it at runtime.
     */
    HAND_TRACKING: 'com.picovr.permission.HAND_TRACKING',
    /**
     * Mixed reality spatial data: anchors, scene capture, planes and the
     * spatial mesh. PICO's Unity SDK writes it for any of those features; calls
     * without the grant fail with ERROR_PERMISSION_INSUFFICIENT. From PICO
     * Spatial SDK 6.2.8 the user must grant it at runtime.
     */
    SPATIAL_DATA: 'com.picovr.permission.SPATIAL_DATA',
    /**
     * EXTENSION SEAM — key name unconfirmed in open docs. Best-known
     * naming pattern. Usable today because permissions declared but not
     * recognized by PICO OS are silently ignored.
     */
    BODY_TRACKING: 'com.picovr.permission.BODY_TRACKING',
    /**
     * Standard AOSP permission. Required for any app that needs IMU /
     * accelerometer / gyroscope sampling above 200 Hz — typical for
     * immersive head-tracked VR.
     */
    HIGH_SAMPLING_RATE_SENSORS: 'android.permission.HIGH_SAMPLING_RATE_SENSORS',
    /**
     * PICO boundary / guardian permission. EXTENSION SEAM — name pending
     * doc confirmation; follows the `com.picovr.permission.*` pattern.
     */
    BOUNDARY: 'com.picovr.permission.BOUNDARY',
    /**
     * PICO Sense / 6DoF controller input permission. EXTENSION SEAM —
     * the permission key is not confirmed in open PICO docs as of this
     * writing. Mis-named permissions are silently ignored by the
     * installer, so shipping this seam today is install-safe.
     */
    CONTROLLER: 'com.picovr.permission.CONTROLLER',
    /**
     * PICO Motion Tracker companion device permission. EXTENSION SEAM —
     * the Motion Tracker dongle may also require
     * `android.permission.USB_HOST`; consumers enabling
     * `motionTracker: true` should verify both on their target device.
     */
    MOTION_TRACKER: 'com.picovr.permission.MOTION_TRACKER',
};
exports.DEVICE_TARGET_MAP = {
    'pico-4': 'PICO 4',
    'pico-4-ultra': 'PICO 4 Ultra',
    neo3: 'PICO Neo3',
    swan: 'PICO Swan',
};
/** Target profile → manifest value */
exports.TARGET_PROFILE_MAP = {
    legacy: 'legacy',
    pico4: 'pico4',
    pico4ultra: 'pico4ultra',
    swan: 'swan',
};
/** Minimum SDK per target profile */
exports.PROFILE_MIN_SDK = {
    legacy: 29,
    pico4: 32,
    pico4ultra: 32,
    swan: 33,
};
exports.PICO_PROHIBITED_PERMISSIONS = [
    'CALL_PHONE',
    'CALL_PRIVILEGED',
    'PROCESS_OUTGOING_CALLS',
    'READ_CALL_LOG',
    'WRITE_CALL_LOG',
    'READ_PHONE_STATE',
    'READ_PHONE_NUMBERS',
    'SEND_SMS',
    'RECEIVE_SMS',
    'READ_SMS',
    'RECEIVE_MMS',
    'RECEIVE_WAP_PUSH',
    'ADD_VOICEMAIL',
    'READ_VOICEMAIL',
    'WRITE_VOICEMAIL',
    'BIND_CARRIER_MESSAGING_SERVICE',
    'BIND_CARRIER_MESSAGING_CLIENT_SERVICE',
    'SMS_FINANCIAL_TRANSACTIONS',
    'SEND_RESPOND_VIA_MESSAGE',
    'ANSWER_PHONE_CALLS',
    'ACCEPT_HANDOVER',
    'MODIFY_PHONE_STATE',
];
/**
 * Native libraries declared via `<uses-native-library>` in the PICO-flavor
 * manifest. Required once `targetSdkVersion >= 31` per AOSP: apps that
 * link against any non-Bionic native library must declare it, or
 * `System.loadLibrary` calls fail at runtime.
 *
 * `libopenxr_loader.so` is the PICO OS OpenXR loader that any OpenXR
 * app binds to at init. Declaring it with `android:required="false"`
 * keeps the APK installable on non-PICO Android targets where the
 * loader is absent — the app must still guard `loadLibrary` with a
 * try/catch at runtime (standard PICO + Quest pattern).
 */
exports.PICO_NATIVE_LIBRARIES = [
    {
        name: 'libopenxr_loader.so',
        required: false,
        purpose: 'OpenXR loader — required for PICO OS immersive session bootstrap.',
    },
];
/**
 * ABI filter applied to the `pico` product flavor.
 *
 * PICO 4 / 4 Ultra / Swan are all 64-bit ARM. Shipping `armeabi-v7a`
 * wastes ~30% APK size for zero install coverage (no 32-bit PICO
 * hardware exists) and x86 is not supported at all. The `mobile`
 * flavor deliberately does NOT get this filter so developers can
 * still target phones/tablets across the full ABI matrix.
 */
exports.PICO_FLAVOR_ABI_FILTERS = ['arm64-v8a'];
//# sourceMappingURL=constants.js.map