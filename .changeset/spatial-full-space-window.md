---
'@expo-pico/spatial': major
'@expo-pico/app-kit': major
---

`@expo-pico/spatial` now calls PICO Spatial SDK 6.3.4 for Full Space and window properties, and drops every export that had no native code behind it. This compiles against the artifacts and is covered by tests with fakes. It has not been run on a headset or emulator.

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
