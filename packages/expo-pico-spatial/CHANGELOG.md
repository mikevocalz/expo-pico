# @expo-pico/spatial

## 3.0.0

### Major Changes

- ee548bc: `getPicoCapabilities()` in `@expo-pico/app-kit` no longer reports capabilities nothing checked. Not run on a headset.

  **`@expo-pico/app-kit`**

  - `spatialAudio` and `controllers` are removed from `PicoCapabilities`. Both were the constant `true` on every build, a phone build included. Spatial audio has no probe in `@expo-pico/core` (its capability was removed in 3.0); for controllers read `haptics`, or `haptics.isAvailable()` inside the immersive scene.
  - `handTracking` and `passthrough` were the constant `true` too. They now hold `isCapabilityAvailable('handTracking')` and `isCapabilityAvailable('passthrough')` from `@expo-pico/core`: the app declared the capability, the headset reports its system feature, and the linked Viro renderer has the call. That check is asynchronous, so both are `false` until `bootPico()` resolves. An app that read them before boot, or on a build that does not declare the capability, now gets `false`.
  - Added `loadPicoCapabilities()`, which resolves with the snapshot once those two answers are in. `bootPico()` awaits it.
  - The dev capability log prints `yes` and `no` in place of emoji marks.

  **`@expo-pico/platform-service-common`**

  - `NOT_IMPLEMENTED` is removed from `PicoErrorCode`, and `notImplementedError()` is removed. No package throws the code any more: every method that used it was removed in 3.0, and `yarn audit:native-bridge:strict` fails on a new one. Code that matches on `'NOT_IMPLEMENTED'` can drop that branch. A native message that starts with `NOT_IMPLEMENTED:` now normalizes to `UNKNOWN`.
  - The `NOT_IN_PPS_1_0` and `UNSUPPORTED_FILTER` native prefixes no longer map to `NOT_SUPPORTED`. No Kotlin source rejects with either.

  **`@expo-pico/spatial`**

  - `PicoSpatialLayoutReadiness.legacySpatialRuntimePresent` and the `legacySpatialAnchors` key of `getSpatialSdkProbe()` are removed. They reported whether `com.picovr.spatial.SpatialAnchorManager` was on the classpath, a class from a pre-OS 6 SDK that no build of this package links, for the anchor API removed earlier in 3.0. Nothing read the flag.

  **`@expo-pico/core`**

  - `getPlatformSdkVersion()` and `getPicoRuntimeInfo().platformSdkVersion` returned the literal string `"present"` whenever any PICO SDK class was linked. They now return the `VERSION_NAME` of the first PICO SDK `BuildConfig` on the classpath (`"1.1.2"` with PICO Platform Service 1.1.2), or `null` when the linked SDK has no version constant. Use `isPlatformSdkPresent()` for presence.
  - The runtime diagnostics finding for `pico-os5` with an uninitialized runtime had the id `os6.uninitialized`. It is now `os5.uninitialized`.
  - The runtime `identity.missing` finding is `info`, as it already was in `expo-pico-doctor`. It was `error`, which set `report.summary.hasError` on an app that had launched and only lacked platform-service credentials.
  - An App Function call's 30 second answer timeout is cancelled once the call settles. It used to stay queued on the main looper, holding the call and its callback, until it fired.

