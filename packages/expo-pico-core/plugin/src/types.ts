import type { PicoPlatformServiceName } from './ppsArtifacts';
import {
  resolveAppFunctions,
  type PicoAppFunctionDeclaration,
  type ResolvedPicoAppFunction,
} from './withPicoAppFunctions';

/**
 * Configuration options for the expo-pico-core config plugin.
 */
export interface PicoPluginOptions {
  enabled?: boolean;
  picoAppId?: string;
  /**
   * Android App Functions the app exposes on the PICO flavor. Each entry adds
   * a function to the metadata asset the platform indexes, and the first one
   * adds the `AppFunctionService` manifest entry. Answer them in JS with
   * `addAppFunctionHandlers`. Needs Android 16 (PICO OS 6); older releases
   * ignore the declaration.
   * @default []
   */
  appFunctions?: PicoAppFunctionDeclaration[];
  /**
   * Build variant strategy.
   * - 'mobile': Standard Android only, no PICO flavor
   * - 'pico': Adds pico product flavor alongside mobile
   * - 'dual': Both mobile and pico flavors, plus a dual-target variant
   * @default 'pico'
   */
  buildVariant?: 'mobile' | 'pico' | 'dual';
  /**
   * Native XR runtime mode that drives MainApplication package registration
   * and platform-specific subproject wiring. Orthogonal to {@link targetProfile}:
   * `targetProfile` is a runtime hardware family hint, while `xrMode` selects
   * which native runtime is registered at boot.
   *
   * - 'mobile': No PICO runtime. Core still autolinks and reports
   *   `xrMode: 'mobile'` from BuildConfig.
   * - 'pico-os5': Standard PICO OS 5 runtime registration, with
   *   `minSdkVersion` 32. Default for `buildVariant: 'pico'` and `'dual'`.
   *   The PICO OS 6 build is 'pico-swan', which raises `minSdkVersion` to 33.
   * - 'pico-swan': Project Swan / next-gen spatial runtime. Adds Swan-only
   *   manifest meta-data, an optional Swan SDK Maven dependency, an optional
   *   Swan runtime Gradle subproject inclusion via settings.gradle, and
   *   sets BuildConfig.PICO_XR_MODE to 'pico-swan'.
   *
   * @default 'pico-os5' when buildVariant is 'pico' or 'dual', otherwise 'mobile'
   */
  xrMode?: PicoXRMode;
  /**
   * Swan-mode-specific options. Only consulted when {@link xrMode} === `'pico-swan'`.
   */
  picoSwan?: PicoSwanPluginOptions;
  /**
   * Launcher contract app type. Drives the `pvr.app.type` meta-data and the
   * set of launcher activity intent-filter categories injected for the PICO
   * flavor. Orthogonal to `xrMode`: `xrMode` selects the native runtime,
   * `appType` selects how the PICO launcher enumerates the APK.
   *
   * Default behavior:
   *   - `xrMode: 'mobile'`        → `appType: '2d'`
   *   - `xrMode: 'pico-os5'`      → `appType: 'vr'`
   *   - `xrMode: 'pico-swan'`     → `appType: 'vr'` (set explicitly to
   *                                 `'mr'` if your Swan app is a passthrough-
   *                                 first MR experience)
   *
   * Precedence: when `xrMode === 'mobile'`, an explicit `appType: 'vr'` /
   * `'mr'` is honored but a warning is emitted because no PICO native
   * package is registered to back the immersive contract.
   */
  appType?: PicoAppType;
  /**
   * PICO Platform Service SDK identity. Written to `strings.xml` (for
   * `CoreService.Initialize` / `PlatformInitializer`), mirrored into
   * BuildConfig, and — when at least `picoAppId` is present — two
   * login/payment activities are declared in the PICO-flavor manifest
   * (`com.pico.loginpaysdk.UnityAuthInterface`,
   * `…component.PicoSDKBrowser`) so the Platform SDK auth and payment
   * flows bind correctly.
   *
   * All fields are optional. Provide only what your app uses:
   *   - `account`, `leaderboards`, `achievements`, `rooms`, `social`,
   *     `notifications`, `subscription`: require `picoAppId` + `picoAppKey`.
   *   - `iap`: additionally requires `picoMerchantId` + `picoPayKey`.
   *
   * Regions. PICO ships two SDK variants: CN and Global. Consumers
   * targeting both regions publish two APKs but share the same source
   * tree; the `_foreign` string resources carry the Global-variant IDs
   * while the un-suffixed resources carry the CN-variant IDs (or
   * vice-versa — the SDK reads whichever set matches its bundled region).
   * Leave `platformService.foreign` undefined for single-region apps.
   *
   * Source: PICO Platform Service SDK integration docs (legacy Native SDK
   * Ch. 7 for IAP; Unity `CoreService` reference for account surface).
   */
  platformService?: PicoPlatformServicePluginOptions;
  /**
   * Target hardware profile.
   * - 'auto': Detect from targetDevices (default)
   * - 'legacy': PICO Neo3 / pre-OS6 devices
   * - 'pico4': PICO 4 / PICO 4E
   * - 'pico4ultra': PICO 4 Ultra
   * - 'swan': Project Swan / PICO OS 6 next-gen spatial target
   * @default 'auto'
   */
  targetProfile?: 'auto' | 'legacy' | 'pico4' | 'pico4ultra' | 'swan';
  targetDevices?: PicoDeviceTarget[];
  /**
   * Spatial rendering mode.
   * - '2d': Standard flat Android rendering
   * - 'windowed': WindowContainer in Shared Space
   * - 'shared-space': App runs in PICO OS Shared Space (multi-app layer)
   * - 'full-space': App takes over the full spatial environment
   * - 'immersive': Legacy full-immersive mode (pre-OS6)
   * @default '2d'
   */
  spatialMode?: PicoSpatialMode;
  /**
   * Default container type for spatial content.
   * - 'window-container': Floating panel (WindowContainer)
   * - 'stage': 3D stage environment (Stage)
   * - 'none': No spatial container declared
   * @default 'none'
   */
  defaultContainerMode?: 'window-container' | 'stage' | 'none';
  /**
   * Default panel width for the 2D MainActivity when running as a
   * window-container in the immersive environment. Mirrors expo-horizon-core's
   * `defaultWidth`. Emits `<layout android:defaultWidth="…"/>` on MainActivity.
   * Value is a dp string (e.g. `"1024dp"`).
   * @default Not added
   */
  defaultWidth?: string;
  /**
   * Default panel height for the 2D MainActivity when running as a
   * window-container in the immersive environment. Mirrors expo-horizon-core's
   * `defaultHeight`. Emits `<layout android:defaultHeight="…"/>` on MainActivity.
   * Value is a dp string (e.g. `"640dp"`).
   * @default Not added
   */
  defaultHeight?: string;
  /**
   * Smallest width the 2D MainActivity panel may be resized to. Mirrors
   * expo-horizon-core's `minWidth`. Emits `<layout android:minWidth="…"/>`.
   * Must be a positive dp string (e.g. `"600dp"`).
   * @default Not added
   */
  minWidth?: string;
  /**
   * Smallest height the 2D MainActivity panel may be resized to. Mirrors
   * expo-horizon-core's `minHeight`. Emits `<layout android:minHeight="…"/>`.
   * Must be a positive dp string (e.g. `"400dp"`).
   * @default Not added
   */
  minHeight?: string;
  /**
   * Allow Android backups in the `pico` / `dual` flavors. Mirrors
   * expo-horizon-core's `allowBackup`; the `mobile` flavor is not affected.
   * @default false
   */
  allowBackup?: boolean;
  /**
   * Declare hand tracking. Emits `uses-feature pico.hardware.handtracking`
   * and the `com.picovr.permission.HAND_TRACKING` permission, which PICO's
   * runtime needs before it returns hand joints. From PICO Spatial SDK 6.2.8
   * the user grants it at runtime: the immersive scene asks when it mounts
   * (`ensureHandTrackingPermission`), and so does `hand.enable()`.
   * @default false
   */
  handTracking?: boolean;
  passthrough?: boolean;
  sceneUnderstanding?: boolean;
  /**
   * Declare mixed reality spatial data: spatial anchors, scene capture,
   * planes and the spatial mesh. Emits `com.picovr.permission.SPATIAL_DATA`.
   * `sceneMesh` and `sceneUnderstanding` emit it too, because neither works
   * without it; set this for anchors alone. From PICO Spatial SDK 6.2.8 the
   * user grants it at runtime: the immersive scene asks when it mounts
   * (`ensureSpatialDataPermission`).
   * @default false
   */
  spatialData?: boolean;
  entitlementCheck?: boolean;
  /**
   * Declare eye-tracking hardware support. Emits
   * `uses-feature pico.hardware.eyetracking` and the matching
   * `com.picovr.permission.EYE_TRACKING` permission. Devices without
   * eye-tracking hardware continue to install because the feature is
   * declared `android:required="false"`.
   * @default false
   */
  eyeTracking?: boolean;
  /**
   * Declare face-tracking hardware support (upper + lower face).
   * Emits `uses-feature pico.hardware.facetracking` and the matching
   * `com.picovr.permission.FACE_TRACKING` permission.
   * @default false
   */
  faceTracking?: boolean;
  /**
   * Declare PICO Motion Tracker body-tracking support.
   * EXTENSION SEAM — both the feature key
   * (`pico.hardware.bodytracking`) and the permission
   * (`com.picovr.permission.BODY_TRACKING`) are best-known names that
   * are not yet confirmed in open PICO docs. Turning this on emits
   * both, which is a conservative no-op on PICO OS versions that do
   * not recognize them.
   * @default false
   */
  bodyTracking?: boolean;
  /**
   * Declare PICO spatial audio support.
   * EXTENSION SEAM — feature key (`pico.hardware.spatialaudio`) is
   * inferred from PICO developer nav; exact name pending
   * confirmation.
   * @default false
   */
  spatialAudio?: boolean;
  /**
   * Opt into PICO foveated rendering. Emits
   * `<meta-data android:name="com.pico.foveation.enabled" android:value="true"/>`
   * plus the `pico.hardware.foveation` uses-feature.
   * EXTENSION SEAM — both keys are best-known names pending doc
   * confirmation.
   * @default false
   */
  foveatedRendering?: boolean;
  /**
   * Request `android.permission.HIGH_SAMPLING_RATE_SENSORS`. Required
   * for any app that needs IMU / accelerometer / gyroscope sampling
   * above 200 Hz. Typical for head-tracked VR. Standard AOSP
   * permission — confirmed.
   * @default false
   */
  highSamplingRateSensors?: boolean;
  /**
   * Declare the display refresh rates (Hz) the app supports. Emits a
   * comma-separated `<meta-data android:name="com.pico.refreshRates"
   * android:value="72,90,120"/>` when non-empty.
   * EXTENSION SEAM — the meta-data key name is not confirmed in open
   * PICO docs. Empty array = no declaration emitted.
   * @default []
   */
  refreshRates?: number[];
  /**
   * Declare PICO boundary / guardian support (corresponds to the
   * `XR_PICO_boundary_ext` OpenXR extension). Emits
   * `uses-feature pico.hardware.boundary` plus
   * `com.picovr.permission.BOUNDARY`. EXTENSION SEAM — names pending
   * doc confirmation.
   * @default false
   */
  boundary?: boolean;
  /**
   * Declare PICO scene mesh support — distinct from the plane-only
   * `sceneUnderstanding` option. Emits
   * `uses-feature pico.software.scenemesh`. EXTENSION SEAM — key name
   * pending doc confirmation.
   * @default false
   */
  sceneMesh?: boolean;
  /**
   * Declare PICO Sense / 6DoF controller input support. Emits
   * `uses-feature pico.hardware.controller` +
   * `com.picovr.permission.CONTROLLER`.
   * EXTENSION SEAM — both key names are best-known naming patterns,
   * not yet confirmed in open PICO developer docs, and no run on a
   * headset has checked them. Emitted with
   * `android:required="false"` so install-time damage on a misname is
   * zero (unrecognized features are ignored by the installer).
   * @default false
   */
  picoSenseController?: boolean;
  /**
   * Declare PICO Motion Tracker companion-device support. Emits
   * `uses-feature pico.hardware.motiontracker` +
   * `com.picovr.permission.MOTION_TRACKER`.
   * EXTENSION SEAM — the Motion Tracker dongle may additionally
   * require `android.permission.USB_HOST`. Consumers who enable this
   * option should verify the full dongle flow on real hardware; this
   * repository has not.
   * @default false
   */
  motionTracker?: boolean;
  /**
   * Declare PICO controller haptic-feedback support. Emits
   * `uses-feature pico.hardware.controller.haptic`.
   * EXTENSION SEAM — no paired permission is known; the feature key
   * is emitted opt-in so apps that don't use haptics don't declare
   * hardware they don't drive.
   * @default false
   */
  controllerHaptics?: boolean;
  /**
   * Restrict the `pico` (and `dual`) product flavor(s) to `arm64-v8a`
   * via `ndk { abiFilters 'arm64-v8a' }`. PICO 4 / 4 Ultra / Swan are
   * all 64-bit ARM; shipping 32-bit or x86 slices is wasted APK bloat
   * for zero install coverage. The `mobile` flavor is always left
   * unconstrained so phone/tablet builds pick up whatever ABIs the
   * app already declares.
   *
   * Compatible with `@reactvision/react-viro` (requires arm64-v8a on
   * PICO / Quest) and Unity-as-a-Library — the filter is a build-output
   * concern, not a runtime rendering choice.
   *
   * Set to `false` if your CI pipeline depends on producing a 32-bit
   * slice for another purpose and you accept the larger PICO APK.
   * @default true when xrMode !== 'mobile', false otherwise
   */
  ndkAbiFilters?: boolean;
  /**
   * Emit `<uses-native-library android:name="libopenxr_loader.so"
   * android:required="false"/>` in the PICO-flavor manifest. Required
   * for `targetSdkVersion >= 31` so `System.loadLibrary("openxr_loader")`
   * succeeds at runtime — the Khronos-conformant OpenXR loader used by
   * `@reactvision/react-viro` and by the PICO Native SDK hits this
   * requirement.
   *
   * Opt this to `false` if your renderer bundles its own OpenXR loader
   * and does NOT go through the system loader (rare — Viro and Unity
   * both use the system loader). Setting to `true` when
   * `xrMode === 'mobile'` has no observable effect on mobile builds
   * but also no harm; defaults track xrMode to keep mobile builds
   * minimal.
   * @default true when xrMode !== 'mobile', false otherwise
   */
  openXrLoaderDeclaration?: boolean;

