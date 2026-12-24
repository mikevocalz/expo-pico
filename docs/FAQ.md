# FAQ

Answers to common questions about building Expo apps for PICO with these packages. If yours isn't here, open a [GitHub issue](https://github.com/mikevocalz/expo-pico/issues).

## 1. Why Expo config plugins instead of a bare React Native library?

PICO support needs changes to the Android project that a runtime library cannot make from JS: product flavors, launcher categories, BuildConfig fields, the pico flavor manifest and Platform SDK identity resources. A config plugin makes those changes again on every `expo prebuild --clean`.

The plugin runs at prebuild time. The runtime modules are [Nitro Modules](https://nitro.margelo.com) V1 HybridObjects. Each package constructs its own with `new X()` through `resolveHybridObject()`, which returns `null` when the native library is not in the build. The packages need both parts: a config plugin cannot expose native APIs to JS, and a native module cannot rewrite your Gradle files.

## 2. Why is this Android-only?

PICO headsets run Android and there is no iOS PICO runtime. The ten packages with native code each have an `android/` directory, and no package has an `ios/` directory.

## 3. Why require the New Architecture?

The packages declare a React Native peer range of `>=0.88.0 <0.90.0` and this repo builds on 0.89.1. React Native removed the Legacy Architecture in 0.82, so there is no other architecture to run on. `@expo-pico/core` still emits a `WarningAggregator` notice when `newArchEnabled: true` is missing (see `withPicoNewArchCheck`), and its MainApplication flag guard extends `ReactNativeNewArchitectureFeatureFlagsDefaults`.

## 4. How is this different from [ReactVision/viro](https://github.com/ReactVision/viro) or other Quest / MR libraries?

Viro is a renderer. Its config plugin has an `xRMode` option (`AR`, `GVR`, `OVR_MOBILE`, `QUEST` in published 3.6.0) and no PICO mode: a `PICO` entry is filtered out. `@expo-pico/core` writes the PICO side of the Android project and renders nothing:

| Concern                     | Published `@reactvision/react-viro` 3.6.0, for PICO | `@expo-pico/core`                                                |
| --------------------------- | --------------------------------------------------- | ---------------------------------------------------------------- |
| Native package              | `ReactViroPackage(ViroPlatform.<mode>)` per mode    | one `PicoCorePackage`, `PicoXRPlatform.PICO_OS5` or `PICO_SWAN`  |
| Immersive launcher category | none for PICO                                       | `IMMERSIVE_HMD` + `com.pico.intent.category.VR` + legacy PICO VR |
| ABI filter                  | none for PICO                                       | `arm64-v8a` on pico flavor only                                  |
| Platform SDK identity       | none                                                | `pico_app_id` / `pico_app_key` / IAP + foreign-region siblings   |
| Runtime SDK detection       | none                                                | `PicoDevice.classPresent()` reflection probes                    |
| Prebuild diagnostics        | none for PICO                                       | `withPicoDiagnostics` checks + standalone `expo-pico-doctor`     |
| Renderer                    | its own native scene graph                          | none; bring a renderer                                           |

For the steps, see [Migrating from Viro](./MIGRATING-FROM-VIRO.md).

## 5. Which renderer should I use?

The starter is a native React Native panel and does not need a 3D renderer. For an immersive scene, the example integrates `@reactvision/react-viro`; install a release containing its matching native renderer and bridge artifacts. Follow [Installing from GitHub](./INSTALL-FROM-GITHUB.md) and the [template's renderer setup](../packages/expo-pico-template/README.md#adding-a-3d-renderer).

The `@expo-pico/core` config plugin configures the Android project. It does not turn React Native views into a 3D scene or implement tracking APIs. A different renderer must provide its own PICO-compatible OpenXR integration.

## 6. Which version am I installing?

Every library package reads `2.0.0` in its `package.json`. The 12 library packages are in one Changesets `linked` group (`.changeset/config.json`), so they move to the same version together. The pending changesets in `.changeset/` include major bumps for the removed APIs, which makes the next version 3.0.0.

That version bump has not happened. The `Version Packages` workflow (`.github/workflows/version-pr.yml`) fails on every merge to `main` with `GitHub Actions is not permitted to create or approve pull requests`, because that repository setting is off. The `Release branches` workflow is separate and does run: it publishes each merge to the `release/<name>` branches. So the release branches already carry the 3.0 removals while their manifests still say `2.0.0`.

Until the version bump lands, identify a release by its source commit, not its version number. Pin a release commit or a `<name>@<version>+<source-short-sha>` tag as described in [Pinning a commit](./INSTALL-FROM-GITHUB.md#pinning-a-commit), and read [Migrating to 3.0](./MIGRATING-TO-3.0.md) before moving a pin.

## 7. Do I need to download or rebuild an AAR for every app build?

No. Install the [GitHub release packages](./INSTALL-FROM-GITHUB.md), configure the plugin, and run the normal Expo Android build. The core release includes its generated Nitro bindings and compiled Eskiu runtime. Reinstalling dependencies or running `expo prebuild --clean` should not require a separate compiler or manual AAR staging.

PICO Platform Services (PPS) are selected by the config plugin for the sibling packages you install and resolved automatically from [PICO's public Maven repository](https://artifact.bytedance.com/repository/Volcengine/) during the Gradle build. Prebuild writes the dependency configuration; it does not download the Maven libraries. Keep the lockfile and normal Gradle cache for repeatable builds. Runtime credentials and device support are separate from installing those dependencies.

For PICO OS 6 WindowContainer support, install `@expo-pico/spatial` and set its plugin option `enableSpatialSdk: true`. The plugin adds the public Spatial SDK 6 Maven dependencies automatically. `getLayoutBridgeStatus()` distinguishes SDK presence from a device that can run the bridge.

An AAR does not complete an unfinished native method. `@expo-pico/core` no longer exports the eye, face, body, boundary, scene, motion tracker, spatial audio and refresh-rate calls that had no native code; [Migrating to 3.0](./MIGRATING-TO-3.0.md) lists what to use instead. Their capability flags still write manifest entries and report unavailable at runtime. Downloading legacy PVR archives or turning on capability flags cannot add those calls. `@expo-pico/spatial` is separate: its WindowContainer, Full Space, window size and eye and body tracking calls go to PICO Spatial SDK 6, and it has no anchor, scene mesh or face tracking API because that SDK has none.

Core passthrough, hand tracking, foveation and controller haptics need no AAR. They call the Viro renderer's OpenXR view, so they are available inside the immersive scene only. Published `@reactvision/react-viro` 3.6.0 has the passthrough and hand tracking methods and has no haptics or foveation method; those two need the `mikevocalz/virocore` fork. Outside the immersive scene the calls reject with `SERVICE_UNAVAILABLE`; on a renderer build without the method they reject with `NOT_SUPPORTED`. CI builds this code and JVM tests cover it against fake view classes. It has not been run on a headset or the PICO emulator.

An immersive renderer such as Viro also needs its own matching native libraries. Those belong in the renderer's release package; see [native package requirements](./INSTALL-FROM-GITHUB.md#native-code). They are not the PPS libraries and do not need rebuilding for ordinary app changes.

## 8. How do I check that my app is configured correctly before building?

Run the doctor:

```bash
npx expo-pico-doctor
```

It runs the prebuild checks against your app config without touching the Android toolchain. It exits 1 on an error finding. With `--fail-on-warning` it also exits 1 on a warning, which suits CI.

## 9. How do I inspect SDK presence and runtime support?

```ts
import { getPlatformSdkProbe, isPlatformSdkPresent } from '@expo-pico/core';

const probe = await getPlatformSdkProbe();
// { account: true, iap: false, notifications: true, ... }
```

The probe reports whether expected SDK classes are present. It does not prove that every method is implemented, the device supports it, or the service is initialized. Check the package support matrix and capability getters as well. For Spatial SDK 6 windows, use `getLayoutBridgeStatus()` to check both the SDK and the device.

## 10. My `app.config.ts` isn't being picked up by `expo-pico-doctor`.

Check that `expo` is installed in the project the doctor runs in. The doctor resolves `expo/config` from that project and loads the config with `getConfig()`, which evaluates `app.config.ts` and keeps the `plugins` array. When `expo` cannot be resolved, the doctor reads only `app.config.json` or `app.json`, so a `.ts` config is skipped.

Run it from the project root, or pass the directory:

```bash
npx expo-pico-doctor --project path/to/app
```

## 11. What happens if I run the mobile flavor on a PICO headset, or the pico flavor on a phone?

This is what the manifests and module code are written to do. No dated headset run in this repo covers either combination.

- Mobile flavor on a PICO headset. The manifest has no immersive launcher categories, so the launcher lists the app as a 2D app. No Platform SDK calls are available. Diagnostics reports a `mobile-on-pico-device` warning. Use it to work on UI that needs no XR.
- Pico flavor on a phone or emulator. Every `uses-feature` entry has `android:required="false"`, so the app installs and renders 2D content. PPS classes are on the classpath because Gradle resolved them from public Maven at build time, but the PPS runtime services are not installed on the host, so the PPS-backed packages return `SERVICE_UNAVAILABLE`. Diagnostics reports `build-device-mismatch`.

## 12. Can I ship just a few of the sibling packages without installing all of them?

Yes. `@expo-pico/core` is the only required package. Add siblings à la carte, with the peers listed in [Installing from GitHub](./INSTALL-FROM-GITHUB.md), including `@expo-pico/platform-service-common` for service packages. Native dependencies and APK size depend on the selected features; installing `@expo-pico/iap` does not require installing `@expo-pico/account`.

The probe checks SDK classes, which may be shared across packages. Treat it as classpath diagnostics rather than a list of installed JavaScript packages.

## 13. How do I pin `@expo-pico/core` in my app?

Declare the release branch in your app's `package.json`:

```json
{
  "dependencies": {
    "@expo-pico/core": "github:mikevocalz/expo-pico#release/core"
  }
}
```

The packages are distributed through GitHub release branches, not npm. Keep your package-manager lockfile. For an immutable pin, replace `release/core` with a commit SHA from that release branch; see [Pinning a commit](./INSTALL-FROM-GITHUB.md#pinning-a-commit).

A branch spec follows every merge to `main`, including breaking ones (see [question 6](#6-which-version-am-i-installing)). Breaking changes are written up as changesets in `.changeset/` and in [Migrating to 3.0](./MIGRATING-TO-3.0.md).

## 14. My app opens straight into XR, and I want it to start as a 2D panel.

Set `appType: '2d'` and put the immersive categories on your VR activity instead
of the launcher.

`appType` drives two separate things:

- the `pvr.app.type` meta-data, which PICO's runtime reads inside
  `xrCreateInstance`. It is a runtime check and has nothing to do with launching.
- the immersive launcher categories (`com.pico.intent.category.VR`,
  `com.picovr.intent.category.VR`, `org.khronos.openxr.intent.category.IMMERSIVE_HMD`),
  which make PICO OS list the APK as an immersive app and start it in XR.

An app that is 2D first and immersive on demand (a tutoring app, a store, a
media browser where XR is one screen) needs the meta-data without the launcher
categories. Use `appType: '2d'`, then add the categories to the activity that
hosts the immersive session (Viro's generated `VRActivity`, or your own) in your
own config plugin. Keep `pvr.app.type` reading `vr`, or the session will not
open when the user enters XR.

If you write both, mind the order. Config plugin mods compose as a stack, so the
plugin that writes `pvr.app.type=vr` must be listed before `@expo-pico/core` to
run after it.

## 15. I paired this with `@reactvision/react-viro` and the OpenXR broker `<queries>` entry vanished from my manifest.

Check your react-viro version first. The `withViroAndroid` in published 3.6.0
adds its ARCore package to an existing `<queries>` block and keeps what is
there. Older releases assigned the block (`contents.manifest.queries = [...]`),
which discarded whatever wrote a `<queries>` child earlier.

On one of those older releases, list `withPicoOpenXrLoader` (and any plugin of
your own that writes `<queries>`) before `@reactvision/react-viro` in the
`plugins` array. Expo composes mods as a stack: each runs its action, then calls
the previously registered mod. The last plugin listed edits the file first and
the first plugin listed edits it last. Listed after Viro, your entry is written
and then thrown away.

The sign is a manifest that has `pvr.app.type`, both
`org.khronos.openxr.permission.*` lines and the `uses-native-library` line
(Viro touches none of them) while `<queries>` holds only ARCore.

## 16. Nothing renders in the headset, but the session looks fine.

Work down this list before suspecting your scene. Each of these fails silently
with the same symptom, a black or near-black eye buffer.

1. **`pvr.app.type` is missing.** `xrCreateInstance` returns
   `XR_ERROR_VALIDATION_FAILURE` with nothing in logcat. With no instance, a
   Viro `VRActivity` falls back to drawing its React root as a flat 2D window.
   A 2D app floating in the XR scene points to this cause, so check the
   meta-data before the layout.
2. **`libopenxr_loader.so` is 4KB-aligned.** It fails to load on a device with
   16KB memory pages. The PICO 4 Ultra tested on 2026-09-18 reported
   `PAGE_SIZE 4096`, so this did not apply to that unit. `@expo-pico/core`
   ships a 16KB-aligned overlay; confirm one is in `jniLibs` and check with
   `scripts/verify-16kb-alignment.py <apk>`.
3. **The scene root is wrong.** A fully virtual scene uses `ViroScene`.
   `ViroARScene` is the mixed-reality root and its plane/anchor path is Meta's
   `XR_FB_scene`, which PICO does not have.
4. **The wrong activity is in front.** `am start -n <pkg>/.MainActivity`
   restores the 2D route and does not open your immersive screen. Deep-link the
   route, then confirm with
   `adb shell dumpsys activity activities | grep topResumedActivity`.

`topResumedActivity` names the activity in front. It says nothing about whether
a frame rendered, so look at the headset view or a screenshot as well.

## 17. Can I build without a PICO app ID?

Yes. The plugin still generates the PICO flavor and a native build without `platformService.picoAppId`. The starter uses `appType: '2d'` for its React Native panel.

An immersive PICO OS 5 launch has one more requirement on the headset. On a PICO 4 Ultra tested on 2026-09-18, the OS entitlement service terminated an immersive app that had no registered app ID. Supply the ID registered for your Android package through the plugin's `picoAppId` or `platformService.picoAppId` option (the template reads `PICO_APP_ID` into the first and `PICO_PLATFORM_APP_ID` into the second) before testing an immersive app. A successful build does not establish launch entitlement, and `entitlementCheck: false` does not disable the OS check. See the [hardware investigation](./PICO-ENTITLEMENT-BLOCKS-LAUNCH.md) for the observed limits and evidence.

Account, purchases and other Platform Services also require their service credentials.

## 18. How do I contribute?

See [Contributing](../CONTRIBUTING.md). In short:

- Add a changeset in `.changeset/` for any change to a published package.
- Run the local verification commands before opening a PR.
- Update the package README and the Quickstart when the public API changes.
- For a change to native behavior, put the device model, OS version, build variant and the kind of evidence (CI build, unit test, emulator or headset) in the PR description.