- 6b51808: Eye gaze and body tracking in `@expo-pico/spatial` now call the PICO Spatial SDK tracking artifact (`com.pico.spatial.tracking:tracking:6.3.4`). `addGazeListener` and `addBodyListener` start `EyeTrackingProvider` and `BodyTrackingProvider` on the first listener, deliver their frames, and stop the provider when the last listener is removed. `getGazeSnapshot()` returns the provider's latest frame. This compiles against the artifact and is covered by tests with fakes. It has not been run on a headset or emulator.

  Breaking changes:

  - `GazePose` loses `valid`, which the SDK has no source for, and gains `rotation` and `timestamp`. `direction` is now computed from the SDK rotation.
  - `BodyJoint.name` is the `BodyJointName` union of the SDK's 24 joint names instead of `string`. Body listeners receive the frame timestamp as a second argument.
  - `getGazeSnapshot()` rejects with `TrackingUnavailableError` when the native module is present and eye tracking is not supported. It used to resolve `null`.
  - The native `eyeGazeAvailable` and `bodyTrackingAvailable` properties are replaced by `getEyeGazeSupportState()` and `getBodyTrackingSupportState()`, which report `supported`, `device-not-supported`, `not-in-full-space`, `without-permission`, `sdk-not-linked`, `not-spatial-platform`, `native-module-unavailable` or `unknown`. `isEyeGazeAvailable()` and `isBodyTrackingAvailable()` keep working and read the new state.
  - `@expo-pico/app-kit`: `getGazeSnapshot()` returns a Promise, `GazePose` matches the new shape, and `onGaze`/`onBody` no longer return a no-op subscription when the cached capability snapshot says unsupported.

  The spatial plugin's `enableSpatialSdk` block now links the tracking artifact too, and upgrades a block written by an earlier release in place.

  `@expo-pico/platform-service-common` maps the native tracking prefixes `NOT_IN_FULL_SPACE`, `DEVICE_NOT_SUPPORTED`, `NOT_SPATIAL_PLATFORM`, `WITHOUT_PERMISSION` and `SDK_NOT_LINKED` to error codes.

- 5bf61b2: `@expo-pico/spatial` now calls PICO Spatial SDK 6.3.4 for Full Space and window properties, and drops every export that had no native code behind it. This compiles against the artifacts and is covered by tests with fakes. It has not been run on a headset or emulator.

  New and now real:

  - `requestFullSpace()` registers a Stage hosting the current activity and opens it with `SpatialContainerManager.openStageForResult`. It resolves on `OpenResult.Allowed` and rejects with `PERMISSION_DENIED` (`NotAllowed`), `UNKNOWN` (`Failure`), `CANCELLED` (replaced by a newer request), `NOT_SUPPORTED`, `INITIALIZATION_FAILED` or `SERVICE_UNAVAILABLE`. `exitFullSpace()` closes that Stage.
  - `getSpaceState()` reads `ContextExt.getSelfSpaceState` on every call. It used to return the configured `spatialMode`; read `getSpatialMode()` from `@expo-pico/core` for that.
  - `addSpaceStateListener(cb)` reports space-state changes seen after `requestFullSpace`, `exitFullSpace` and the state events of the Stage this package opened. The SDK has no space-state callback, so other changes reach `getSpaceState()` only.
  - `setWindowContainerProperties({ widthDp, heightDp, minimized })` calls `resizeWindowContainer`, `minimizeWindowContainerById` and `restoreWindowContainerById` for the window hosting the app. Sizes are checked against the new `getWindowContainerConstraints()`.
  - `openWindowContainer` registers the container name with the SDK before opening it. Without that the SDK threw `WindowContainer(<id>) not registered` and the call returned `{ ok: false }`.
  - `getSpatialSdkVersion()` returns the linked SDK's version string (`6.3.4`) instead of `"present"`.
  - `getSpatialCapabilities()` returns `spatialSdkAvailable` and `spaceStates`, both read at runtime.

  Removed, because PICO Spatial SDK 6.3.4 has no face tracking, scene mesh or anchor API:

  - `createSpatialAnchor`, `SpatialAnchorHandle`, `SpatialPose`.
  - `getSceneMesh`, `addSceneMeshUpdateListener`, `isSceneMeshAvailable`, `SceneMesh`, `SceneMeshRaw`.
  - `addFaceListener`, `isFaceTrackingAvailable`, `FaceBlendShapes`.
  - `SpatialCapabilities.spatialAnchors`, `sceneUnderstanding`, `passthrough` and `handTracking`, which were hard-coded `false`.
  - `WindowContainerProperties.width`, `height`, `depthOffset` and `resizable`. Use `widthDp` and `heightDp`; the SDK has no runtime setter for the other two.
  - `ExpoPicoSpatialModuleInterface`, `ExpoPicoSceneMeshModuleInterface` and `ExpoPicoFaceTrackingModuleInterface`.

  If PICO's OpenXR runtime offers these as extensions, the Viro/OpenXR immersive path is where an app would reach them. This repository does not bind them.

  `@expo-pico/app-kit`:

  - Removed `getSceneMesh`, `onSceneMeshUpdate`, `SceneMesh`, `onFace`, `FaceBlendShapes`, `createAnchor`, `AnchorPose`, `SpatialAnchor`, and the `sceneMesh` and `faceTracking` capability flags.
  - `WindowProperties`, and so `bootPico(options)`, is now `{ widthDp?, heightDp?, minimized? }`.
  - Added `exitFullSpace()`. A successful `requestFullSpace()` or `exitFullSpace()`, and any space-state change `@expo-pico/spatial` reports, rebuilds the capability cache, so `getPicoCapabilities().eyeGaze` and `.bodyTracking` are current after entering Full Space.

