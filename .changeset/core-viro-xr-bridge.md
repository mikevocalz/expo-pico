---
'@expo-pico/core': minor
'@expo-pico/app-kit': patch
---

Passthrough and controller haptics in `@expo-pico/core` now call the Viro renderer's OpenXR view (`com.viro.core.ViroViewOpenXR`) in the immersive activity. They used to reject with `NOT_IMPLEMENTED`.

- `setPassthrough()`, `capabilities.display.setPassthroughEnabled()` and `PicoRuntime.setPassthroughLevel()` work with the `@reactvision/react-viro` 3.5.0 renderer and the `mikevocalz/virocore` fork.
- `pulseHaptic()` and `capabilities.controllers.triggerHaptic()` work with the `mikevocalz/virocore` fork. The 3.5.0 renderer has no `ViroViewOpenXR.triggerHaptic`, so they reject there.
- Not run on a headset yet. The reflection lookup and the haptic argument mapping are covered by JVM tests against fake view classes.

Behaviour changes to check in your app:

- These calls work inside the immersive scene only. Elsewhere the rejection message starts with `SERVICE_UNAVAILABLE:`. On a renderer build without the call it starts with `NOT_SUPPORTED:`.
- `isHapticsAvailable()` and `isPassthroughAvailable()` (and `PicoRuntime.hapticsAvailable` / `passthroughAvailable`) were always `false`. They are now `true` while the immersive activity is alive and the renderer build has the call, so the value changes as the app enters and leaves the immersive scene. Read it when needed instead of caching it.
- `pulseHaptic()` and `setPassthrough()` no longer throw `surface not available` before reaching native code. They call native and pass its coded rejection through.
- Haptic `durationMs` must be a finite number above 0. Other values reject with `INVALID_ARGUMENT:`.
- `capabilities.display.isPassthroughActive()` resolves the value this package last requested for the live immersive view, or `null` when it has requested none. The renderer has no getter for the composited state.

- `capabilities.isAvailable('passthrough')` and `capabilities.isAvailable('controllerHaptics')` can now be `true`. In the snapshot their `sdkAvailable` reports whether the linked Viro renderer build has the call, and `sdkClassFound` is `com.viro.core.ViroViewOpenXR` where it was the legacy `PXR_Plugin` class. They do not say whether the app is in the immersive scene; `isPassthroughAvailable()` and `isHapticsAvailable()` do.

`@expo-pico/app-kit`: `haptics.*` and `haptics.isAvailable()` ask `@expo-pico/core` on every call. They read a boot-time snapshot before, which would stay `false` once availability depends on being in the immersive scene.
