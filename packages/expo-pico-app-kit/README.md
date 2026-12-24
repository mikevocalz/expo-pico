# expo-pico-app-kit

[![n/a](https://img.shields.io/badge/PPS_1.x-n%2Fa-0B0B0C?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

One import for the `@expo-pico/*` packages an app uses: a boot call, a cached
capability table, and wrappers that resolve `false`, return a no-op
subscription or reject when a package or its SDK is absent.

```ts
import { bootPico, getPicoCapabilities, haptics, onGaze, account } from '@expo-pico/app-kit';
```

## Install

The packages are not on npm. Install from the GitHub release branches, with
`@expo-pico/core` and each sibling package you use:

```bash
yarn add "github:mikevocalz/expo-pico#release/core" "github:mikevocalz/expo-pico#release/app-kit" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

See [Installing from GitHub](../../docs/INSTALL-FROM-GITHUB.md) for the branch
of each package and the peers it needs.

## What it does

- `bootPico(options)`. Call once at app start. Probes each installed
  `expo-pico-*` package, caches the result, and applies the requested
  window size or minimized state through `setWindowContainerProperties`
  when the Spatial SDK is linked.
- `getPicoCapabilities()`. Synchronous snapshot of every
  capability, for dimming UI for an absent SDK without an async call.
  `refreshPicoCapabilities()` rebuilds it and `logPicoCapabilities()`
  prints it. `handTracking` and `passthrough` hold
  `isCapabilityAvailable()` from `@expo-pico/core`, which is asynchronous:
  both are `false` until `bootPico()` resolves. `loadPicoCapabilities()`
  resolves with the snapshot once those two answers are in.
- `haptics.{tap,confirm,warn,grab,drop}(hand)`. Named haptic pulses, each
  with a fixed amplitude and duration.
  `haptics.pulse(hand, amplitude, durationMs)` takes its own. They call
  `@expo-pico/core`, which pulses through the Viro renderer's OpenXR view.
  Safe no-op outside the immersive scene and on a renderer build without
  `ViroViewOpenXR.triggerHaptic` (the `@reactvision/react-viro` 3.6.0
  renderer has none). `haptics.isAvailable()` reads the current answer.
- `onGaze / onBody`. Event listeners that return a `Subscription` (or a
  `NULL_SUB` no-op when `@expo-pico/spatial` is absent). They deliver once
  the PICO Spatial SDK reports the stream as supported, which needs Full
  Space. `getGazeSnapshot()` returns a Promise.
- `requestFullSpace / exitFullSpace / setWindowContainerProperties`.
  Async Spatial SDK calls. Resolve `false` instead of throwing when the
  SDK isn't linked or the call is refused. A successful space change
  rebuilds the capability cache, so `eyeGaze` and `bodyTracking` are
  current afterwards.
- `account / iap / achievement / leaderboard / friend / push / social /
subscription`. Lazy Proxy wrappers over each PPS module (`friend` wraps
  `@expo-pico/rooms`, `push` wraps `@expo-pico/notifications`). Calling a
  method when the capability is absent returns a rejected Promise, so the
  app's `.catch()` path runs.
- `picoNotifications`, with `getNotificationPermissionStatus`,
  `requestNotificationPermissions`, `registerForPush`,
  `onNotificationReceived`, `onNotificationOpened` and the hooks
  `useNotificationPermission`, `usePushToken` and
  `useIncomingNotification`. Wrappers over `@expo-pico/notifications`.
- `picoRtc` / `useRtcChannel`. Voice channels on
  [Fishjam](https://fishjam.io). See [Voice](#voice).
- `picoStorage` / `useStorageEntry`. Device-local key/value storage on
  `react-native-mmkv`. See [Storage](#storage).

## What it doesn't do

- Doesn't ship any SDK archive. The PICO Spatial SDK comes from Maven
  through the `@expo-pico/spatial` plugin's `enableSpatialSdk` option.
- Doesn't detect SDKs itself. Each package answers for its own SDK
  (`isAccountAvailable()`, `isIapAvailable()` and so on) and this package
  reads those answers.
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
`rtcJoin` resolves `false` when it does not. `rtcSetVolume`,
`rtcOnUserJoined` and `rtcOnUserLeft` are exported too, and `picoRtc`
groups the same calls. Types: `RtcJoinOptions`, `RtcChannelState`,
`RtcUserSnapshot`.

## Storage

PICO publishes no player cloud-storage service either. `picoStorage` is an
MMKV store on the device and nothing in it syncs. It needs the optional peer
`react-native-mmkv` `>=4.0.0`.

```ts
import { setString, getString, useStorageEntry } from '@expo-pico/app-kit';

setString('lastLevel', 'canyon');
const [volume, setVolume] = useStorageEntry('volume', 0.8);
```

The other helpers are `getNumber` / `setNumber`, `getBoolean` /
`setBoolean`, `getJSON` / `setJSON` and `removeStorageEntry`.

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
    bootPico({ widthDp: 1280, heightDp: 800 });
  }, []);
  // …
}
```

In dev (`__DEV__`) the boot logs the capability table, one `yes` or `no`
per row. This example is illustrative. The package has not been run on a
headset.

```
[pico] runtime capabilities:
  yes account
  yes iap
  yes achievement
  yes leaderboard
  yes friend
  yes push
  yes social
  no  rtc
  yes subscription
  no  haptics
  no  windowContainer
  no  eyeGaze
  no  bodyTracking
  yes handTracking
  yes passthrough
```

## No AAR needed

The `account / iap / achievement / leaderboard / friend / push /
social / subscription` rows need no drop-in. The `@expo-pico/core` config plugin registers
PICO's public Maven repository and declares the matching
`com.pico.pps:platform-service-*` dependencies for every installed
`@expo-pico/*` package, on the PICO flavors only. Don't add them to
`build.gradle` yourself.

The `haptics` row is read once at boot, on the 2D panel, where it is `no`.
Haptics need no AAR; use `haptics.isAvailable()` inside the immersive scene.

`handTracking` and `passthrough` need no AAR either. Each is `yes` when
the app declares the capability in the `@expo-pico/core` plugin options,
the headset reports the system feature, and the linked Viro renderer has
the call.

`windowContainer`, `eyeGaze` and `bodyTracking` need no drop-in either:
set `enableSpatialSdk: true` on the `@expo-pico/spatial` plugin and it
links the public PICO Spatial SDK 6.3.4 artifacts. `eyeGaze` and
`bodyTracking` turn true once the app is in Full Space and the SDK reports
the stream as supported.

`expo-pico-core` already adds a `fileTree` over `android/app/libs/` on the
PICO flavors. It excludes the PPS artifacts it resolves from Maven, so a
stray copy of one of those cannot cause a duplicate-class failure. A
hand-written, unfiltered `fileTree` would remove that guard.

The capability table picks up a linked SDK through each package's own
availability check. No JS change is needed.

## Peer dependencies

- `expo` >=58.0.0 <60.0.0
- `react-native` 0.88.x for SDK 58 or 0.89.x for SDK 59
- `@expo-pico/core` is the one required `@expo-pico` peer
- `@expo-pico/spatial` and the PPS sibling packages are optional peers.
  Install only the packages you use; the wrappers reject when a package
  isn't installed
- `@fishjam-cloud/react-native-client`, `@fishjam-cloud/react-native-webrtc`
  and `@fishjam-cloud/ts-client` 0.32.0 (voice) are optional peers, and so is
  `react-native-mmkv` `>=4.0.0` (storage)

## Removed in 3.0

3.0 is the pending major version; see
[Migrating to 3.0](../../docs/MIGRATING-TO-3.0.md).

| Removed API                                                                                            | Why                                                                                                             | Use instead                                                                                                                       |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `rtc` and `storage` service wrappers                                                                   | `@expo-pico/rtc` and `@expo-pico/storage` were deleted. PICO publishes no RTC or player cloud-storage artifact. | `picoRtc` (Fishjam) and `picoStorage` (MMKV).                                                                                     |
| `getStringFresh()`, `syncToCloud()`, `hydrateFromCloud()`, the `hydrateStorage` option of `bootPico()` | They sat behind a capability that was never true.                                                               | `getString()` is the read. There is nothing to sync.                                                                              |
| `PicoCapabilities.storage`                                                                             | Removed with the storage package.                                                                               | `PicoCapabilities.rtc` stays and reports whether the Fishjam client loads.                                                        |
| `PicoCapabilities.spatialAudio`, `PicoCapabilities.controllers`                                        | Both were the constant `true` on every build. `@expo-pico/core` has no probe for either.                        | `haptics`, or `haptics.isAvailable()` in the immersive scene. react-viro's `ViroSpatialSound` and controller events need no flag. |
| `getSceneMesh`, `onSceneMeshUpdate`, `SceneMesh`                                                       | PICO Spatial SDK 6.3.4 has no scene mesh API.                                                                   | Nothing in this package.                                                                                                          |
| `onFace`, `FaceBlendShapes`                                                                            | PICO Spatial SDK 6.3.4 has no face tracking API.                                                                | Nothing in this package.                                                                                                          |
| `createAnchor`, `AnchorPose`, `SpatialAnchor`                                                          | PICO Spatial SDK 6.3.4 has no anchor API.                                                                       | Nothing in this package.                                                                                                          |
| `sceneMesh` and `faceTracking` capability flags                                                        | Removed with the calls they gated.                                                                              | Nothing.                                                                                                                          |
| `WindowProperties.width`, `height` (and so the same `bootPico()` options)                              | `@expo-pico/spatial` now takes `widthDp` and `heightDp`.                                                        | `{ widthDp?, heightDp?, minimized? }`.                                                                                            |
| `@expo-pico/rtc` and `@expo-pico/storage` as peer dependencies                                         | The packages were deleted.                                                                                      | Remove both from `package.json`.                                                                                                  |

Changed in the same release: `getGazeSnapshot()` returns a Promise,
`GazePose` is `{ position, rotation, direction, timestamp }`, and `onGaze`
/ `onBody` no longer return a no-op subscription when the cached snapshot
says unsupported. `haptics.*` ask `@expo-pico/core` on every call.
`PicoCapabilities.handTracking` and `passthrough` were the constant `true`
and are now probes, `false` until `bootPico()` resolves.

## Native artifacts

This package declares no Maven coordinate and has no Android module. It has
no PICO Platform Service artifact behind it (see
[docs/PPS-WIRING-GAPS.md](https://github.com/mikevocalz/expo-pico/blob/main/docs/PPS-WIRING-GAPS.md))
and calls the other `@expo-pico/*` packages for native code. Installing it
alongside them adds nothing to the Android classpath.