  /**
   * Overlay a PICO-capable `libviro_renderer.so` over the one
   * `@reactvision/react-viro` ships.
   *
   * The bundled build comes from the mikevocalz/virocore fork's `main`
   * (`d9b833d8`, CI artifact `viro_renderer-release-aar`), built against
   * `@reactvision/react-viro` 3.0.2. Prebuild throws when this option is on
   * and the installed react-viro is any other version, so it cannot be used
   * with the 3.6.0 the example app pins. Over stock 3.0.2 it:
   *   - defaults PICO to a floor origin (`LOCAL_FLOOR`, else STAGE-emulated),
   *     so y=0 is the real floor instead of eye level, where scenes authored for
   *     a floor sit at waist height;
   *   - binds `/interaction_profiles/bytedance/pico4_controller` alongside
   *     Oculus Touch;
   *   - routes controller B / Menu to `Activity.onBackPressed()`, so React
   *     Native's BackHandler sees it in VRActivity.
   *
   * Its JNI surface is a strict superset of stock 3.0.2's (only added
   * natives), so it loads against the stock 3.0.2 Java classes. An older
   * overlay built before 3.0 aborted in `VROPlatformRunTask` on XR entry. To
   * use an overlay with a newer react-viro, rebuild it from the fork against
   * that version, re-check the native diff, and move the version check in
   * `withPicoOpenXrLoaderOverlay.ts`.
   *
   * Staged into the `pico` and `dual` flavors, never `main` or `mobile`. The
   * `quest` copy is set on the `expo-horizon-core` plugin entry.
   *
   * arm64-v8a only — PICO ships no 32-bit device. Defaults to `false`: it
   * replaces a renderer the app did not ask this package to touch, so it is
   * opt-in.
   */
  viroRendererOverlay?: boolean;
  /**
   * Use the bundled legacy OpenXR loader override in PICO flavors only.
   * Set false when consuming a rebuilt ViroCore AAR with a verified loader.
   * This is separate from declaring the OpenXR runtime in the manifest.
   * @default true for immersive PICO builds; false for mobile builds
   */
  openXrLoaderOverlay?: boolean;
  /**
   * Enable PICO developer tools overlay (OS 6 dev builds only).
   * @default false
   */
  developerTools?: boolean;
  /**
   * Optimize build output for PICO OS 6 emulator (Project Swan emulator).
   * Disables hardware-required feature assertions for emulator runs.
   * @default false
   */
  enableEmulatorOptimizations?: boolean;
  minSdkVersion?: number;
  targetSdkVersion?: number;
  /**
   * PICO OS 5 window defaults for the PICO flavor manifest. Both are on
   * unless set to `false`. See "PICO OS 5 window rules" in the README.
   */
  windows?: PicoWindowPluginOptions;
}

