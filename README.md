# expo-pico-app-kit

[![n/a](https://img.shields.io/badge/PPS_1.x-n%2Fa-0B0B0C?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

App-side orchestration layer for the `expo-pico-*` family. One import,
typed wrappers, capability cache, no-op-safe everywhere.

```ts
import { bootPico, getPicoCapabilities, haptics, onGaze, account } from '@expo-pico/app-kit';
```

## What it does

- `bootPico(options)`. Call once at app start. Probes every
  `expo-pico-*` native module via reflection, caches the result,
  applies the requested 2D panel dimensions via
  `setWindowContainerProperties` when the Spatial SDK is present.
- `getPicoCapabilities()`. Synchronous snapshot of every
  capability. Renders dimmed UI for absent SDKs without an async hop.
- `haptics.{tap,confirm,warn,grab,drop}(hand)`. Semantic haptic
  helpers that map to amplitude and duration internally. They call
  `@expo-pico/core`, which pulses through the Viro renderer's OpenXR view.
  Safe no-op outside the immersive scene and on a renderer build without
  `ViroViewOpenXR.triggerHaptic` (the `@reactvision/react-viro` 3.5.0
  renderer has none). `haptics.isAvailable()` reads the current answer.
- `onGaze / onSceneMeshUpdate / onFace / onBody`. Event listeners
  that return a `Subscription` (or a `NULL_SUB` no-op when
  `@expo-pico/spatial` is absent). `onGaze` and `onBody` deliver once
  the PICO Spatial SDK reports the stream as supported; the other two
  have no native delivery yet. `getGazeSnapshot()` returns a Promise.
- `createAnchor / requestFullSpace / setWindowContainerProperties`.
  Async Spatial SDK calls. Return `null` or `false` instead of
  throwing when the SDK isn't on the classpath.
- `account / iap / achievement / leaderboard / friend / push / social`.
  Lazy Proxy wrappers over each PPS module. Calling a method when
  the bridge is absent returns a rejected Promise so app code's
  `.catch()` paths get hit deterministically.
- `picoRtc` / `useRtcChannel`. Voice channels on
  [Fishjam](https://fishjam.io). See [Voice](#voice).
- `picoStorage` / `useStorageEntry`. Device-local key/value storage on
  `react-native-mmkv`. See [Storage](#storage).

## What it doesn't do

- Doesn't ship the auth-gated Pico Native SDK or Spatial SDK AARs.
  Those have to be downloaded from
  [developer.picoxr.com](https://developer.picoxr.com) and dropped
  into your app's `android/app/libs/`.
- Doesn't change capability detection logic. That lives in
  `expo-pico-core`'s `PicoDevice.classPresent()`, which each package's
  HybridObject calls. This package just composes their JS surfaces.
- Doesn't render any UI. The example app's `DiagnosticsPanel` shows the
  in-XR diagnostic HUD pattern.

## Voice

PICO publishes no RTC service for Android apps: there is no
`com.pico.pps` RTC artifact and no Kotlin client. Voice here runs on Fishjam.

Install the optional peers `@fishjam-cloud/react-native-client`,
`@fishjam-cloud/react-native-webrtc` and `@fishjam-cloud/ts-client`, all at
`0.32.0`, and declare `android.permission.RECORD_AUDIO` in your app config.
Your backend holds the Fishjam API key and mints a short-lived peer token per
room and player. The app only ever sees the peer token.

```ts
import { rtcJoin, rtcLeave, rtcSetMuted, useRtcChannel } from '@expo-pico/app-kit';

const joined = await rtcJoin({ url, peerToken });
await rtcSetMuted(true);
await rtcLeave();
```

`getPicoCapabilities().rtc` is `true` when the Fishjam client loads.
`rtcJoin` resolves `false` when it does not.

## Storage

PICO publishes no player cloud-storage service either. `picoStorage` is an
MMKV store on the device and nothing in it syncs. It needs the optional peer
`react-native-mmkv` 4.x.

```ts
import { setString, getString, useStorageEntry } from '@expo-pico/app-kit';

setString('lastLevel', 'canyon');
const [volume, setVolume] = useStorageEntry('volume', 0.8);
```

For state that must follow a player across headsets, write it to your own
backend keyed by `getUserProfile().userId` from `@expo-pico/account`, and
keep this store as the local cache.

## Boot wiring

```tsx
// app/_layout.tsx
import { useEffect } from 'react';
import { bootPico } from '@expo-pico/app-kit';

export default function RootLayout() {
  useEffect(() => {
    bootPico({
      width: 1280,
      height: 800,
      minWidth: 800,
      minHeight: 560,
    });
  }, []);
  // …
}
```

In dev (`__DEV__`) the boot logs the capability table:

```
[pico] runtime capabilities:
  yes account
  yes iap
  yes achievement
  yes leaderboard
  yes friend
  yes push
  yes social
  no  haptics
  no  windowContainer
  no  eyeGaze
  no  sceneMesh
  no  faceTracking
  no  bodyTracking
  yes spatialAudio
  yes handTracking
  yes passthrough
  yes controllers
```

## AAR drop-in

The seven `account / iap / achievement / leaderboard / friend / push /
social` rows need no drop-in. `expo-pico-core`'s Gradle plugin registers
the Bytedance Maven repo and declares the matching
`com.pico.pps:platform-service-*` dependencies for every installed
`@expo-pico/*` package, on the PICO flavors only. Don't add them to
`build.gradle` yourself.

The `haptics` row is read once at boot, on the 2D panel, where it is `no`.
Haptics need no AAR; use `haptics.isAvailable()` inside the immersive scene.

Five rows (`windowContainer`, `eyeGaze`, `sceneMesh`, `faceTracking`,
`bodyTracking`) go live once you:

1. Sign in to developer.picoxr.com
2. Download the PICO Spatial SDK AARs
3. Drop the .aar files into `android/app/libs/`
4. Rebuild

`expo-pico-core` already adds a `fileTree` over `android/app/libs/` on the
PICO flavors. It excludes the PPS artifacts it resolves from Maven, so a
stray copy of one of those cannot cause a duplicate-class failure. A
hand-written, unfiltered `fileTree` would remove that guard.

The wrappers detect the new classes on the classpath via reflection.
No JS-side change required.

## Peer deps

- `expo` >=58.0.0 <60.0.0
- `react-native` 0.88.x for SDK 58 or 0.89.x for SDK 59
- `expo-pico-core`, `expo-pico-spatial` are required peers
- Other PPS sibling packages are optional peers. Install only the
  surfaces you use; the wrappers Proxy-reject cleanly when a
  package isn't installed

## Native artifacts

This package declares no Maven coordinate of its own. It has no PICO
Platform Service artifact behind it — see
[docs/PPS-WIRING-GAPS.md](https://github.com/mikevocalz/expo-pico/blob/main/docs/PPS-WIRING-GAPS.md)
— and reaches whatever native code it needs through
`@expo-pico/core`. Installing it alongside other `@expo-pico/*`
packages adds nothing to the Android classpath that is not already
there.
