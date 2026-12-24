# @expo-pico/platform-service-common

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

### Minor Changes

- 171ddfb: Native rejections now carry their real error code. `wrapNativeCall` only recognised `NOT_IMPLEMENTED:`, so `SERVICE_UNAVAILABLE:`, `NOT_IN_PPS_1_0:`, `CANCELLED:`, `NOT_SIGNED_IN:`, `UNKNOWN_SKU:`, `UNSUPPORTED_FILTER:`, `ROOM_NOT_FOUND:`, `PPS_ENUM_UNAVAILABLE:`, `NO_CONTEXT:` and `NO_ACTIVITY:` all reached JS as `UNKNOWN`. They now map to `SERVICE_UNAVAILABLE`, `NOT_SUPPORTED`, `PRODUCT_NOT_FOUND`, `INITIALIZATION_FAILED` and three new codes: `CANCELLED`, `NOT_SIGNED_IN` and `NOT_FOUND`. A cancelled `purchase()` or `subscribe()` rejects with `PURCHASE_CANCELLED`. Code that matched these failures on `UNKNOWN` needs the new code.

  `registerForPushNotifications()` passed an empty app ID, which the PICO push client refuses with `101 appId is empty!`. It now reads the ID from the `pvr.app.id` manifest meta-data and rejects with `INITIALIZATION_FAILED` when `platformService.picoAppId` is not set. Not verified on a headset.

- 6b51808: Eye gaze and body tracking in `@expo-pico/spatial` now call the PICO Spatial SDK tracking artifact (`com.pico.spatial.tracking:tracking:6.3.4`). `addGazeListener` and `addBodyListener` start `EyeTrackingProvider` and `BodyTrackingProvider` on the first listener, deliver their frames, and stop the provider when the last listener is removed. `getGazeSnapshot()` returns the provider's latest frame. This compiles against the artifact and is covered by tests with fakes. It has not been run on a headset or emulator.

  Breaking changes:

  - `GazePose` loses `valid`, which the SDK has no source for, and gains `rotation` and `timestamp`. `direction` is now computed from the SDK rotation.
  - `BodyJoint.name` is the `BodyJointName` union of the SDK's 24 joint names instead of `string`. Body listeners receive the frame timestamp as a second argument.
  - `getGazeSnapshot()` rejects with `TrackingUnavailableError` when the native module is present and eye tracking is not supported. It used to resolve `null`.
  - The native `eyeGazeAvailable` and `bodyTrackingAvailable` properties are replaced by `getEyeGazeSupportState()` and `getBodyTrackingSupportState()`, which report `supported`, `device-not-supported`, `not-in-full-space`, `without-permission`, `sdk-not-linked`, `not-spatial-platform`, `native-module-unavailable` or `unknown`. `isEyeGazeAvailable()` and `isBodyTrackingAvailable()` keep working and read the new state.
  - `@expo-pico/app-kit`: `getGazeSnapshot()` returns a Promise, `GazePose` matches the new shape, and `onGaze`/`onBody` no longer return a no-op subscription when the cached capability snapshot says unsupported.

  The spatial plugin's `enableSpatialSdk` block now links the tracking artifact too, and upgrades a block written by an earlier release in place.

  `@expo-pico/platform-service-common` maps the native tracking prefixes `NOT_IN_FULL_SPACE`, `DEVICE_NOT_SUPPORTED`, `NOT_SPATIAL_PLATFORM`, `WITHOUT_PERMISSION` and `SDK_NOT_LINKED` to error codes.

## 2.0.0

### Minor Changes

- b30f82c: Update the PICO packages and template for Expo SDK 59, React Native 0.89.1 and Nitro v1. Use PICO Spatial SDK 6.3.4 and Eskiu 0.17.0. Disable the legacy renderer overlay before upgrading from Viro 3.0.2 on PICO or Quest.

### Patch Changes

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

## 1.0.0

### Major Changes