/** PICO OS 5 window defaults. Read by {@link PicoPluginOptions.windows}. */
export interface PicoWindowPluginOptions {
  /**
   * Gives the main activity a translucent window with a transparent
   * background on PICO builds, so anything drawn beside the main panel (a
   * rail, rounded corners) shows passthrough instead of the theme's window
   * color. With it on, screens paint their own background.
   * @default true
   */
  translucentMainWindow?: boolean;
  /**
   * Declares `expo.modules.pico.PicoPanelActivity`, the activity
   * `openPanel()` launches, in the PICO flavor manifest.
   * @default true
   */
  panelActivity?: boolean;
}

/**
 * Swan-mode-specific plugin options. None of these are required — every
 * field is an extension seam for the public PICO Swan / Spatial SDK once
 * its surface stabilizes.
 */
/**
 * PICO Platform Service identity. All fields optional; each controls a
 * specific subset of the resources written by the plugin.
 */
export interface PicoPlatformServicePluginOptions {
  /** PICO Platform app ID (modern key; `pico_app_id` string resource). */
  picoAppId?: string;
  /** PICO Platform app key (paired with {@link picoAppId}). */
  picoAppKey?: string;
  /** IAP merchant ID (legacy payment SDK; `pico_merchant_id`). */
  picoMerchantId?: string;
  /** IAP payment key (`pico_pay_key`). */
  picoPayKey?: string;
  /**
   * Optional second region's identity. When set, the plugin also writes
   * `pico_app_id_foreign`, `pico_app_key_foreign`,
   * `pico_merchant_id_foreign`, `pico_pay_key_foreign` resources. PICO
   * SDK variants read the right set based on which region binary they
   * ship with.
   */
  foreign?: {
    picoAppId?: string;
    picoAppKey?: string;
    picoMerchantId?: string;
    picoPayKey?: string;
  };
  /**
   * Which `com.pico.pps:platform-service-*` artifacts to put on the
   * classpath.
   *
   * Leave this unset and the plugin derives the set from the
   * `@expo-pico/*` packages installed in the app, de-duplicated — two
   * packages that share a service produce one declaration. Set it to
   * reach a service no package wraps yet (`compliance`, `entitlement`,
   * `sport`, `speech`) or to trim the set by hand.
   *
   * The artifacts are declared once, in the app module. No sibling
   * package declares a `com.pico.pps` coordinate of its own.
   */
  services?: PicoPlatformServiceName[];
  /**
   * Whether to declare `com.pico.loginpaysdk.UnityAuthInterface` and
   * `com.pico.loginpaysdk.component.PicoSDKBrowser` activities in the
   * PICO-flavor manifest. Required for the Platform SDK auth and
   * payment flows to launch their in-app browsers. No-op when neither
   * `picoAppId` nor `picoAppKey` is set — nothing to authenticate
   * against.
   * @default true when any platformService field is provided
   */
  declareActivities?: boolean;
}

