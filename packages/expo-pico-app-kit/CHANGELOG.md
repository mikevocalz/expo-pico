# @expo-pico/app-kit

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

- 3e3fc5c: Every export with no PICO Platform Service call behind it is gone. Each one either returned a constant, rejected on every call, or was a listener that never fired. Signatures were checked with `javap` against the pinned `com.pico.pps` 1.1.2 artifacts. Not run on a headset.

  **`@expo-pico/rtc` and `@expo-pico/storage` are removed.** PICO publishes no RTC or player cloud-storage artifact, so every method in both packages rejected and `isRtcAvailable()` / `isStorageAvailable()` were always `false`. Remove both from `package.json` and from the `plugins` list in your app config.

  - Voice: use `rtcJoin`, `rtcLeave`, `rtcSetMuted`, `rtcOnUserJoined`, `rtcOnUserLeft` and `useRtcChannel` from `@expo-pico/app-kit`, which run on Fishjam. The rtc plugin's only job was adding `android.permission.RECORD_AUDIO`; declare it in your app config.
  - Storage: use `picoStorage`, `getString` / `setString` and `useStorageEntry` from `@expo-pico/app-kit`, an MMKV store on the device. For state that follows a player across headsets, write to your own backend keyed by `getUserProfile().userId`.

  **`@expo-pico/account`**

  - `getAccountLinkStatus()` and `PicoAccountLinkStatus`: `ISignInClient` has no account-link call and the method returned `'unsupported'` every time. Use `getAuthorizedScopes()` to read what the user granted the app.

  **`@expo-pico/subscription`**

  - `cancelSubscription()`: `IapClient` has no cancel call. Open the PICO Store with `launchStore()` from `@expo-pico/social`, where the user manages the subscription, then re-read `getSubscriptionEntitlement(sku)`.

  **`@expo-pico/social`**

  - `getPendingFriendRequests()`, `acceptFriendRequest()`, `declineFriendRequest()`, `removeFriend()`, `blockUser()`, `unblockUser()`: `IFriendClient` has none of these. The user does them in the PICO system UI.
  - `addFriendPresenceChangedListener()`: call `getFriendList()` when you need current presence.
  - `addFriendRequestReceivedListener()`: no replacement. `ISocialClient` has no such callback.
  - `addInviteReceivedListener()`: read `getLaunchDetails()` at startup and subscribe with `addLaunchDetailsListener()`, checking `launchType === 'invite'`.
  - `FriendPresenceChangedEvent` and `InviteReceivedEvent` types are gone.
  - `FriendshipStatus` is now `'friends' | 'not-friends'` and `PresenceStatus` is `'online' | 'offline'`. PPS reports nothing finer, and `setPresence` sent `'away'` and `'busy'` as plain not-joinable.

  **`@expo-pico/rooms`**

  The package now reads the friends-and-rooms feed and does nothing else.

  - `createRoom()`, `joinRoom()`, `leaveRoom()`, `kickUser()`, `updateRoomData()`, `requestMatchmaking()`, `cancelMatchmaking()`: PICO publishes no client for these. Run rooms and matchmaking on your own server, keyed by the account `userId`.
  - `getRoomSessionState()`: it returned a constant. Take session state from your room server.
  - `addRoomUpdatedListener()`, `addRoomUserJoinedListener()`, `addRoomUserLeftListener()`, `addMatchmakingFoundListener()`: none ever fired. Take events from your room server; for voice presence use `rtcOnUserJoined` / `rtcOnUserLeft` from `@expo-pico/app-kit`.
  - `getFriendsAndRooms()` now resolves `{ entries, nextCursor? }` in place of `RoomInfo[]`. Each entry is `{ user?, room? }`, where `user` is the friend. Pass `nextCursor` to the new `getNextFriendsAndRooms(cursor)` for the following page.
  - `RoomInfo` carries only what the PPS message has: `roomId`, `applicationId`, `name`, `description`, `type`, `maxUsers`, `joinPolicy`, `isLocked`. `members`, `memberCount` and `data` are gone. `maxMembers` is now `maxUsers` and is absent when PPS sends none. `joinPolicy` is the integer PPS sends; the old string names were a guess.
  - `getRoomInfo()` reads every page of the feed before rejecting with `NOT_FOUND`.
  - Types removed with the methods: `RoomMember`, `RoomMemberRole`, `RoomJoinPolicy`, `RoomLeaveReason`, `RoomConnectionState`, `RoomSessionState`, `CreateRoomOptions`, `JoinRoomResult`, `MatchmakingOptions`, `RoomUpdatedEvent`, `RoomUserJoinedEvent`, `RoomUserLeftEvent`, `MatchmakingFoundEvent`.

  **`@expo-pico/app-kit`**

  - `rtc` and `storage` service wrappers: removed with their packages. Use `picoRtc` and `picoStorage`.
  - `getStringFresh()`, `syncToCloud()`, `hydrateFromCloud()` and the `hydrateStorage` option of `bootPico()`: they sat behind a capability that was never true. `getString()` is the read; there is nothing to sync.
  - `PicoCapabilities.storage`: removed. `PicoCapabilities.rtc` stays and reports whether the Fishjam client loads.
  - `@expo-pico/rtc` and `@expo-pico/storage` are no longer peer dependencies.

  **`@expo-pico/platform-service-common`**

  - `runPackageContractTests` no longer takes `seamMethods`. No package has a `NOT_IMPLEMENTED` seam left to test.

  **`@expo-pico/core`**

  - The plugin's native package list and PPS service map no longer name the two removed packages.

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

