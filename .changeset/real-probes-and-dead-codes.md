---
'@expo-pico/app-kit': major
'@expo-pico/core': major
'@expo-pico/platform-service-common': major
'@expo-pico/spatial': major
---

`getPicoCapabilities()` in `@expo-pico/app-kit` no longer reports capabilities nothing checked. Not run on a headset.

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