export interface PicoSwanPluginOptions {
  /**
   * Optional Swan runtime Gradle subproject path, relative to the consuming
   * app's `android/` directory. When provided, the plugin appends an
   * `include`/`projectDir` pair to `settings.gradle` and an
   * `implementation project(':<name>')` line to `app/build.gradle`.
   *
   * Example: `'../node_modules/@pico/swan-runtime-android/android'`.
   *
   * Leave undefined when no local Swan SDK subproject is available — the
   * plugin still wires manifest meta-data and native package registration.
   */
  swanRuntimeProject?: {
    /** Gradle module name without the leading colon, e.g. `'pico_swan_runtime'`. */
    name: string;
    /** Filesystem path to the subproject, relative to `android/`. */
    path: string;
  };
  /**
   * Optional Swan SDK Maven coordinates injected into `app/build.gradle`'s
   * dependency block. The PICO Maven repo is already injected by the core
   * plugin. No-op when undefined.
   *
   * Example: `'com.pvr.swan:pvr-swan-runtime:0.1.0'`.
   */
  swanSdkArtifact?: string;
  /**
   * Whether to declare the Swan spatial-container category on the launcher
   * activity via the PICO-flavor manifest. Currently writes a meta-data
   * tag `com.pico.swan.spatialContainer` for the launcher activity's parent
   * application — the actual category name will be finalized when PICO ships
   * the public Swan launcher contract.
   * @default true when xrMode === 'pico-swan'
   */
  declareSpatialContainerCategory?: boolean;
  /**
   * Override min SDK for the pico flavor when targeting Swan. Swan
   * historically requires API 33+; this lifts the default 32 floor when
   * `xrMode === 'pico-swan'`.
   * @default 33
   */
  swanMinSdkVersion?: number;
  /**
   * When true, scaffolds a `picoSwan` Kotlin source set under
   * `android/app/src/picoSwan/` populated with a single `PicoSwanBootstrap.kt`
   * file. Useful when the consuming app wants to add Swan-only Kotlin
   * without polluting the shared `pico` flavor.
   * @default false
   */
  scaffoldSwanSourceSet?: boolean;
}