### Minor Changes

- 616b8e5: Build against `react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887`. The Nitro peer floor moves to that release, so apps on an older Nitro nightly must upgrade `react-native-nitro-modules` and `nitro-core` together. The generated bindings are unchanged from nightly.141.

### Patch Changes

- c302b8a: Move to the current Expo SDK 59 patch set: `expo` 59.0.7, `expo-modules-core` 59.0.6 and `@expo/config-plugins` 59.0.4. The config plugins now depend on `@expo/config-plugins@~59.0.4`. The template pins `expo@~59.0.7`.
- d955bea: The Gradle fallbacks in `android/build.gradle` now match React Native 0.89.1's version catalog: AGP 9.2.1, Kotlin 2.3.21, compileSdk 37 and NDK 28.2.13676358 (were 8.9.1, 2.1.20, 36 and 27.1.12297006). An Expo 59 app already overrides all four through `rootProject.ext`, so its build does not change. The fallbacks only apply to a project that sets none of them.
- Updated dependencies [627ce68]
- Updated dependencies [9127dce]
- Updated dependencies [f87a072]
- Updated dependencies [c302b8a]
- Updated dependencies [d955bea]
- Updated dependencies [a9efd0e]
- Updated dependencies [616b8e5]
- Updated dependencies [4ad12b3]
- Updated dependencies [171ddfb]
- Updated dependencies [ee548bc]
- Updated dependencies [3e3fc5c]
- Updated dependencies [6b51808]
  - @expo-pico/core@3.0.0
  - @expo-pico/platform-service-common@3.0.0

## 2.0.0

### Minor Changes

- b30f82c: Update the PICO packages and template for Expo SDK 59, React Native 0.89.1 and Nitro v1. Use PICO Spatial SDK 6.3.4 and Eskiu 0.17.0. Disable the legacy renderer overlay before upgrading from Viro 3.0.2 on PICO or Quest.
- 53cc87a: Add `createSpatialShell`, the rail, main panel and detail panel layout contract (docs/adr/0001). It turns design tokens into the rail's Meta Layout SDK window spec (flush outside the main panel's left edge), the strip a PICO main window reserves for the rail, and the detail panel's launch size. `attachedWindowFrame`, `detailPanelCommand` and `detailPanelStatusAfter` are the pure placement and detail-panel rules.
- 9dd63e9: Add `openWindowContainer` / `closeWindowContainer` and `getLayoutBridgeStatus` on PICO Spatial SDK 6. The new `enableSpatialSdk` plugin option links `com.pico.spatial.core:core:6.1.9` into the pico/dual flavors. `getSpatialLayoutReadiness()` now reports a WindowContainer bridge as bound only when `SpatialBuild.isSpatialPlatform()` is true, so PICO OS 5 builds with the SDK linked no longer read as OS 6.

### Patch Changes