### Patch Changes

- 9127dce: Passthrough and controller haptics in `@expo-pico/core` now call the Viro renderer's OpenXR view (`com.viro.core.ViroViewOpenXR`) in the immersive activity. They used to reject with `NOT_IMPLEMENTED`.

  - `setPassthrough()`, `capabilities.display.setPassthroughEnabled()` and `PicoRuntime.setPassthroughLevel()` work with the `@reactvision/react-viro` 3.6.0 renderer and the `mikevocalz/virocore` fork.
  - `pulseHaptic()` and `capabilities.controllers.triggerHaptic()` work with the `mikevocalz/virocore` fork. The 3.6.0 renderer has no `ViroViewOpenXR.triggerHaptic`, so they reject there.
  - Not run on a headset yet. The reflection lookup and the haptic argument mapping are covered by JVM tests against fake view classes.

  Behaviour changes to check in your app:

  - These calls work inside the immersive scene only. Elsewhere the rejection message starts with `SERVICE_UNAVAILABLE:`. On a renderer build without the call it starts with `NOT_SUPPORTED:`.
  - `isHapticsAvailable()` and `isPassthroughAvailable()` (and `PicoRuntime.hapticsAvailable` / `passthroughAvailable`) were always `false`. They are now `true` while the immersive activity is alive and the renderer build has the call, so the value changes as the app enters and leaves the immersive scene. Read it when needed instead of caching it.
  - `pulseHaptic()` and `setPassthrough()` no longer throw `surface not available` before reaching native code. They call native and pass its coded rejection through.
  - Haptic `durationMs` must be a finite number above 0. Other values reject with `INVALID_ARGUMENT:`.
  - `capabilities.display.isPassthroughActive()` resolves the value this package last requested for the live immersive view, or `null` when it has requested none. The renderer has no getter for the composited state.

  - `capabilities.isAvailable('passthrough')` and `capabilities.isAvailable('controllerHaptics')` can now be `true`. In the snapshot their `sdkAvailable` reports whether the linked Viro renderer build has the call, and `sdkClassFound` is `com.viro.core.ViroViewOpenXR` where it was the legacy `PXR_Plugin` class. They do not say whether the app is in the immersive scene; `isPassthroughAvailable()` and `isHapticsAvailable()` do.

  `@expo-pico/app-kit`: `haptics.*` and `haptics.isAvailable()` ask `@expo-pico/core` on every call. They read a boot-time snapshot before, which would stay `false` once availability depends on being in the immersive scene.

