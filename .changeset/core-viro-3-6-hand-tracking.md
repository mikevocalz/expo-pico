---
'@expo-pico/core': major
---

`@expo-pico/core` now targets `@reactvision/react-viro` 3.6.0, wires hand tracking and foveation to the Viro renderer, and drops every XR export that had no native call behind it.

Now real, inside the immersive scene:

- `capabilities.hand.enable()` and `disable()` call `ViroViewOpenXR.setHandTrackingEnabled(boolean)`. The 3.6.0 renderer and the `mikevocalz/virocore` fork both have it.
- `capabilities.display.setFoveationLevel()` calls `ViroViewOpenXR.setFoveationLevel(int, boolean)`. Only the fork has it; on 3.6.0 the call rejects with `NOT_SUPPORTED:`. `'dynamic'` maps to the highest level with the runtime allowed to scale it.
- `capabilities.isAvailable('handTracking')` and `capabilities.isAvailable('foveatedRendering')` can now be `true`. Their `sdkAvailable` reports whether the linked renderer build has the method.
- Controller haptics are unchanged: published react-viro 3.6.0 has no haptics method, so `pulseHaptic()` and `capabilities.controllers.triggerHaptic()` still need the fork.

None of this has been run on a headset or an emulator. The method lists come from `javap` on the 3.6.0 renderer AAR and from the fork's `ViroViewOpenXR.java`.

Removed, with what to use instead:

- `capabilities.hand.getPose()`, `PicoHandPose`, `PicoHandPoseSide`: use `onHandUpdate` on react-viro's `ViroXRSceneNavigator`. The renderer keeps one hand listener in a private field and react-viro owns it, so a second listener from this package would cut react-viro's off.
- `capabilities.display.getCurrentRefreshRate()` and `setRefreshRate()`: declare rates with the `refreshRates` plugin option. `getSupportedRefreshRates()` still reads them back.
- `capabilities.display.getFoveationLevel()`: keep the level you passed to `setFoveationLevel()`. No renderer build has a getter.
- `capabilities.eye`, `capabilities.face`, `capabilities.body`, `capabilities.motionTracker`, `PicoEyePose`, `PicoBodyJoint`, `PicoMotionTracker`: no replacement in this package. `ensureEyeTrackingPermission()` still asks for the eye permission.
- `capabilities.boundary`: no replacement in this package. react-viro exports `requestSpaceSetup` for the room setup flow.
- `capabilities.scene`, `PicoDetectedPlane`: use react-viro's plane and anchor components. `ensureSpatialDataPermission()` still asks for the permission, and the immersive root still asks on mount.
- `capabilities.controllers.list()`, `PicoController`: use react-viro's controller events.
- `capabilities.spatialAudio`: use react-viro's `ViroSpatialSound`.
- `addPassthroughDialListener()`, `PassthroughLevelEvent`, `Subscription`: no replacement. No renderer build reports the passthrough dial, so the listener never fired.
- `PicoRuntime` members for all of the above, `PicoRuntime.removeListener()`, and the spec types `PicoVec3`, `PicoQuat`, `PicoExtent`, `PicoJoint`, `PicoControllerHand`, `PicoTrackerAttachment`.
- The `storage` and `rtc` keys of `getPlatformSdkProbe()`: `@expo-pico/storage` and `@expo-pico/rtc` no longer exist.

Plugin options keep their names and still write the manifest entries. For capabilities with no runtime call here (eye, face and body tracking, boundary, scene understanding, scene mesh, PICO Sense controller, motion tracker, spatial audio), `capabilities.isAvailable()` resolves `false`.

react-viro 3.6.0 declares `expo >=58.0.0 <59.0.0` and `react-native >=0.88.0 <0.89.0` as peers. This repository builds it on Expo 59 and React Native 0.89.1; `docs/VIRO-PICO-INTEGRATION.md` records what that relies on.