export type PicoXRMode = 'mobile' | 'pico-os5' | 'pico-swan';

/**
 * Launcher contract app type. Drives the `pvr.app.type` meta-data PICO OS 6
 * reads to decide how to enumerate the APK on the launcher.
 *
 *   - 'vr':  Immersive VR app. Adds OpenXR `IMMERSIVE_HMD` and PICO
 *            launcher categories to the launcher activity intent-filter.
 *   - 'mr':  Mixed-reality app. Same launcher categories as 'vr'; the
 *            difference is the meta-data value, which affects how PICO OS
 *            primes passthrough at boot.
 *   - '2d':  Standard 2D Android app. No immersive launcher categories
 *            are added. Use for `xrMode: 'mobile'` builds; also valid for
 *            companion 2D apps shipped alongside an immersive flavor.
 */
export type PicoAppType = 'vr' | 'mr' | '2d';

export type PicoDeviceTarget = 'pico-4' | 'pico-4-ultra' | 'neo3' | 'swan';

/**
 * Spatial rendering mode. Drives the `com.pico.spatial.mode` meta-data.
 *
 *   - `2d`:           Standard flat Android rendering.
 *   - `windowed`:     WindowContainer in Shared Space.
 *   - `shared-space`: App runs in PICO OS Shared Space (multi-app layer).
 *   - `full-space`:   App takes over the full spatial environment.
 *   - `immersive`:    Legacy full-immersive mode (pre-OS6).
 *   - `volume`:       PICO OS 6 3D Volume container (analogous to
 *                     visionOS Volume) — EXTENSION SEAM, name pending
 *                     PICO doc confirmation.
 */