- ceb526b: `@expo-pico/app-kit` now declares `@expo/config-plugins`, which its `plugins/withPicoCompat` and `plugins/withPicoPostpatch` entry points require. Under an isolated install (pnpm) the plugins could fail to load without it.

  `@expo-pico/template` no longer depends on `expo-status-bar` or `expo-modules-core`. The template imports `StatusBar` from `react-native` and never imported either package; `expo` supplies `expo-modules-core` itself.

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
- Updated dependencies [5bf61b2]
- Updated dependencies [d1c6892]
  - @expo-pico/core@3.0.0
  - @expo-pico/spatial@3.0.0
  - @expo-pico/iap@3.0.0
  - @expo-pico/notifications@3.0.0
  - @expo-pico/rooms@3.0.0
  - @expo-pico/subscription@3.0.0
  - @expo-pico/social@3.0.0
  - @expo-pico/achievements@3.0.0
  - @expo-pico/leaderboards@3.0.0
  - @expo-pico/account@3.0.0

## 2.0.0

### Minor Changes

- b30f82c: Update the PICO packages and template for Expo SDK 59, React Native 0.89.1 and Nitro v1. Use PICO Spatial SDK 6.3.4 and Eskiu 0.17.0. Disable the legacy renderer overlay before upgrading from Viro 3.0.2 on PICO or Quest.

### Patch Changes

- f304f15: PICO Platform Service SDK moves from 1.0.0 to each artifact's newest stable release on the Volcengine Maven: `platform-service-{auth,achievement,friend,iap,leaderboard,social}` 1.1.2, `platform-service-{push,sport}` 1.1.3, `pps_sdk_base` 1.1.3. `compliance`, `entitlement` and `speech` have never published past 1.0.0 and stay there. Versions are now per artifact (`PPS_SERVICE_VERSIONS` in `ppsArtifacts.ts`); one shared version would have requested coordinates that do not exist. The generated `constraints` block and the project-level resolution pin use the same per-artifact map, and `pps_sdk_base` is forced to 1.1.3 for every service. The 1.1.2 services' POMs name 1.1.2, but `pps_sdk_base` 1.1.2 and 1.1.3 have the same public API. No member the wrapped packages call was removed or changed. `sdkVersion` on each bridge reports the new version.

  An `android/` generated by an earlier version picks up the new pins on the next `npx expo prebuild`; `--clean` is not needed. The plugin now rewrites its PPS dependency block, its `app/libs` block and the project-level resolution pin in place instead of skipping them when their marker exists. `expo-pico-doctor` reports pins under `pps-coordinate-version-skew`, now checked per artifact: a stale line inside the generated block gets "run `npx expo prebuild`", a hand-written one gets "remove it".

  `@expo-pico/app-kit` no longer tells you to declare `com.pico.pps:platform-service-*` yourself or put a PPS AAR in `android/app/libs/`. `expo-pico-core` declares the Maven artifacts, and its `fileTree` excludes PPS AARs by name.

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
- Updated dependencies [dd6adb8]
- Updated dependencies [a6423a2]
- Updated dependencies [0fad7d5]
- Updated dependencies [eae9f76]
- Updated dependencies [b30f82c]
- Updated dependencies [5965882]
- Updated dependencies [53cc87a]
- Updated dependencies [9dd63e9]
- Updated dependencies [a12c25c]
  - @expo-pico/core@2.0.0
  - @expo-pico/spatial@2.0.0
  - @expo-pico/account@2.0.0
  - @expo-pico/iap@2.0.0
  - @expo-pico/notifications@2.0.0
  - @expo-pico/rtc@2.0.0
  - @expo-pico/rooms@2.0.0
  - @expo-pico/subscription@2.0.0
  - @expo-pico/storage@2.0.0
  - @expo-pico/social@2.0.0
  - @expo-pico/achievements@2.0.0
  - @expo-pico/leaderboards@2.0.0

## 1.0.0

### Patch Changes

- Updated dependencies [f410e49]
  - @expo-pico/core@1.0.0
  - @expo-pico/account@1.0.0
  - @expo-pico/achievements@1.0.0
  - @expo-pico/iap@1.0.0
  - @expo-pico/leaderboards@1.0.0
  - @expo-pico/notifications@1.0.0
  - @expo-pico/rooms@1.0.0
  - @expo-pico/rtc@1.0.0
  - @expo-pico/social@1.0.0
  - @expo-pico/spatial@1.0.0
  - @expo-pico/storage@1.0.0
  - @expo-pico/subscription@1.0.0
