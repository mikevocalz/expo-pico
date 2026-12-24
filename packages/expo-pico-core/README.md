# expo-pico-core

[![stable](https://img.shields.io/badge/PPS_1.x-stable-0B0B0C?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

Expo config plugin, runtime module, and diagnostics CLI for PICO OS 6 / Project Swan XR devices.

`expo-pico-core` is the foundation of the [`expo-pico`](https://github.com/mikevocalz/expo-pico) package family. It configures your Expo Android project to build and run on PICO headsets (PICO 4, PICO 4 Ultra, Swan) via Continuous Native Generation. No manual Android project editing required.

## Status

- Maturity: stable candidate
- Platform: Android only (PICO is Android-only)
- Runtime target: PICO OS 6 (PICO 4 / 4 Ultra / Swan / Neo3), Android New Architecture
- Renderer: renderer-agnostic. Works with [`@reactvision/react-viro`](https://github.com/ReactVision/viro) (the example app's renderer), Unity-as-a-Library, and any Android renderer that uses the system OpenXR loader

## Compatibility

| `expo-pico-core` | Expo SDK | React Native | React | Architecture          |
| ---------------- | -------- | ------------ | ----- | --------------------- |
| 1.0.x            | 58       | 0.88         | 19.3  | New Architecture only |

## Install

```bash
yarn add "github:mikevocalz/expo-pico#release/core" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

Headset-only XR builds need **no Platform Service credentials**. A PICO Developer Console app ID/key is only required for account, achievements, leaderboards, IAP and similar Platform Service calls. The config plugin generates the `pico` flavor without those values; no manual native file edits are needed.

## Quick start

```ts
// app.config.ts
export default {
  expo: {
    name: 'my-pico-app',
    slug: 'my-pico-app',
    newArchEnabled: true, // required
    // 'default' — a locked orientation writes android:screenOrientation onto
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

Full plugin option reference. All options are optional; defaults shown below.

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

All default to `false` / empty. Each emits `uses-feature` (`android:required="false"`), permission(s), and/or meta-data entries.

| Option                    | Surfaces                                                                                              |
| ------------------------- | ----------------------------------------------------------------------------------------------------- |
| `handTracking`            | `pico.hardware.handtracking` + `com.picovr.permission.HAND_TRACKING`                                  |
| `passthrough`             | `pico.hardware.passthrough`                                                                           |
| `sceneUnderstanding`      | `pico.software.scene` (plane-only) + `com.picovr.permission.SPATIAL_DATA`                             |
| `sceneMesh`               | `pico.software.scenemesh` (distinct from `sceneUnderstanding`) + `com.picovr.permission.SPATIAL_DATA` |
| `spatialData`             | `com.picovr.permission.SPATIAL_DATA`, for spatial anchors without scene features                      |
| `eyeTracking`             | `pico.hardware.eyetracking` + `com.picovr.permission.EYE_TRACKING`                                    |
| `faceTracking`            | `pico.hardware.facetracking` + `com.picovr.permission.FACE_TRACKING`                                  |
| `bodyTracking`            | `pico.hardware.bodytracking` + `com.picovr.permission.BODY_TRACKING` _(seam)_                         |
| `spatialAudio`            | `pico.hardware.spatialaudio` _(seam)_                                                                 |
| `foveatedRendering`       | `pico.hardware.foveation` + `com.pico.foveation.enabled=true` meta _(seam)_                           |
| `boundary`                | `pico.hardware.boundary` + `com.picovr.permission.BOUNDARY` _(seam)_                                  |
| `highSamplingRateSensors` | `android.permission.HIGH_SAMPLING_RATE_SENSORS`                                                       |
| `refreshRates`            | `com.pico.refreshRates` meta with comma-separated Hz values _(seam)_                                  |

PICO Spatial SDK 6.2.8 made hand, mesh and plane tracking runtime grants. `HAND_TRACKING` and `SPATIAL_DATA` are requested in the immersive activity: the root registered with `registerImmersiveScene()` asks on mount (after eye tracking), and `capabilities.hand.enable()` and the `capabilities.scene.*` calls ask before they run. A root that `registerImmersiveScene()` did not register calls `ensureImmersivePermissions(getXrMode())` on mount. Each permission is asked for at most once per process and only when the manifest declares it.

Values marked _(seam)_ are best-known key names pending PICO doc confirmation. Emitted with `required="false"` so misnames are install-safe.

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
| `defaultWidth`  | `string`  | —       | Initial panel width, e.g. `"1024dp"`.                           |
| `defaultHeight` | `string`  | —       | Initial panel height, e.g. `"640dp"`.                           |
| `minWidth`      | `string`  | —       | Smallest width the panel may be resized to, e.g. `"600dp"`.     |
| `minHeight`     | `string`  | —       | Smallest height the panel may be resized to, e.g. `"400dp"`.    |
| `allowBackup`   | `boolean` | `false` | Allow Android backups. The `mobile` flavor keeps its own value. |

Dimensions must be positive dp strings; anything else stops prebuild with the option's name. `minWidth` and `minHeight` have not been checked on a headset.

### Toolchain

| Option                    | Type      | Default               | Description                                                                |
| ------------------------- | --------- | --------------------- | -------------------------------------------------------------------------- |
| `ndkAbiFilters`           | `boolean` | `xrMode !== 'mobile'` | Restrict `pico`/`dual` flavors to `arm64-v8a`. `mobile` is never filtered. |
| `openXrLoaderDeclaration` | `boolean` | `xrMode !== 'mobile'` | Emit `<uses-native-library>` for `libopenxr_loader.so`                     |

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
//   platformSdkVersion: '3.2.0',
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

## Capability runtime

Every prebuild capability flag (eye tracking, passthrough, foveated rendering, boundary, scene mesh, controller haptics, …) has a matching runtime API. Most of the XR methods have no native code yet and reject with `NOT_IMPLEMENTED` on a PICO build, so check `capabilities.isAvailable(name)` before calling them.

```ts
import { capabilities } from 'expo-pico-core';

// Synchronous: what did the prebuild plugin declare?
const decl = capabilities.getDeclared();
// { handTracking: true, passthrough: true, eyeTracking: false, ... }

// Snapshot: declared × systemFeature × sdk × fullyAvailable. fullyAvailable is
// also false while this package has no native code for the capability.
const snapshot = await capabilities.getSnapshot();

// Display surfaces. setRefreshRate and setFoveationLevel reject with
// NOT_IMPLEMENTED in this release:
await capabilities.display.setRefreshRate(90);
const rates = await capabilities.display.getSupportedRefreshRates();
await capabilities.display.setFoveationLevel('high');
// Inside the immersive scene only; calls the Viro renderer's OpenXR view.
await capabilities.display.setPassthroughEnabled(true);

// Tracking, boundary, scene, the controller list and Motion Tracker have no native code
// in this release: isAvailable() is false and the calls reject with
// NOT_IMPLEMENTED, so gate every one of them.
if (await capabilities.isAvailable('eyeTracking')) {
  await capabilities.eye.enable();
  const pose = await capabilities.eye.getPose();
}
const hand = await capabilities.hand.getPose();
const joints = await capabilities.body.getJoints();
const weights = await capabilities.face.getWeights();

// Boundary + scene:
const geom = await capabilities.boundary.getGeometry();
const planes = await capabilities.scene.getPlanes();

// Controllers + Motion Tracker:
const ctrls = await capabilities.controllers.list();
// Inside the immersive scene only, and only with a Viro renderer that has
// ViroViewOpenXR.triggerHaptic (the mikevocalz/virocore fork).
await capabilities.controllers.triggerHaptic('left', 0.8, 40);
const trackers = await capabilities.motionTracker.list();

// IMU sensor rate report (pure AOSP, no SDK gating):
const sensors = await capabilities.sensors.getHighRate();
```

The capability runtime is reflection-gated on the Kotlin side. For the modern PPS surfaces (account, IAP, social, friend, leaderboards, achievements, notifications, entitlement, compliance, sport, speech) there's nothing to "drop in" — `withPicoGradle` registers the public Bytedance Maven repo and pulls `com.pico.pps:platform-service-*` into the `picoDebug` flavor automatically, so the PPS classes resolve at runtime with no further setup. The reflection layer is what lets sibling packages stay decoupled across PPS / legacy PVR class-name variance and across the `mobile` vs `picoDebug` split. For the Spatial SDK surfaces still gated by the older PVR-prefixed SDK you still drop the legacy AAR into `vendor/pico-sdk/` or `android/app/libs/`; the probes light up the same way.

Programmatic passthrough and controller haptics need no AAR. `setPassthrough()`, `capabilities.display.setPassthroughEnabled()`, `pulseHaptic()` and `capabilities.controllers.triggerHaptic()` call the Viro renderer's `ViroViewOpenXR` in the immersive activity:

| Call                         | `@reactvision/react-viro` 3.5.0 renderer | `mikevocalz/virocore` fork |
| ---------------------------- | ---------------------------------------- | -------------------------- |
| Passthrough on/off and level | yes                                      | yes                        |
| Controller haptics           | no, rejects with `NOT_SUPPORTED`         | yes                        |

Outside the immersive scene these calls reject with a message that starts with `SERVICE_UNAVAILABLE:`. `isPassthroughAvailable()` and `isHapticsAvailable()` are true only while the immersive activity is alive and the renderer build has the call. `capabilities.display.isPassthroughActive()` returns the value this package last requested, because the renderer has no getter for the composited state. This path is implemented against those two renderer builds and has not been run on a headset.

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

`expo-pico-core` declares every `com.pico.pps` coordinate, in the app
module, **once**. No sibling package declares one — they reach the SDK
through `implementation project(':expo-pico-core')`. Adding
`@expo-pico/social` to an app that already has `@expo-pico/account` adds a
project dependency, never a second Maven coordinate, so there is nothing to
duplicate.

Which services get declared is derived from the packages actually
installed, de-duplicated: `social` and `rooms` both need the `friend`
service and produce one line between them. If detection can't see
`node_modules`, all eleven are declared — a miss costs APK size, never a
`ClassNotFoundException`.

Two things outside the plugin's control could still duplicate, and both are
guarded:

- **A vendored AAR shadowing the Maven copy.** PICO's docs tell you to drop
  SDK AARs into `android/app/libs/`. The generated `fileTree` over that
  directory excludes every filename Maven already supplies, so a stray
  `platform-service-auth-1.0.0.aar` can't trigger `Duplicate class
com.pico.pps.…`. Unrelated vendored libraries still load normally.
- **Version skew.** All eleven services share `com.pico.pps:pps_sdk_base`,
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

Each sibling adds a narrow native surface and a matching JS API. All are peer-depend on `expo-pico-core`.

| Package                                                                                                         | Surface                                        |
| --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| [`expo-pico-spatial`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-spatial)             | Spatial anchors, containers, space transitions |
| [`expo-pico-account`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-account)             | PICO account identity                          |
| [`expo-pico-iap`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-iap)                     | PICO store in-app purchases                    |
| [`expo-pico-notifications`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-notifications) | Push registration + tokens                     |
| [`expo-pico-rtc`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-rtc)                     | Real-time voice channels                       |
| [`expo-pico-rooms`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-rooms)                 | Rooms + matchmaking                            |
| [`expo-pico-achievements`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-achievements)   | Achievements                                   |
| [`expo-pico-leaderboards`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-leaderboards)   | Leaderboards                                   |
| [`expo-pico-social`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-social)               | Friends, presence, invites                     |
| [`expo-pico-storage`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-storage)             | Cloud storage                                  |
| [`expo-pico-subscription`](https://github.com/mikevocalz/expo-pico/tree/main/packages/expo-pico-subscription)   | Subscription billing + entitlements            |

## Limitations

- Android / PICO OS 6 only. No iOS. No web.
- New Architecture only. `newArchEnabled: true` is required.
- Plugin emits a single `withDangerousMod` when writing the PICO-flavor source-set manifest. That is the only filesystem mutation; every other mutation uses safe structured mods.
- Some hardware capability keys are best-known seams, flagged in the options table. Emitted with `android:required="false"` so misnames are install-safe.
- PICO Platform Service SDK (PPS) bindings (account, IAP, social, friend, leaderboards, achievements, notifications, entitlement, compliance, sport, speech) are live on `picoDebug` builds — `withPicoGradle` pulls `com.pico.pps:platform-service-*` from the public Bytedance Maven automatically, so consumers don't drop any AAR. PPS-backed siblings only return `SERVICE_UNAVAILABLE` on the `mobile` flavor, on non-PICO hardware, or if Gradle was offline at prebuild time. `expo-pico-spatial` still rides the older PVR-prefixed AAR (`com.pvr.spatial:spatial-sdk:1.0.0`), which is not on public Maven and does require dropping the AAR into `vendor/pico-sdk/` or `android/app/libs/`. `expo-pico-core`'s programmatic `setPassthrough()` and haptics need no AAR; they call the Viro renderer (see Capability runtime).

## Links

- Top-level [README](https://github.com/mikevocalz/expo-pico#readme)
- Issues: https://github.com/mikevocalz/expo-pico/issues

## License

MIT