export type PicoSpatialMode =
  '2d' | 'windowed' | 'shared-space' | 'full-space' | 'immersive' | 'volume';

export type PicoTargetProfile = 'auto' | 'legacy' | 'pico4' | 'pico4ultra' | 'swan';

export interface ResolvedPicoPlatformServiceOptions {
  picoAppId: string | null;
  picoAppKey: string | null;
  picoMerchantId: string | null;
  picoPayKey: string | null;
  foreign: {
    picoAppId: string | null;
    picoAppKey: string | null;
    picoMerchantId: string | null;
    picoPayKey: string | null;
  };
  declareActivities: boolean;
  /**
   * Explicit service list, or `null` to derive it from the installed
   * `@expo-pico/*` packages at prebuild time.
   */
  services: PicoPlatformServiceName[] | null;
  /** Derived: true iff at least one identity field is non-null. */
  hasIdentity: boolean;
  /** Derived: true iff both `picoMerchantId` and `picoPayKey` are non-null. */
  hasIapIdentity: boolean;
}

export interface ResolvedPicoSwanOptions {
  swanRuntimeProject: { name: string; path: string } | null;
  swanSdkArtifact: string | null;
  declareSpatialContainerCategory: boolean;
  swanMinSdkVersion: number;
  scaffoldSwanSourceSet: boolean;
}

export interface ResolvedPicoOptions {
  enabled: boolean;
  /** True when a PICO or dual native build flavor is requested. Independent of Platform Service identity. */
  isPicoEnabled: boolean;
  picoAppId: string;
  buildVariant: 'mobile' | 'pico' | 'dual';
  xrMode: PicoXRMode;
  picoSwan: ResolvedPicoSwanOptions;
  appType: PicoAppType;
  platformService: ResolvedPicoPlatformServiceOptions;
  targetProfile: PicoTargetProfile;
  targetDevices: PicoDeviceTarget[];
  spatialMode: PicoSpatialMode;
  defaultContainerMode: 'window-container' | 'stage' | 'none';
  defaultWidth: string | null;
  defaultHeight: string | null;
  minWidth: string | null;
  minHeight: string | null;
  allowBackup: boolean;
  handTracking: boolean;
  passthrough: boolean;
  sceneUnderstanding: boolean;
  spatialData: boolean;
  entitlementCheck: boolean;
  eyeTracking: boolean;
  faceTracking: boolean;
  bodyTracking: boolean;
  spatialAudio: boolean;
  foveatedRendering: boolean;
  highSamplingRateSensors: boolean;
  refreshRates: number[];
  boundary: boolean;
  sceneMesh: boolean;
  picoSenseController: boolean;
  motionTracker: boolean;
  controllerHaptics: boolean;
  ndkAbiFilters: boolean;
  openXrLoaderDeclaration: boolean;
  viroRendererOverlay: boolean;
  openXrLoaderOverlay: boolean;
  developerTools: boolean;
  enableEmulatorOptimizations: boolean;
  minSdkVersion: number;
  targetSdkVersion: number;
  windows: ResolvedPicoWindowOptions;
  appFunctions: ResolvedPicoAppFunction[];
}

