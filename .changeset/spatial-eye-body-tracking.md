---
'@expo-pico/spatial': major
'@expo-pico/app-kit': major
'@expo-pico/platform-service-common': minor
---

Eye gaze and body tracking in `@expo-pico/spatial` now call the PICO Spatial SDK tracking artifact (`com.pico.spatial.tracking:tracking:6.3.4`). `addGazeListener` and `addBodyListener` start `EyeTrackingProvider` and `BodyTrackingProvider` on the first listener, deliver their frames, and stop the provider when the last listener is removed. `getGazeSnapshot()` returns the provider's latest frame. This compiles against the artifact and is covered by tests with fakes. It has not been run on a headset or emulator.

Breaking changes:

- `GazePose` loses `valid`, which the SDK has no source for, and gains `rotation` and `timestamp`. `direction` is now computed from the SDK rotation.
- `BodyJoint.name` is the `BodyJointName` union of the SDK's 24 joint names instead of `string`. Body listeners receive the frame timestamp as a second argument.
- `getGazeSnapshot()` rejects with `TrackingUnavailableError` when the native module is present and eye tracking is not supported. It used to resolve `null`.
- The native `eyeGazeAvailable` and `bodyTrackingAvailable` properties are replaced by `getEyeGazeSupportState()` and `getBodyTrackingSupportState()`, which report `supported`, `device-not-supported`, `not-in-full-space`, `without-permission`, `sdk-not-linked`, `not-spatial-platform`, `native-module-unavailable` or `unknown`. `isEyeGazeAvailable()` and `isBodyTrackingAvailable()` keep working and read the new state.
- `@expo-pico/app-kit`: `getGazeSnapshot()` returns a Promise, `GazePose` matches the new shape, and `onGaze`/`onBody` no longer return a no-op subscription when the cached capability snapshot says unsupported.

The spatial plugin's `enableSpatialSdk` block now links the tracking artifact too, and upgrades a block written by an earlier release in place.

`@expo-pico/platform-service-common` maps the native tracking prefixes `NOT_IN_FULL_SPACE`, `DEVICE_NOT_SUPPORTED`, `NOT_SPATIAL_PLATFORM`, `WITHOUT_PERMISSION` and `SDK_NOT_LINKED` to error codes.