- f410e49: Migrates the whole family to Nitro Modules, and adds PICO Swan OS native
  runtime support plus a stack of platform hardening.

  All packages in the `expo-pico-*` family bump to 1.0.0 together — they are configured as `linked` in `.changeset/config.json`. The major bump reflects two realities:
  1. Strict peer-semver: siblings declare `peerDependencies: { "@expo-pico/core": ">=0.1.0" }`, and changesets cascades every peer-dep version change as a major bump on the consumer. Going from 0.1.x → 0.2.0 on core forces siblings to 1.0.0 regardless of declared range width.
  2. Install-visible manifest changes: the launcher contract (`pvr.app.type`, `IMMERSIVE_HMD`, queries) and the `<uses-native-library>` + ABI filter change what APKs look like on disk. Consumers reviewing merged manifests on upgrade will see real diffs.

  The plugin option API itself is strictly additive — every new option defaults off (or tracks an existing option like `xrMode`), so config written for 0.1.x keeps working unchanged.

  ## `expo-pico-core` (minor)

  **Platform mode (Swan)**
  - New `xrMode` plugin option (`'mobile' | 'pico-os5' | 'pico-swan'`). Drives MainApplication injection of `PicoCorePackage(PicoXRPlatform.<MODE>)` and the `PICO_XR_MODE` BuildConfig field.
  - Opt-in `settings.gradle` Swan subproject inclusion via `picoSwan.swanRuntimeProject`; opt-in Swan Maven dep via `picoSwan.swanSdkArtifact`.
  - Native seams `PicoSwanRuntime` and `PicoOs5Runtime` for per-platform runtime init.
  - Runtime API: `getXrMode()`, `isSwanRuntime()`.

  **Launcher contract**
  - New `appType` option (`'vr' | 'mr' | '2d'`) emits `pvr.app.type` meta-data, OpenXR `IMMERSIVE_HMD` + `com.pico.intent.category.VR` + legacy `com.picovr.intent.category.VR` on `.MainActivity`, and `<queries>` for `com.pico.os.systemui` + `com.pico.platform`.
  - Runtime API: `getAppType()`.

  **Platform SDK identity**
  - New `platformService` option: `picoAppId`, `picoAppKey`, `picoMerchantId`, `picoPayKey`, optional `foreign` region pair, `declareActivities`.
  - Emits `pico_app_id` / `_foreign` / `_key` string resources, IAP resources, and the `com.pico.loginpaysdk.UnityAuthInterface` + `PicoSDKBrowser` activities.
  - BuildConfig fields: `PICO_APP_KEY`, `PICO_HAS_PLATFORM_IDENTITY`, `PICO_HAS_IAP_IDENTITY`.
  - Runtime API: `hasPlatformIdentity()`, `hasIapIdentity()`.

  **Hardware capabilities**
  - New capability options: `eyeTracking`, `faceTracking`, `bodyTracking`, `spatialAudio`, `foveatedRendering`, `highSamplingRateSensors`, `refreshRates: number[]`, `boundary`, `sceneMesh`. Each emits `uses-feature` (`android:required="false"`), `uses-permission`, and/or meta-data entries.
  - `PicoSpatialMode` gains `volume` (PICO OS 6 3D Volume container).

  **Platform hardening**
  - New `ndkAbiFilters` option (default true under PICO xrModes): restricts `pico`/`dual` flavors to `arm64-v8a`. The `mobile` flavor is never filtered.
  - New `openXrLoaderDeclaration` option (default true under PICO xrModes): emits `<uses-native-library android:name="libopenxr_loader.so" android:required="false"/>`. Required for `targetSdkVersion >= 31`. Renderer-agnostic — works with `@reactvision/react-viro` (example app), Unity-as-a-Library, and any Android renderer using the system OpenXR loader.
  - New prebuild diagnostics (`withPicoDiagnostics`) emits `WarningAggregator` warnings for seven misconfig patterns (immersive-without-identity, 2d-with-pico-xrMode, mobile-with-immersive-appType, capability-toggles-under-mobile, Swan-subproject-without-Swan, refreshRates-under-mobile, partial IAP identity).

  **Runtime diagnostics**
  - New diagnostics API: `getPicoDiagnostics()`, `buildDiagnosticsReport()`, `readBuildTimeFacts()`, `readRuntimeFacts()`, `formatDiagnostics()`.
  - Native module gains three async functions (`hasSystemFeature`, `getDeclaredFeatures`, `getDeclaredPermissions`) wrapping `PackageManager`.
  - Seven finding classes: `identity.missing`, `feature.missing:*`, `build-device-mismatch`, `mobile-on-pico-device`, `feature.optional-missing:*`, `swan/os6.uninitialized`, `permission.ungranted:*`.

  ## Sibling packages (linked, minor)

  All sibling packages (`expo-pico-spatial`, `expo-pico-account`, `expo-pico-iap`, `expo-pico-notifications`, `expo-pico-rtc`, `expo-pico-rooms`, `expo-pico-subscription`, `expo-pico-storage`, `expo-pico-social`, `expo-pico-achievements`, `expo-pico-leaderboards`) bump in lockstep per the `linked` policy.
  - Package metadata hardening: `repository` URL now points to `github.com/mikevocalz/expo-pico`, `files` array restricted to the published surface (`build`, `android`, `plugin/build`, `app.plugin.js`, `expo-module.config.json`), `homepage` and `bugs` populated.
  - No code changes.

  ## Nitro Modules migration (breaking)

  The native surface moves off `expo-modules-core`'s module bridge onto
  [Nitro Modules](https://nitro.margelo.com). Every package now ships a
  `nitro.json`, a `*.nitro.ts` spec, a Kotlin `Hybrid*` implementation, a C++
  registration TU, and a `CMakeLists.txt`; `nitrogen/generated` is part of the
  published `files` because `android/build.gradle` and `android/CMakeLists.txt`
  both `apply from:` / `include()` it.

  **Consumers must install `react-native-nitro-modules` (>= 0.37.0)** — it is a
  declared peer dependency, not a transitive one.

  Build scripts change from `expo-module build` to `nitrogen && tsc`.
  `expo-module-scripts` is gone entirely; per-package `.eslintrc.js` and the
  plugin `tsconfig.json` files that extended it now inherit from the repo root
  `.eslintrc.js` and `tsconfig.base.json`.

  ### API breaks beyond the native swap
  - **`@expo-pico/platform-service-common`** drops `createNativeEventEmitter`,
    `safeAddListener`, `resolveNativeModule`, `PicoPage` and `DEFAULT_PAGE_SIZE`.
    Nitro listeners are id-based, so listener registration returns a numeric id
    wrapped in a `Subscription`; use `resolveHybridObject` in place of
    `resolveNativeModule`.
  - **`@expo-pico/storage`** — `saveEntry(key, value, type, options?)` takes a
    required `StorageEntryType` as its third argument. Previously
    `saveEntry(key, value, options?)`.
  - **`@expo-pico/rooms`** — `RoomSessionState.roomId` and `.role` are now
    optional (`undefined` when absent) rather than `null`. Nitro specs have no
    null, so the absent case crosses the bridge as `undefined`. Check with
    `== null` or `?.` if you need to accept both.
  - **`@expo-pico/core`** — `capabilities.hand.triggerHaptic()` renames its first
    parameter `hand` to `side`. Positional, so callers are unaffected; named-
    argument or `.length`-style reflection is not.

  ### New PPS-backed exports

  Verified against `javap` on the published AARs, not inferred.
  - **`@expo-pico/account`** — `getAdultStatus()`, `getAuthorizedScopes()`,
    `requestAuthScopes(scopes)`, `cancelAuthorization()`. `getAdultStatus()`
    returns `'unknown' | 'minor' | 'adult'` rather than a boolean, because PPS
    distinguishes an unverified account from a confirmed minor and an age gate
    needs that distinction.
  - **`@expo-pico/iap`** — `isProductPurchased(sku)`, a per-SKU ownership check
    that avoids pulling the whole purchase list.

  ### PPS surface is now complete

  Every call in the per-service tables of `docs/PPS-API-SURFACE.md` has a
  TypeScript surface. Additions beyond those listed below: `getInvitableUsers()`,
  `getSentInvites()`, paginated `getDestinations()`, `launchApp()` and
  `addLaunchDetailsListener()` on social, and `sendAuthScopesRequest()` on
  account.

  Pagination uses the opaque `nextPageToken` that `getFriendList` already
  round-tripped `NextInfo` through — a token appears only when `hasNext` is true,
  so callers never read `hasNext`. `getDestinations()` changes from
  `Promise<PicoDestination[]>` to `Promise<DestinationListResult>` to carry it.

  `sendAuthScopesRequest()` returns `refreshToken` among other credentials.
  Prefer exchanging the returned `authCode` server-side over holding a long-lived
  token in the JS bundle.

  ### `@expo-pico/social` — launch intent, destinations, share, invite flows

  Verified against `javap` on `platform-service-social`.
  - `getLaunchDetails()` — **synchronous**, because PPS returns it from a getter
    rather than a `Task`: the launch intent is resolved before the app runs. It
    is how an app learns it was opened from an invite or deep link rather than
    normally. Never throws; reports a normal launch when PPS is absent, so
    startup code can read it without guarding.
  - `getDestinations()`, `launchPresenceInvitePanel()`,
    `launchInviteUserJoinRoomFlow(roomId)`, `launchStore()`, `shareVideo()`,
    `shareImages()`.

  `getDestinations()` returns the first page only. `DestinationsListResult` also
  carries a `NextInfo` cursor, but how `NextInfo(hasNext, nextId, bodyParams)`
  encodes into the family's opaque `nextPageToken` is still undecided — see
  PPS-WIRING-GAPS.md. Inventing a token format now would be an API break to undo.

  ### Removed `expo-module.config.json`

  All twelve were `{"platforms":[]}` — no module to autolink, and not listed in
  any package's `files`, so they were never published. `withPicoNitroModules`
  already documented the Nitro migration as having removed them; the files had
  been emptied rather than deleted. Config plugins are unaffected: they resolve
  through `app.plugin.js`, which every plugin-bearing package does ship.

  ### `@expo-pico/notifications` — push can now actually be received

  `register()` only ever yielded a token, so an app could be addressed but never
  hear anything. Wired the rest of `IPPSPushClient`:
  - `addPushMessageListener()` / `addPushRevocationListener()` — PPS accepts one
    receiver per client, so the first listener installs it and the last one
    removed uninstalls it; listeners are multiplexed in Kotlin.
  - `unregisterForPushNotifications()` — releases the token.

  ### OpenXR loader 1.1.49 -> 1.1.62

  `expo-pico-core` overlays a 16KB-page-aligned Khronos `libopenxr_loader.so`
  over the 4KB-aligned copy renderers bundle, because PICO OS 6 / Android 14+
  silently refuse to load the latter. Bumped to Khronos 1.1.62 and confirmed
  every PT_LOAD segment is still `0x4000`-aligned — the property the overlay
  exists for. `scripts/verify-16kb-alignment.py` now exists and checks it (the
  plugin had referenced that script since it was written; it had never been
  added).

  ### `@expo-pico/rooms` — new export

  `getFriendsAndRooms()` surfaces the read-only friends-and-rooms discovery feed
  that previously existed only inside `getRoomInfo()`. Returns one `RoomInfo` per
  distinct room, `[]` when no friend is in one. `memberCount` counts the friends
  visible in that room, not the room's true occupancy, which PPS does not report.
  PPS marks the underlying call `@Deprecated("Legacy")` with no replacement.

  ### Docs

  `orientation` in the QUICKSTART, migration guide and `@expo-pico/core` README
  examples was `'landscape'`, which contradicts `expo-pico-doctor` — a locked
  orientation writes `android:screenOrientation` onto MainActivity and overrides
  the `defaultWidth`/`defaultHeight` the plugin writes. All three now show
  `orientation: 'default'` with the rationale inline.