- Use `react-native-nitro-modules@1.0.0-nightly.141.gd8c0fd3b1c0d` with the matching `nitro-core` and generated bindings. Regenerate custom bindings with `nitrogen@1.0.0-nightly.141.gd8c0fd3b1c0d`. Earlier nightly builds used different callback signatures.
- e962042: PICO-only permissions and features no longer reach the Quest and mobile APKs. `com.picovr.payment.BILLING` (iap, subscription), `com.picovr.platform.permission.SOCIAL` (rooms, social) and the spatial `pico.software.*` features used to be written to the main AndroidManifest, which every flavor merges. They now go to the pico (and dual) flavor manifest through core's new `withPicoFlavorPermission` / `withPicoFlavorFeature` helpers, and a re-run of prebuild removes copies an older prebuild left in main. Apps with `buildVariant: 'mobile'` have no pico flavor and keep the entries in main. These packages now need `@expo-pico/core` 1.1.0 or newer.
- dd6adb8: `SpatialWindowSpec` takes an optional `windowBackgroundColor`, passed through to Meta's `<SpatialWindow>`. Without it, a Layout SDK window paints the app theme's `android:windowBackground` behind its content. In an Expo app that is the white splash background, and on a Quest 3S it showed as a thin light arc at each rounded corner of the rail. Set it to the content's own background color.
- eae9f76: Make installed PICO packages self-contained for normal Android builds: release
  the compiled Eskiu runtime, declare config-plugin runtime dependencies, align
  sibling Core peer ranges with the shipped version, and resolve the doctor's
  Expo configuration loader through the consuming app.

  Preserve starter app commands and development dependencies in release branches.
  Start the renderer-free template as a native panel, with an explicit immersive
  configuration recipe and registered PICO app identity. Verify packed packages
  in fresh npm and isolated pnpm projects, including repeated clean prebuilds and
  a native PICO APK build without a custom compiler or local AAR provisioning.

  Check installed Viro native archives before Gradle starts, including hash
  verification when the renderer release supplies a paired-artifact manifest.
  Report unimplemented XR methods accurately instead of asking for SDK archives
  that cannot enable them.

- 5965882: `enableSpatialSdk` links PICO Spatial SDK 6.2.8 (`com.pico.spatial.core:core:6.2.8`, released 2026-11-11 on the Volcengine Maven) instead of 6.1.9, and the module compiles against 6.2.8. `SpatialContainerManager.openWindowContainer`/`closeWindowContainer`, `SpatialBuild` and `AttachmentPanelComponent`, which the WindowContainer bridge calls, are unchanged in 6.2.8. An `android/app/build.gradle` that an earlier release prebuilt keeps its runtime block, and the plugin now rewrites that block's SDK version instead of leaving it on 6.1.9 until `expo prebuild --clean`.
- Updated dependencies [5965882]
- Updated dependencies [53f12cb]
- Updated dependencies [5cda191]
- Updated dependencies [dbbc8a7]
- Updated dependencies [f3a9511]
- Updated dependencies [53cc87a]
- Updated dependencies [d44e9fb]
- Updated dependencies [f63977a]
- Updated dependencies [c32621e]
- Updated dependencies [5965882]
- Updated dependencies [b1dcf09]
- Updated dependencies [5965882]
- Updated dependencies [9787b69]
- Updated dependencies [e962042]
- Updated dependencies [905365c]
- Updated dependencies [f304f15]
- Updated dependencies [110feca]
- Updated dependencies [38f5356]
- Updated dependencies [16f6c92]
- Updated dependencies [32ed3d5]
- Updated dependencies [0cea78f]
- Updated dependencies [29c4a8a]
- Updated dependencies [6a079be]
- Updated dependencies [a6423a2]
- Updated dependencies [0fad7d5]
- Updated dependencies [eae9f76]
- Updated dependencies [b30f82c]
- Updated dependencies [a12c25c]
  - @expo-pico/core@2.0.0
  - @expo-pico/platform-service-common@2.0.0

## 1.0.0

### Patch Changes

- Updated dependencies [f410e49]
  - @expo-pico/core@1.0.0
  - @expo-pico/platform-service-common@1.0.0
