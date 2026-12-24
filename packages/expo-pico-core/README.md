# expo-pico-core

[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

Expo config plugin, runtime module and diagnostics CLI for PICO 4, PICO 4 Ultra and PICO OS 6 devices.

`@expo-pico/core` is the package every other [`expo-pico`](https://github.com/mikevocalz/expo-pico) package depends on. Its config plugin writes the PICO product flavor, manifest and Gradle setup during `npx expo prebuild`, so you do not edit the Android project by hand.

## Status

- Platform: Android only.
- XR modes: `pico-os5` for PICO 4 and PICO 4 Ultra (the default), `pico-swan` for PICO OS 6 (Project Swan).
- Architecture: New Architecture only.
- Renderer: the config plugin does not depend on one. The runtime capability calls go through [`@reactvision/react-viro`](https://github.com/ReactVision/viro), the renderer the example app uses.
- Verification: CI builds the example app's `pico` flavor and runs the plugin's unit tests. Nothing in the current version has been run on a headset or an emulator.

## Compatibility

| `expo-pico-core` | Expo SDK | React Native | React | Architecture          |
| ---------------- | -------- | ------------ | ----- | --------------------- |
| 2.x, 3.x         | 58, 59   | 0.88, 0.89   | 19.3  | New Architecture only |

The Viro-backed runtime calls are written against `@reactvision/react-viro` 3.6.0, the version the example app pins. That release declares `expo >=58.0.0 <59.0.0` and `react-native >=0.88.0 <0.89.0` as peers, while this repository builds it on Expo 59 and React Native 0.89.1. See [Viro on Expo 59](../../docs/VIRO-PICO-INTEGRATION.md#viro-on-expo-59) for what that means and how the build copes.

## Install

```bash
yarn add "github:mikevocalz/expo-pico#release/core" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

The `pico` flavor builds without Platform Service credentials. A PICO Developer Console app ID and key are needed only for Platform Service calls: account, achievements, leaderboards, IAP and the like. PICO OS closes an app at launch when its app ID is not registered for the package, so a headset run needs a real ID; see [PICO-ENTITLEMENT-BLOCKS-LAUNCH.md](../../docs/PICO-ENTITLEMENT-BLOCKS-LAUNCH.md).

## Quick start

```ts
// app.config.ts
export default {
  expo: {
    name: 'my-pico-app',
    slug: 'my-pico-app',
    newArchEnabled: true, // required
    // Keep 'default'. A locked orientation writes android:screenOrientation onto
    // MainActivity and overrides the panel dimensions the plugin writes via
    // defaultWidth/defaultHeight. `expo-pico-doctor` flags anything else.
    orientation: 'default',
    plugins: [
      [
        '@expo-pico/core',
        {
          xrMode: 'pico-os5', // PICO 4/4 Ultra; use pico-swan only for Swan devices
          appType: 'vr',
          buildVariant: 'pico',
          platformService: {
            picoAppId: process.env.PICO_PLATFORM_APP_ID,
            picoAppKey: process.env.PICO_PLATFORM_APP_KEY,
          },
          handTracking: true,
          passthrough: true,
          refreshRates: [72, 90, 120],
        },
      ],
    ],
  },
};
```

Then:

```bash
npx expo prebuild --clean
npx expo run:android --variant picoDebug
```

## Plugin options

Every option is optional.

### Platform mode

| Option             | Type                                                      | Default         | Description                                                              |
| ------------------ | --------------------------------------------------------- | --------------- | ------------------------------------------------------------------------ |
| `enabled`          | `boolean`                                                 | `true`          | Master toggle for all PICO mutations                                     |
| `xrMode`           | `'mobile' \| 'pico-os5' \| 'pico-swan'`                   | tracks variant  | Which native runtime `PicoCorePackage` registers at boot                 |
| `appType`          | `'vr' \| 'mr' \| '2d'`                                    | tracks `xrMode` | Launcher enumeration: drives `pvr.app.type` + immersive categories       |
| `buildVariant`     | `'mobile' \| 'pico' \| 'dual'`                            | `'pico'`        | Android product flavor strategy                                          |
| `picoSwan`         | `PicoSwanPluginOptions`                                   | `{}`            | Swan-mode-specific options (subproject path, Maven artifact, source set) |
| `targetProfile`    | `'auto' \| 'legacy' \| 'pico4' \| 'pico4ultra' \| 'swan'` | `'auto'`        | Hardware family hint for runtime                                         |
| `targetDevices`    | `PicoDeviceTarget[]`                                      | `[]`            | Declared supported hardware                                              |
| `minSdkVersion`    | `number`                                                  | `32` / `33`     | Min SDK for the `pico` flavor (Swan bumps to 33)                         |
| `targetSdkVersion` | `number`                                                  | `34`            | Target SDK for the `pico` flavor                                         |

### Platform SDK identity

| Option                              | Type                                                        | Description                                                                                                                                                                                                                                          |
| ----------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `platformService.picoAppId`         | `string`                                                    | PICO Platform app ID (writes `pico_app_id` string resource + BuildConfig field)                                                                                                                                                                      |
| `platformService.picoAppKey`        | `string`                                                    | PICO Platform app key (writes `pico_app_key`)                                                                                                                                                                                                        |
| `platformService.picoMerchantId`    | `string`                                                    | IAP merchant ID (writes `pico_merchant_id`)                                                                                                                                                                                                          |
| `platformService.picoPayKey`        | `string`                                                    | IAP payment key (writes `pico_pay_key`)                                                                                                                                                                                                              |
| `platformService.foreign`           | `{ picoAppId?, picoAppKey?, picoMerchantId?, picoPayKey? }` | Global-region identity siblings (writes `_foreign` resources)                                                                                                                                                                                        |
| `platformService.declareActivities` | `boolean`                                                   | Declare `com.pico.loginpaysdk.UnityAuthInterface` + `PicoSDKBrowser` activities in flavor manifest. Default: true when any identity field is set.                                                                                                    |
| `platformService.services`          | `string[]`                                                  | Which `com.pico.pps:platform-service-*` artifacts to put on the classpath. Default: derived from the installed `@expo-pico/*` packages, de-duplicated. Set it to reach `entitlement`, `compliance`, `sport` or `speech`, which no package wraps yet. |

### Hardware capability declarations

All default to `false` or empty. Each one writes entries to the PICO flavor manifest: a `uses-feature` with `android:required="false"`, a permission, `<application>` meta-data, or a mix. Turning an option off again removes its entries on the next prebuild.

| Option                    | `uses-feature` and permission                                                    | `<application>` meta-data                             |
| ------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `handTracking`            | `pico.hardware.handtracking`, `com.picovr.permission.HAND_TRACKING`              | `handtracking` = `1`, `controller` = `1`              |
| `passthrough`             | `pico.hardware.passthrough`                                                      | none                                                  |
| `sceneUnderstanding`      | `pico.software.scene` (planes only), `com.picovr.permission.SPATIAL_DATA`        | `enable_scene_anchor` = `1`                           |
| `sceneMesh`               | `pico.software.scenemesh` _(seam)_, `com.picovr.permission.SPATIAL_DATA`         | `enable_mesh_anchor` = `1`                            |
| `spatialData`             | `com.picovr.permission.SPATIAL_DATA`, for spatial anchors without scene features | `enable_spatial_anchor` = `1`                         |
| `eyeTracking`             | `pico.hardware.eyetracking`, `com.picovr.permission.EYE_TRACKING`                | `picovr.software.eye_tracking` = `1`                  |
| `faceTracking`            | `pico.hardware.facetracking`, `com.picovr.permission.FACE_TRACKING`              | none                                                  |
| `bodyTracking`            | `pico.hardware.bodytracking` _(seam)_, `com.picovr.permission.BODY_TRACKING`     | `PICO.swift.feature` = `1`                            |
| `spatialAudio`            | `pico.hardware.spatialaudio` _(seam)_                                            | none                                                  |
| `foveatedRendering`       | `pico.hardware.foveation` _(seam)_                                               | `com.pico.foveation.enabled` = `true` _(seam)_        |
| `boundary`                | `pico.hardware.boundary` _(seam)_, `com.picovr.permission.BOUNDARY`              | none                                                  |
| `highSamplingRateSensors` | `android.permission.HIGH_SAMPLING_RATE_SENSORS`                                  | none                                                  |
| `refreshRates`            | none                                                                             | `com.pico.refreshRates` = comma-separated Hz _(seam)_ |
| `controllerHaptics`       | `pico.hardware.controller.haptic` _(seam)_                                       | none                                                  |
| `picoSenseController`     | `pico.hardware.controller` _(seam)_, `com.picovr.permission.CONTROLLER`          | none                                                  |
| `motionTracker`           | `pico.hardware.motiontracker` _(seam)_, `com.picovr.permission.MOTION_TRACKER`   | none                                                  |

The meta-data names `handtracking`, `controller`, `picovr.software.eye_tracking`, `PICO.swift.feature`, `enable_spatial_anchor`, `enable_scene_anchor` and `enable_mesh_anchor` are the ones PICO's Unity OpenXR SDK (`Editor/PICOModifyAndroidManifest.cs`) and Unity Integration SDK (`Editor/PXR_BuildProcessor.cs`) write next to the same permissions, each with the value `1`. `handTracking` writes `controller` as well so the app is not declared hands-only. `withPicoCapabilities.test.ts` pins the names and the option each one follows. They have not been run on a headset.

PICO Spatial SDK 6.2.8 made hand, mesh and plane tracking runtime grants. `HAND_TRACKING` and `SPATIAL_DATA` are requested in the immersive activity: the root registered with `registerImmersiveScene()` asks on mount (after eye tracking), and `capabilities.hand.enable()` asks before it runs. A root that `registerImmersiveScene()` did not register calls `ensureImmersivePermissions(getXrMode())` on mount. Each permission is asked for at most once per process and only when the manifest declares it.

Names marked _(seam)_ are not confirmed against PICO documentation. A `uses-feature` is written with `android:required="false"`, so a wrong name does not block install.

### Spatial / runtime

| Option                        | Type                                                                              | Description                                                             |
| ----------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `spatialMode`                 | `'2d' \| 'windowed' \| 'shared-space' \| 'full-space' \| 'immersive' \| 'volume'` | Spatial rendering mode meta                                             |
| `defaultContainerMode`        | `'window-container' \| 'stage' \| 'none'`                                         | Spatial container type                                                  |
| `entitlementCheck`            | `boolean`                                                                         | Enables PICO DRM entitlement check meta                                 |
| `developerTools`              | `boolean`                                                                         | PICO OS 6 dev-tools overlay opt-in                                      |
| `enableEmulatorOptimizations` | `boolean`                                                                         | Project Swan emulator tweaks (unrequired VR headtracking feature, etc.) |

### Windows

| Option                          | Type      | Default | Description                                                                                    |
| ------------------------------- | --------- | ------- | ---------------------------------------------------------------------------------------------- |
| `windows.translucentMainWindow` | `boolean` | `true`  | Translucent main window on PICO builds. See [PICO OS 5 window rules](#pico-os-5-window-rules). |
| `windows.panelActivity`         | `boolean` | `true`  | Declare `PicoPanelActivity` with its own `pico.vr.position`, for `PicoPanelHost.openPanel()`.  |

### 2D panel

Written to `.MainActivity` and `<application>` in the `pico` / `dual` manifests. Option names match `expo-horizon-core`.

| Option          | Type      | Default | Description                                                     |
| --------------- | --------- | ------- | --------------------------------------------------------------- |
| `defaultWidth`  | `string`  | none    | Initial panel width, e.g. `"1024dp"`.                           |
| `defaultHeight` | `string`  | none    | Initial panel height, e.g. `"640dp"`.                           |
| `minWidth`      | `string`  | none    | Smallest width the panel may be resized to, e.g. `"600dp"`.     |
| `minHeight`     | `string`  | none    | Smallest height the panel may be resized to, e.g. `"400dp"`.    |
| `allowBackup`   | `boolean` | `false` | Allow Android backups. The `mobile` flavor keeps its own value. |

Dimensions must be positive dp strings; anything else stops prebuild with the option's name. `minWidth` and `minHeight` have not been checked on a headset.

### Toolchain

| Option                    | Type      | Default               | Description                                                                |
| ------------------------- | --------- | --------------------- | -------------------------------------------------------------------------- |
| `ndkAbiFilters`           | `boolean` | `xrMode !== 'mobile'` | Restrict `pico`/`dual` flavors to `arm64-v8a`. `mobile` is never filtered. |
| `openXrLoaderDeclaration` | `boolean` | `xrMode !== 'mobile'` | Emit `<uses-native-library>` for `libopenxr_loader.so`                     |
| `openXrLoaderOverlay`     | `boolean` | immersive PICO builds | Use the bundled OpenXR loader override in the `pico`/`dual` flavors.       |
| `viroRendererOverlay`     | `boolean` | `false`               | Stage the bundled `libviro_renderer.so` over react-viro's. `arm64-v8a`.    |

The `pico` and `dual` variants leave `libpxrplatformloader.so` out of the APK (every variant, in a `buildVariant: 'mobile'` app with a PICO `xrMode`). It arrives with `com.pico.pps:pps_platform_java_base`, is 4 KB aligned, and nothing loads it. `libpxrplatformloader4j.so`, the loader the PPS code does load, is still packaged and still 4 KB aligned; see [PPS-16KB-BLOCKER.md](../../docs/PPS-16KB-BLOCKER.md). There is no option for this. The rule is rewritten in `app/build.gradle` on every prebuild.

### OpenXR loader entries for a second renderer flavor

`withPicoOpenXrLoader` is a separate, opt-in plugin exported from `@expo-pico/core/plugin/viro`. `@expo-pico/core` writes its manifest entries to the PICO flavor source set, which sibling flavors such as react-viro's `quest` do not inherit. This plugin writes the Khronos OpenXR loader entries to the main manifest instead:

| Entry                                 | Value                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------- |
| `<uses-permission>`                   | `org.khronos.openxr.permission.OPENXR`, `org.khronos.openxr.permission.OPENXR_SYSTEM` |
| `<queries>` `<provider>`              | `org.khronos.openxr.runtime_broker;org.khronos.openxr.system_runtime_broker`          |
| `<queries>` `<intent>` actions        | `org.khronos.openxr.OpenXRRuntimeService`, `org.khronos.openxr.OpenXRApiLayerService` |
| `<uses-native-library>`               | `libopenxr_loader.so`, `android:required="false"`                                     |
| `<application>` meta-data (PICO only) | `pvr.app.type` = `vr`, kept out of the `quest` flavor                                 |

The two `<intent>` actions are the ones in the Khronos loader's own manifest. Entries are added once and re-running prebuild does not duplicate them. `withPicoFlavorEntries.test.ts` covers the permissions, the provider and both actions. The example app does not use this plugin.

### App Function declarations

| Option         | Type                                           | Default | Description                                                                         |
| -------------- | ---------------------------------------------- | ------- | ----------------------------------------------------------------------------------- |
| `appFunctions` | `{ id: string; enabledByDefault?: boolean }[]` | `[]`    | Android App Functions the PICO flavor exposes. See [App Functions](#app-functions). |

An `id` starts with a letter, then letters, digits, `_`, `.`, `#` or `-`, up to 128 characters. Ids must be unique and an app can declare at most 100. Prebuild stops on anything else and names the entry.

## Build variants

| Variant         | Emitted when                          |
| --------------- | ------------------------------------- |
| `mobileDebug`   | always                                |
| `mobileRelease` | always                                |
| `picoDebug`     | `buildVariant === 'pico'` or `'dual'` |
| `picoRelease`   | `buildVariant === 'pico'` or `'dual'` |
| `dualDebug`     | `buildVariant === 'dual'`             |
| `dualRelease`   | `buildVariant === 'dual'`             |

```bash
# Standard Android phone/tablet
npx expo run:android --variant mobileDebug

# PICO headset
npx expo run:android --variant picoDebug
```

## Runtime JS API

```ts
import {
  // Platform / device
  isPicoBuild,
  isPicoDevice,
  getPicoOsVersion,
  isPicoOsVersionAtLeast,
  getPicoTargetProfile,
  // XR mode + app type
  getXrMode,
  isSwanRuntime,
  getAppType,
  // Spatial
  getSpatialMode,
  // Platform SDK identity
  hasPlatformIdentity,
  hasIapIdentity,
  // Runtime SDK detection
  isPlatformSdkPresent,
  getPlatformSdkVersion,
  getPlatformSdkProbe,
  // Aggregate info
  getPicoRuntimeInfo,
  // Diagnostics
  getPicoDiagnostics,
  formatDiagnostics,
} from '@expo-pico/core';

console.log(getPicoRuntimeInfo());
// {
//   isPicoBuild: true,
//   isPicoDevice: true,
//   xrMode: 'pico-swan',
//   appType: 'vr',
//   spatialMode: 'shared-space',
//   targetProfile: 'swan',
//   picoAppId: 'my-app',
//   hasPlatformIdentity: true,
//   hasIapIdentity: false,
//   platformSdkPresent: true,
//   platformSdkVersion: '1.1.2',
//   swanRuntimeInitialized: true,
//   ...
// }

// PICO OS version as numbers; null off PICO hardware.
getPicoOsVersion(); // { major: 5, minor: 15, patch: 7 }
if (isPicoOsVersionAtLeast('5.15')) {
  // false on phones and Quest, so shared code can call it unguarded
}

const report = await getPicoDiagnostics();
if (report.summary.hasError) {
  console.error(formatDiagnostics(report));
}
```

All device / identity / SDK getters are synchronous. They read compile-time constants and BuildConfig fields resolved at module init.

The package root also exports:

| Export                                                                                                                                                                          | What it does                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `registerImmersiveScene`, `hasImmersiveSceneRegistered`, `IMMERSIVE_ROOT_COMPONENT`                                                                                             | Register the root component the immersive activity mounts.                                                     |
| `enterImmersiveScene()`, `exitImmersiveScene()`, `hasImmersiveActivity()`                                                                                                       | Start and finish the immersive activity. `enterImmersiveScene()` resolves `false` when no scene is registered. |
| `ensureImmersivePermissions`, `ensureEyeTrackingPermission`, `ensureHandTrackingPermission`, `ensureSpatialDataPermission`                                                      | Ask for the runtime tracking permissions the manifest declares.                                                |
| `eyeTrackingPermissionFor`, `PICO_EYE_TRACKING_PERMISSION`, `HORIZON_EYE_TRACKING_PERMISSION`, `PICO_HAND_TRACKING_PERMISSION`, `PICO_SPATIAL_DATA_PERMISSION`                  | The permission names those calls request.                                                                      |
| `setPassthrough()`, `isPassthroughAvailable()`, `pulseHaptic()`, `isHapticsAvailable()`                                                                                         | Passthrough and controller haptics. See [Capability runtime](#capability-runtime).                             |
| `getDeclaredCapabilities`, `getDeclaredRefreshRates`, `getDeclaredTargetDevices`, `getCapabilitySnapshot`, `isCapabilityAvailable`, `display`, `hand`, `controllers`, `sensors` | The members of `capabilities`, exported by name.                                                               |
| `getPicoLocation()`, `requestLocationPermission()`, `isLocationAvailable()`                                                                                                     | Location through `expo-location`.                                                                              |
| `buildDiagnosticsReport`, `readBuildTimeFacts`, `readRuntimeFacts`                                                                                                              | The steps `getPicoDiagnostics()` runs.                                                                         |
| `PicoWindows`, `PicoPanelHost`                                                                                                                                                  | Secondary panels. See [Panels](#panels).                                                                       |
| `PicoAppFunctions`, `addAppFunctionHandlers`                                                                                                                                    | See [App Functions](#app-functions).                                                                           |
| `getIconMesh`, `getLucideIconMesh`, `iconMeshToViroGeometry`, `LUCIDE_ICONS`, `LUCIDE_VERSION`, `DEFAULT_ICON_STROKE_WIDTH`, `DEFAULT_ICON_TOLERANCE`                           | Lucide icons as triangle meshes for the immersive Viro scene.                                                  |

Types: `PicoAppType`, `PicoRuntimeInfo`, `PicoSpatialMode`, `PicoTargetProfileRuntime`, `PicoXRMode`, `HapticHand`, `PicoPlatformSdkProbe`, `ExpoPicoModuleInterface`, `PicoOsVersion`, `PicoCoordinates`, `PicoCapabilityName`, `PicoCapabilitySnapshotEntry`, `PicoDeclaredCapabilities`, `PicoFoveationLevel`, `PicoHighRateSensor`, `PicoDiagnosticsReport`, `DiagnosticFinding`, `DiagnosticSeverity`, `DeclaredFeature`, `DeclaredPermission`, `BuildTimeFacts`, `RuntimeFacts`, `PanelSizeDp`, `PanelOpenedEvent`, `PanelClosedEvent`, `PanelCloseReason`, `ListenerSubscription`, `IconMesh`, `IconMeshOptions`, `ViroIconGeometry`, `ViroIconGeometryOptions` and `LucideIconName`.

## Capability runtime

Every method in the capability runtime performs a real native call. A capability the plugin can declare but that has no method here (eye, face and body tracking, boundary, scene understanding, scene mesh, motion trackers, spatial audio) is a manifest declaration only, and `capabilities.isAvailable(name)` resolves `false` for it.

```ts
import { capabilities } from '@expo-pico/core';

// Synchronous: what did the prebuild plugin declare?
const decl = capabilities.getDeclared();
// { handTracking: true, passthrough: true, eyeTracking: false, ... }

// Snapshot: declared × systemFeature × sdk × fullyAvailable. For a Viro-backed
// capability, sdk says whether the linked renderer build has the call.
const snapshot = await capabilities.getSnapshot();

// The refresh rates the plugin's `refreshRates` option declared. Not a headset query.
const rates = await capabilities.display.getSupportedRefreshRates();

// The calls below reach the Viro renderer's OpenXR view, so they work inside
// the immersive scene only.
await capabilities.display.setPassthroughEnabled(true);

if (await capabilities.isAvailable('handTracking')) {
  await capabilities.hand.enable();
}

// These two need the mikevocalz/virocore fork. On published
// @reactvision/react-viro 3.6.0 isAvailable() is false and they reject with
// NOT_SUPPORTED.
if (await capabilities.isAvailable('foveatedRendering')) {
  await capabilities.display.setFoveationLevel('high');
}
if (await capabilities.isAvailable('controllerHaptics')) {
  await capabilities.controllers.triggerHaptic('left', 0.8, 40);
}

// IMU sensor rate report (pure AOSP, no SDK gating):
const sensors = await capabilities.sensors.getHighRate();
```

The PICO Platform Service SDK (PPS) needs no AAR in your project. `withPicoGradle` registers the public Bytedance Maven repository and adds `com.pico.pps:platform-service-*` to the `pico` and `dual` variants. The PICO Spatial SDK is separate: the `enableSpatialSdk` option of `@expo-pico/spatial` adds its Maven artifacts.

Passthrough, hand tracking, foveation and controller haptics need no AAR. They call the Viro renderer's `com.viro.core.ViroViewOpenXR` in the immersive activity, by reflection, so each one works only on a renderer build whose view has the method:

| Call                                                               | View method                                              | `@reactvision/react-viro` 3.6.0  | `mikevocalz/virocore` fork |
| ------------------------------------------------------------------ | -------------------------------------------------------- | -------------------------------- | -------------------------- |
| `setPassthrough()`, `capabilities.display.setPassthroughEnabled()` | `setPassthroughEnabled(boolean)`                         | yes                              | yes                        |
| `setPassthrough()` level                                           | `setPassthroughStyle(float, float, float, float, float)` | yes                              | yes                        |
| `capabilities.hand.enable()` / `disable()`                         | `setHandTrackingEnabled(boolean)`                        | yes                              | yes                        |
| `pulseHaptic()`, `capabilities.controllers.triggerHaptic()`        | `triggerHaptic(int, float, float)`                       | no, rejects with `NOT_SUPPORTED` | yes                        |
| `capabilities.display.setFoveationLevel()`                         | `setFoveationLevel(int, boolean)`                        | no, rejects with `NOT_SUPPORTED` | yes                        |

Published `@reactvision/react-viro` 3.6.0 has no haptics method and no foveation method on its view. Those two calls need the `mikevocalz/virocore` fork.

Outside the immersive scene these calls reject with a message that starts with `SERVICE_UNAVAILABLE:`. `isPassthroughAvailable()` and `isHapticsAvailable()` are true only while the immersive activity is alive and the renderer build has the call. `capabilities.display.isPassthroughActive()` returns the value this package last requested, because the renderer has no getter for the composited state. The renderer has no getter for the foveation level or the hand-tracking switch either, so keep the value you set.

The method lists come from `javap` on the 3.6.0 `viro_renderer-release.aar` and from `ViroViewOpenXR.java` in the fork. Nothing here has been run on a headset or an emulator.

### Hand joints

This package turns hand tracking on and off. It does not deliver joints. The view holds one `HandUpdateListener` in a private field with no getter, and react-viro's scene navigator sets that field for its own `onHandUpdate` prop. A second listener set from here would replace react-viro's without either side being told, so read joints from react-viro:

```tsx
<ViroXRSceneNavigator
  handTrackingEnabled
  onHandUpdate={(event) => {
    const { left, right } = event.nativeEvent; // null while a hand is not tracked
  }}
/>
```

react-viro documents `handTrackingEnabled` and `onHandUpdate` for Meta Quest.

## App Functions

Android App Functions let the system call a function your app declares. Declare the ids with the `appFunctions` plugin option and answer them in the app entry file:

```ts
// index.js, at module scope
import { addAppFunctionHandlers, getXrMode } from '@expo-pico/core';

addAppFunctionHandlers({
  getRuntimeInfo: () => ({ xrMode: getXrMode() }),
});
```

App Functions are an Android 16 (API 36) platform feature, so they need PICO OS 6. On PICO OS 5 the declaration is ignored and no handler runs. `new PicoAppFunctions().isSupported` is `true` on API 36 and later.

- The platform can start the app only to run a function, with no screen mounted. Register handlers at module scope, not inside a component.
- A handler receives the caller's parameters as an object and returns a value that survives `JSON.stringify`. It may be async. Returning `undefined` answers `null`.
- A call for an id with no handler fails with `NOT_FOUND`. A handler that throws an `Error` whose message starts with `INVALID_ARGUMENT:` fails the call with `INVALID_ARGUMENT`; any other error reaches the caller as `UNKNOWN`.
- A call nobody settles fails on the native side after 30 seconds.
- `addAppFunctionHandlers()` returns a subscription with `remove()`. On a build without the native library it does nothing.

For lower-level access, `PicoAppFunctions.addOnInvocationListener()` delivers each `AppFunctionInvocation` (`functionId`, `parametersJson`, `callingPackage`, `respond()`, `fail()`). Types: `AppFunctionHandler`, `AppFunctionInvocation`, `AppFunctionFailureCode`.

The plugin writes the `pico_app_functions.xml` asset and one `AppFunctionService` manifest entry into the PICO flavor. CI builds this and the plugin is unit-tested. It has not been run on a headset.

## Removed in 3.0

3.0 is the pending major version; see [Migrating to 3.0](../../docs/MIGRATING-TO-3.0.md). These exports are gone from `capabilities`, from the package root and from `PicoRuntime`. Each one rejected on every call or never fired, and neither renderer build has a method for it. The `NOT_IMPLEMENTED` code they rejected with is removed as well, since nothing throws it now.

| Removed API                                                                                                                                                                  | Why                                                                                                        | Use instead                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `capabilities.hand.getPose()`, `PicoHandPose`, `PicoHandPoseSide`                                                                                                            | The renderer keeps one hand listener and react-viro owns it. A second listener would cut react-viro's off. | `onHandUpdate` on react-viro's `ViroXRSceneNavigator`                                                                                                           |
| `capabilities.display.getCurrentRefreshRate()`, `setRefreshRate()`                                                                                                           | No native call behind them.                                                                                | The `refreshRates` plugin option. `getSupportedRefreshRates()` reads it back.                                                                                   |
| `capabilities.display.getFoveationLevel()`                                                                                                                                   | No renderer build has a getter.                                                                            | Keep the level you passed to `setFoveationLevel()`.                                                                                                             |
| `capabilities.eye`, `PicoEyePose`                                                                                                                                            | No native call behind them.                                                                                | Nothing in this package. `ensureEyeTrackingPermission()` still asks for the permission.                                                                         |
| `capabilities.face`, `capabilities.body`, `PicoBodyJoint`                                                                                                                    | No native call behind them.                                                                                | Nothing in this package.                                                                                                                                        |
| `capabilities.boundary`                                                                                                                                                      | No native call behind it.                                                                                  | Nothing in this package. react-viro exports `requestSpaceSetup` for the room setup flow.                                                                        |
| `capabilities.scene`, `PicoDetectedPlane`                                                                                                                                    | No native call behind them.                                                                                | react-viro's plane and anchor components. `ensureSpatialDataPermission()` still asks.                                                                           |
| `capabilities.controllers.list()`, `PicoController`                                                                                                                          | No native call behind them.                                                                                | react-viro's controller events.                                                                                                                                 |
| `capabilities.motionTracker`, `PicoMotionTracker`                                                                                                                            | No native call behind them.                                                                                | Nothing in this package.                                                                                                                                        |
| `capabilities.spatialAudio`                                                                                                                                                  | No native call behind it.                                                                                  | react-viro's `ViroSpatialSound`.                                                                                                                                |
| `addPassthroughDialListener()`, `PassthroughLevelEvent`, `Subscription`                                                                                                      | No renderer build reports the passthrough dial, so the listener never fired.                               | Nothing.                                                                                                                                                        |
| `PicoRuntime` members for all of the above, `PicoRuntime.removeListener()`, `PicoVec3`, `PicoQuat`, `PicoExtent`, `PicoJoint`, `PicoControllerHand`, `PicoTrackerAttachment` | They served only the calls above.                                                                          | Nothing.                                                                                                                                                        |
| `getPlatformSdkVersion()` returning `"present"`                                                                                                                              | It was a placeholder, not a version.                                                                       | The same call. It now returns the linked SDK's `VERSION_NAME`, for example `1.1.2`, or `null` when the SDK has none. `isPlatformSdkPresent()` reports presence. |
| `storage` and `rtc` keys of `getPlatformSdkProbe()`                                                                                                                          | `@expo-pico/storage` and `@expo-pico/rtc` no longer exist.                                                 | Nothing. See [Migrating to 3.0](../../docs/MIGRATING-TO-3.0.md#deleted-packages).                                                                               |

The plugin options with the same names (`eyeTracking`, `boundary`, `sceneMesh` and the rest) are unchanged. They write manifest entries.

## PICO OS 5 window rules

These come from reading framework.jar and services.jar on a PICO 4 Ultra running OS 5.15.7. Every app that installs this package gets the defaults below in its PICO flavor manifest; the `windows` plugin option turns each one off.

1. **One launcher tile.** PICO OS lists every activity whose intent-filter pairs `android.intent.action.MAIN` with a PICO, OpenXR or Oculus VR category, so a second such activity is a second tile. The prebuild moves `.VRActivity` from `MAIN` to `com.viro.intent.action.VR` (Viro starts it by explicit intent), and both the prebuild and `android/one-launcher-tile.gradle` fail when more than one activity is launcher-visible.
2. **Activities share a window by `pico.vr.position`.** Activities of one package reuse a single 2D window when their `pico.vr.position` meta-data match, and an activity without the key counts as `"far"`. A second activity with the main window's value replaces the main window instead of opening beside it. `"near"` makes a popup that PICO hides on any click outside it, so never use it for a panel. The panel activity this package declares uses `"rail"`, a value PICO does not map to a window type, so it gets a window of its own. The prebuild and `android/pico-window-positions.gradle` (applied to `app/build.gradle`, reading each variant's merged manifest) fail when an activity sets `"near"` or sets a position another activity already has, the implicit `"far"` included. Activities that leave the key unset are not reported against each other, and immersive activities (`pvr.app.type=vr`) are skipped.
3. **Window size comes from the launch.** OS 5 reads `<layout>` only for system apps. The one per-launch size it reads is the `ActivityOptions` bundle `pico:activity.data` with `override_app_width` and `override_app_height` in pixels; both must be positive and must differ. `PicoPanelHost.openPanel()` takes dp and converts at the launching window's density.
4. **Windows cannot be attached to each other.** An activity window cannot be parented to another, so a rail or toolbar cannot be its own window pinned beside the main one. Draw it inside the main window. For that, the main activity gets a translucent window with a transparent background, set again after the splash screen swaps the theme; PICO composites window alpha, so anything you do not paint shows passthrough. With this on, give your screens their own background.
5. **App displays are secure.** Each app's virtual display is `FLAG_SECURE`, so screenshots of it come out black. Only the composited `adb exec-out screencap -p` shows the app.
6. **Hidden APIs are blocked.** `ExtPanelWrapper` and `native_shell` are not reachable from a third-party app. This package does not use them.

### Panels

```ts
import { AppRegistry } from 'react-native';
import { PicoWindows } from '@expo-pico/core';

AppRegistry.registerComponent('NotesPanel', () => NotesPanel);

const windows = new PicoWindows();
if (windows.isPanelAvailable) {
  const host = await windows.createPanelHost();
  const closed = host.addOnPanelClosedListener(({ name, reason }) => {
    console.log(`${name} closed by the ${reason}`);
  });
  await host.openPanel('NotesPanel', { widthDp: 480, heightDp: 640 }, { noteId: '42' });
  // later
  await host.closePanel('NotesPanel');
  closed.remove();
}
```

A panel is a second React Native surface on the app's one runtime, so it shares module state with the main window. PICO OS picks where it opens. `createPanelHost()` rejects on builds without the panel activity: any non-PICO build, or a PICO build with `windows.panelActivity: false`.

### Opting out

```js
[
  '@expo-pico/core',
  {
    windows: {
      translucentMainWindow: false, // keep the theme's opaque window background
      panelActivity: false, // do not declare PicoPanelActivity
    },
  },
];
```

The position checks always run; they only report activities that set `pico.vr.position`.

## CLI: `expo-pico-doctor`

Ships as a binary alongside the JS API. Lints your `app.config` against the checks the prebuild pass emits, without running `npx expo prebuild`, plus three that need the filesystem: a duplicate PPS dependency block, a vendored AAR shadowing the Maven copy, and a `com.pico.pps` coordinate pinned to an unsupported version.

```bash
npx expo-pico-doctor                  # pretty output
npx expo-pico-doctor --json           # machine-readable
npx expo-pico-doctor --fail-on-warning # CI gate
```

## One copy of the SDK, however many packages you install

The `@expo-pico/core` config plugin declares every `com.pico.pps` coordinate
that is packaged into the APK, in the app module, once. Each sibling package
declares the service it wraps as `compileOnly`, so it compiles against the SDK
and packages nothing. Adding `@expo-pico/social` to an app that already has
`@expo-pico/account` never adds a second runtime copy.

Which services get declared is derived from the packages actually
installed, de-duplicated: `social` and `rooms` both need the `friend`
service and produce one line between them. If detection can't see
`node_modules`, all eleven are declared, so a miss costs APK size and not a
`ClassNotFoundException`.

Two things outside the plugin's control could still duplicate, and both are
guarded:

- A vendored AAR shadowing the Maven copy. PICO's docs tell you to drop
  SDK AARs into `android/app/libs/`. The generated `fileTree` over that
  directory excludes every filename Maven already supplies, so a stray
  `platform-service-auth-1.0.0.aar` can't trigger `Duplicate class
com.pico.pps.…`. Unrelated vendored libraries still load normally.
- Version skew. All eleven services share `com.pico.pps:pps_sdk_base`,
  and the repo publishes newer lines than the one pinned here. Gradle picks
  the highest version it sees, so one foreign declaration is enough to move
  the shared base while the services stay behind. A `constraints` block in
  the app module and a `resolutionStrategy` under `allprojects` hold every
  pinned coordinate at one version.

`npx expo-pico-doctor` reports all three failure modes. See
[docs/PPS-ARTIFACTS.md](https://github.com/mikevocalz/expo-pico/blob/main/docs/PPS-ARTIFACTS.md)
for the resolved artifact list, the per-package service map, and how to
reproduce the resolution locally.

## Sibling packages

Each sibling adds one native surface and a matching JS API. All of them declare `@expo-pico/core` as a peer dependency.

| Package                                                                                                         | Surface                                             |
| --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| [`expo-pico-spatial`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-spatial)             | WindowContainers, Full Space, eye and body tracking |
| [`expo-pico-account`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-account)             | PICO account identity                               |
| [`expo-pico-iap`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-iap)                     | PICO store in-app purchases                         |
| [`expo-pico-notifications`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-notifications) | Push registration + tokens                          |
| [`expo-pico-rooms`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-rooms)                 | Friends and the rooms they are in                   |
| [`expo-pico-achievements`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-achievements)   | Achievements                                        |
| [`expo-pico-leaderboards`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-leaderboards)   | Leaderboards                                        |
| [`expo-pico-social`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-social)               | Friends, presence, invites                          |
| [`expo-pico-subscription`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-subscription)   | Subscription billing + entitlements                 |
| [`expo-pico-app-kit`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-app-kit)             | App-level helpers built on the packages above       |

## Limitations

- Android only. No iOS, no web.
- New Architecture only. `newArchEnabled: true` is required.
- Some capability names are unconfirmed and marked _(seam)_ in the options table.
- PPS-backed sibling packages return `SERVICE_UNAVAILABLE` on the `mobile` flavor and on non-PICO hardware.
- Passthrough, hand tracking, foveation and haptics call the Viro renderer and work only inside the immersive scene; see [Capability runtime](#capability-runtime).
- Nothing in the current version has been run on a headset or an emulator.

## Links

- Top-level [README](https://github.com/mikevocalz/expo-pico#readme)
- Issues: https://github.com/mikevocalz/expo-pico/issues