export interface ResolvedPicoWindowOptions {
  translucentMainWindow: boolean;
  panelActivity: boolean;
}

/**
 * Default resolved platform-service state for an app with no identity
 * wired. `declareActivities` is `false` here because the resolver
 * activates it only when `hasIdentity` is true (no point declaring
 * login/browser activities for an app that cannot authenticate).
 */
export const PICO_PLATFORM_SERVICE_DEFAULTS: ResolvedPicoPlatformServiceOptions = {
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

export const PICO_SWAN_DEFAULTS: ResolvedPicoSwanOptions = {
  swanRuntimeProject: null,
  swanSdkArtifact: null,
  declareSpatialContainerCategory: true,
  swanMinSdkVersion: 33,
  scaffoldSwanSourceSet: false,
};

export const PICO_OPTION_DEFAULTS: ResolvedPicoOptions = {
  enabled: true,
  isPicoEnabled: true,
  picoAppId: '',
  buildVariant: 'pico',
  xrMode: 'pico-os5',
  picoSwan: PICO_SWAN_DEFAULTS,
  appType: 'vr',
  platformService: PICO_PLATFORM_SERVICE_DEFAULTS,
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
] as const;

export function resolveOptions(options: PicoPluginOptions = {}): ResolvedPicoOptions {
  const misplaced = QUEST_OPTION_KEYS.filter((key) => key in (options as object));
  if (misplaced.length > 0) {
    throw new Error(
      `[expo-pico-core] ${misplaced.join(', ')} configure the Meta Horizon quest flavor. ` +
        'Move them to the expo-horizon-core plugin entry.'
    );
  }

  assertRealAppId('picoAppId', options.picoAppId);
  assertRealAppId('platformService.picoAppId', options.platformService?.picoAppId);
  assertRealAppId('platformService.foreign.picoAppId', options.platformService?.foreign?.picoAppId);

  const platformService = resolvePlatformServiceOptions(
    options.platformService,
    /* legacyPicoAppId */ options.picoAppId
  );
  // XR rendering must work without a PICO Platform Services account. The
  // native build flavor is an explicit choice, not a side effect of PPS
  // identity; account, achievements and IAP remain gated separately.
  const buildVariant = options.buildVariant ?? PICO_OPTION_DEFAULTS.buildVariant;
  const isPicoEnabled = buildVariant !== 'mobile';
  const defaultXrMode: PicoXRMode = buildVariant === 'mobile' ? 'mobile' : 'pico-os5';

  const swan: ResolvedPicoSwanOptions = {
    ...PICO_SWAN_DEFAULTS,
    ...(options.picoSwan ?? {}),
    swanRuntimeProject:
      options.picoSwan?.swanRuntimeProject !== undefined
        ? (options.picoSwan.swanRuntimeProject ?? null)
        : PICO_SWAN_DEFAULTS.swanRuntimeProject,
    swanSdkArtifact:
      options.picoSwan?.swanSdkArtifact !== undefined
        ? (options.picoSwan.swanSdkArtifact ?? null)
        : PICO_SWAN_DEFAULTS.swanSdkArtifact,
  };

  const xrMode = options.xrMode ?? defaultXrMode;

  // The launcher contract follows XR mode, not PPS identity. The user can
  // still explicitly select vr/mr for diagnostic coverage on mobile builds.
  const appType: PicoAppType = options.appType ?? (xrMode === 'mobile' ? '2d' : 'vr');

  // When xrMode is 'pico-swan', lift minSdkVersion floor to Swan's
  // documented requirement unless the user explicitly overrides it.
  const minSdkVersion =
    options.minSdkVersion ??
    (xrMode === 'pico-swan' ? swan.swanMinSdkVersion : PICO_OPTION_DEFAULTS.minSdkVersion);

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
    ...PICO_OPTION_DEFAULTS,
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
    targetDevices: options.targetDevices ?? PICO_OPTION_DEFAULTS.targetDevices,
    appFunctions: resolveAppFunctions(options.appFunctions),
    windows: {
      translucentMainWindow:
        options.windows?.translucentMainWindow ??
        PICO_OPTION_DEFAULTS.windows.translucentMainWindow,
      panelActivity: options.windows?.panelActivity ?? PICO_OPTION_DEFAULTS.windows.panelActivity,
    },
    defaultWidth: resolvePanelDimension('defaultWidth', options.defaultWidth),
    defaultHeight: resolvePanelDimension('defaultHeight', options.defaultHeight),
    minWidth: resolvePanelDimension('minWidth', options.minWidth),
    minHeight: resolvePanelDimension('minHeight', options.minHeight),
    allowBackup: options.allowBackup ?? PICO_OPTION_DEFAULTS.allowBackup,
    // Copy refreshRates to avoid mutating user input, and filter out
    // non-positive / non-finite entries that would produce invalid
    // meta-data values.
    refreshRates: (options.refreshRates ?? PICO_OPTION_DEFAULTS.refreshRates)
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
function resolvePlatformServiceOptions(
  options: PicoPlatformServicePluginOptions | undefined,
  legacyPicoAppId: string | undefined
): ResolvedPicoPlatformServiceOptions {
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

  const hasIdentity = Boolean(
    picoAppId ||
    picoAppKey ||
    foreign.picoAppId ||
    foreign.picoAppKey ||
    picoMerchantId ||
    picoPayKey ||
    foreign.picoMerchantId ||
    foreign.picoPayKey
  );

  const hasIapIdentity = Boolean(
    (picoMerchantId && picoPayKey) || (foreign.picoMerchantId && foreign.picoPayKey)
  );

  return {
    picoAppId,
    picoAppKey,
    picoMerchantId,
    picoPayKey,
    foreign,
    declareActivities: raw.declareActivities ?? hasIdentity,
    services:
      raw.services && raw.services.length > 0
        ? ([...new Set(raw.services)].sort() as PicoPlatformServiceName[])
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

const PLACEHOLDER_APP_ID_PATTERN =
  /^(?:0+|x+|<.*>|\$\{.*\}|(?:your|replace|placeholder|changeme|todo|insert)\b.*)$/i;

/** True when `value` is a stand-in such as `1234567` or `your-pico-app-id`. */
export function isPlaceholderAppId(value: string): boolean {
  const id = value.trim();
  return PLACEHOLDER_APP_IDS.has(id.toLowerCase()) || PLACEHOLDER_APP_ID_PATTERN.test(id);
}

function assertRealAppId(field: string, value: string | undefined): void {
  const id = nonEmpty(value);
  if (id === null || !isPlaceholderAppId(id)) return;
  throw new Error(
    `[expo-pico-core] ${field} is set to the placeholder ${JSON.stringify(id)}. PICO OS ` +
      'closes an app at launch unless its app ID is registered for the package in the ' +
      'PICO Developer Console. Set ' +
      field +
      ' to that ID (for example from the PICO_APP_ID environment variable), or leave it ' +
      'unset: the pico flavor still builds, but PICO OS will not launch it on a headset.'
  );
}

/**
 * A panel dimension option, or `null` when unset or blank. Anything but a
 * positive dp string stops prebuild here, with the option's name, instead of
 * failing later in the Gradle resource step.
 */
function resolvePanelDimension(field: string, value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === 'string') {
    const dimension = value.trim();
    if (dimension === '') return null;
    if (/^\d+(?:\.\d+)?dp$/.test(dimension) && parseFloat(dimension) > 0) return dimension;
  }
  throw new Error(
    `[expo-pico-core] ${field} must be a positive dp dimension such as "640dp", got ${JSON.stringify(value)}.`
  );
}

function nonEmpty(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

/**
 * Resolve the effective target profile from options.
 * When 'auto', infer from targetDevices, then from xrMode.
 */
export function resolveTargetProfile(
  options: ResolvedPicoOptions
): Exclude<PicoTargetProfile, 'auto'> {
  if (options.targetProfile !== 'auto') {
    return options.targetProfile as Exclude<PicoTargetProfile, 'auto'>;
  }
  const devices = options.targetDevices;
  if (devices.includes('swan')) return 'swan';
  if (devices.includes('pico-4-ultra')) return 'pico4ultra';
  if (devices.includes('pico-4')) return 'pico4';
  if (devices.includes('neo3')) return 'legacy';
  // When no devices are listed, fall back to xrMode-derived guess.
  if (options.xrMode === 'pico-swan') return 'swan';
  return 'pico4';
}

/**
 * Map the plugin-facing xrMode string to the native PicoXRPlatform enum
 * value rendered into MainApplication and BuildConfig.
 */
export function xrModeToNativeEnum(mode: PicoXRMode): 'MOBILE' | 'PICO_OS5' | 'PICO_SWAN' {
  switch (mode) {
    case 'mobile':
      return 'MOBILE';
    case 'pico-os5':
      return 'PICO_OS5';
    case 'pico-swan':
      return 'PICO_SWAN';
  }
}
