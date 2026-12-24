# Migrating from ReactVision/Viro (Quest) to expo-pico

How to add the PICO flavor to an Expo app that already renders with [`@reactvision/react-viro`](https://github.com/ReactVision/viro) on its Quest (`QUEST` / OpenXR) path.

> For the PICO-aware Viro fork, use [Viro + Expo-PICO integration](VIRO-PICO-INTEGRATION.md). It documents the native renderer, React API, PICO flavor and CLI as one coordinated build. The steps below do not describe the fork’s built-in PICO support.

Status: CI builds the example app with published `@reactvision/react-viro` 3.6.0 for the `mobile`, `quest` and `pico` flavors. That pairing has not been run on a PICO headset or the PICO emulator. 3.6.0 declares peers of Expo 58 and React Native 0.88, and this repo is on Expo 59 and React Native 0.89; see [Viro on Expo 59](./VIRO-PICO-INTEGRATION.md#viro-on-expo-59).

This guide is not a 1:1 port. Viro's native surface (`<ViroScene>`, `<ViroNode>`, `<ViroSphere>`, etc.) is a scene graph; `expo-pico` is platform plumbing. Your scene graph keeps working. The port is about which config plugin sets up the Android native project and which launcher contract the APK enumerates under. Rendering code is unchanged.

Viro is the renderer used by this repo's example app and is actively maintained by [ReactVision](https://github.com/ReactVision/viro) (community fork since 2023). `expo-pico-core` only touches config / manifest / Gradle, never rendering. Keep your `<ViroScene>` / `<ViroNode>` JSX. See [Option A](#option-a-keep-viro-for-rendering-add-expo-pico-core-for-pico-plumbing) below.

## Conceptual mapping

| Concern                            | Viro (Quest)                           | `expo-pico-core`                                                                                    |
| ---------------------------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Top-level plugin                   | `withViro`                             | `expo-pico-core` (plugin registered in `plugins` array of `app.config.ts`)                          |
| Native package registration target | `ReactViroPackage(ViroPlatform.QUEST)` | `PicoCorePackage(PicoXRPlatform.PICO_OS5)` or `…PICO_SWAN`                                          |
| Platform-mode option               | `android.xRMode: ['QUEST']`            | `xrMode: 'pico-os5'` or `'pico-swan'`                                                               |
| New-Architecture check             | none                                   | warning-only check (`withPicoNewArchCheck`)                                                         |
| Launcher contract                  | Meta's, none for PICO                  | `pvr.app.type` + OpenXR `IMMERSIVE_HMD` + `com.pico.intent.category.VR` + `<queries>`               |
| Platform SDK identity              | not emitted                            | `pico_app_id` / `pico_app_key` string resources + login/browser activities                          |
| Hardware capability features       | Quest capability options               | Manifest flags for hand, passthrough, eye, face, body, foveation, refresh rates, boundary, mesh     |
| NDK ABI filter                     | arm64 for Quest only                   | `ndk { abiFilters 'arm64-v8a' }` on pico flavor (default on)                                        |
| OpenXR loader declaration          | none (consumer responsibility)         | `<uses-native-library android:name="libopenxr_loader.so"/>` (default on)                            |
| Runtime SDK detection              | none                                   | `PicoDevice.classPresent()` reflection probes: `getPlatformSdkProbe()` returns per-surface presence |
| Prebuild diagnostics               | none for PICO                          | `withPicoDiagnostics` checks plus standalone `expo-pico-doctor` CLI                                 |
| Runtime diagnostics                | none                                   | `getPicoDiagnostics()` returns structured findings plus Platform SDK probe and `formatDiagnostics`  |
| Rendering                          | Viro's own native scene graph          | renderer-agnostic (plugin never touches rendering code)                                             |

The capability flags write manifest entries. Only passthrough, hand tracking, foveation and controller haptics have a runtime call in `@expo-pico/core`; [Migrating to 3.0](./MIGRATING-TO-3.0.md) lists the calls that were removed.

## Option A: keep Viro for rendering, add `expo-pico-core` for PICO plumbing

Use this when you want to keep your scene graph. The PICO-aware fork uses `android.xRMode: ['PICO']` and the native OpenXR renderer. The published 3.6.0 plugin accepts `AR`, `GVR`, `OVR_MOBILE` and `QUEST` and filters out `PICO`. AR/GVR on a flat Android surface is not an immersive PICO renderer.

### 1. Add `expo-pico-core` alongside Viro

```bash
yarn add "github:mikevocalz/expo-pico#release/core" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

### 2. Update `app.config.ts`

Keep Viro in the plugins array and add `@expo-pico/core` after it. That is the order `example/app.config.ts` uses and CI builds:

```ts
// app.config.ts
export default {
  expo: {
    name: 'my-xr-app',
    newArchEnabled: true,
    // 'default' — a locked orientation writes android:screenOrientation onto
    // MainActivity and overrides the panel dimensions the plugin writes via
    // defaultWidth/defaultHeight. `expo-pico-doctor` flags anything else.
    orientation: 'default',
    plugins: [
      // EXISTING: your Viro plugin
      [
        '@reactvision/react-viro',
        {
          android: {
            // 'PICO' is read by the fork and filtered out by published 3.6.0.
            xRMode: ['QUEST', 'PICO'],
          },
        },
      ],

      // NEW: add after Viro
      [
        '@expo-pico/core',
        {
          xrMode: 'pico-os5',
          appType: 'vr',
          buildVariant: 'pico',
          platformService: {
            picoAppId: process.env.PICO_PLATFORM_APP_ID,
            picoAppKey: process.env.PICO_PLATFORM_APP_KEY,
          },
          handTracking: true,
          passthrough: true,
        },
      ],
    ],
  },
};
```

`@expo-pico/core` writes the PICO entries into the pico flavor's manifest (`app/src/pico/AndroidManifest.xml`), so they stay out of the mobile and Quest builds. The example also ships Quest through `expo-horizon-core`; a PICO-only app on the published 3.6.0 plugin has not been built here.

### 3. Drop `OVR_MOBILE` from `xRMode`

Viro's `OVR_MOBILE` mode targets Meta's VrApi native libraries, which PICO does not ship. Leave it out of a PICO build. The PICO launcher lists the app as immersive because of the launcher contract `expo-pico-core` writes, whatever Viro's `xRMode` holds.

### 4. Rebuild

```bash
npx expo prebuild --clean
npx expo run:android --variant picoDebug
```

Inspect the merged manifest if you want to verify the PICO flavor entries landed alongside Viro's:

```bash
aapt dump xmltree android/app/build/outputs/apk/pico/debug/app-pico-debug.apk AndroidManifest.xml \
  | grep -E 'pvr\.app\.type|IMMERSIVE_HMD|viro|ReactViroPackage'
```

### 5. Gotchas

- `missingDimensionStrategy`: `expo-pico-core` introduces a `device` flavor dimension. If Viro or any other plugin declares its own dimension, add `missingDimensionStrategy` entries in `android/app/build.gradle` for cross-dimension resolution.
- Viro's `<queries>`: the 3.6.0 plugin adds its ARCore package to the existing `<queries>` block, next to `expo-pico-core`'s `com.pico.os.systemui` and `com.pico.platform`. Older Viro releases replaced the block; see [FAQ 15](./FAQ.md).
- Viro's sensor permissions: Viro declares camera, accelerometer, gyroscope, sensor features. `expo-pico-core` doesn't touch these; they survive merge.

## What Viro's Quest plumbing does that `expo-pico-core` deliberately does not

- `OVR_MOBILE` enum reused for Swan. Swan gets its own `PICO_SWAN` value in a PICO-owned enum, so no Oculus SDK assumption carries over.
- `settings.gradle` unconditional subproject inclusion. Viro's helper has no idempotency check; re-prebuilding duplicates `include` lines. `withPicoSettingsGradle` is marker-guarded and opt-in.
- Oculus-specific manifest categories. `com.oculus.intent.category.VR`, `oculus.software.handtracking`, `com.oculus.supportedDevices`, `com.oculus.permission.USE_ANCHOR_API`: none of these are valid on PICO OS. Equivalent entries live under `com.pico.*` / `pico.hardware.*` / `pico.software.*`.
- Per-mode package accumulation. Viro registers one `ReactViroPackage` per active `xRMode` entry. PICO OS 5 and Swan are mutually exclusive at boot; exactly one `PicoCorePackage` is registered.
- Gradle classpath overrides. Viro rewrites the AGP classpath in the root `build.gradle`. The Expo SDK 59 toolchain owns the project AGP line; expo-pico does not force a competing project-wide AGP version.
- Forcing `minSdkVersion` 24. Viro's `withViroProjectBuildGradle` hardcodes min SDK 24. The plugin's default is 32, or 33 with `xrMode: 'pico-swan'`, and it writes that floor on the PICO flavors only.

## Diagnostic gates

After porting, run the PICO-specific gates before submitting to the store:

```bash
# Lint the plugin config without building
npx expo-pico-doctor --fail-on-warning

```

Then read `getPicoDiagnostics()` on a headset from a development build. No dated device run of this migration is recorded in this repo.

## Questions

See the [FAQ](./FAQ.md) and the [issues tracker](https://github.com/mikevocalz/expo-pico/issues).
