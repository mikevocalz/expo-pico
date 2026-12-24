# Migrating to 3.0

3.0 removes every `@expo-pico/*` export that had no PICO SDK call behind it, and this page lists each one with what to use in its place.

## What 3.0 is

3.0 is the next major version of the packages. It is pending: the changes are merged on `main` and described by the changeset files in [`.changeset/`](../.changeset), but every `package.json` still reads `2.0.0` and no 3.0 release has been cut. This page has no release date because none is set.

These packages have a `major` entry in a pending changeset:

| Package                              | Changeset                                                                               |
| ------------------------------------ | --------------------------------------------------------------------------------------- |
| `@expo-pico/core`                    | `core-viro-3-6-hand-tracking`                                                           |
| `@expo-pico/spatial`                 | `spatial-full-space-window`, `spatial-eye-body-tracking`                                |
| `@expo-pico/app-kit`                 | `remove-unbacked-pps-surface`, `spatial-full-space-window`, `spatial-eye-body-tracking` |
| `@expo-pico/account`                 | `remove-unbacked-pps-surface`, `truthful-pps-results`                                   |
| `@expo-pico/subscription`            | `remove-unbacked-pps-surface`, `truthful-pps-results`                                   |
| `@expo-pico/social`                  | `remove-unbacked-pps-surface`, `truthful-pps-results`                                   |
| `@expo-pico/rooms`                   | `remove-unbacked-pps-surface`                                                           |
| `@expo-pico/iap`                     | `truthful-pps-results`                                                                  |
| `@expo-pico/leaderboards`            | `truthful-pps-results`                                                                  |
| `@expo-pico/achievements`            | `truthful-pps-results`                                                                  |
| `@expo-pico/platform-service-common` | `remove-unbacked-pps-surface`                                                           |

`@expo-pico/notifications` has only `minor` and `patch` entries. It is in the same `linked` group in `.changeset/config.json` as the packages above, so its version number may move with theirs, but none of its API is removed. `@expo-pico/template` has a `minor` entry.

Nothing on this page has been run on a PICO headset or the PICO emulator. CI compiles and links the Android app and runs the unit, script, contract and pack tests. Each changeset with a `major` entry says the same.

## Why APIs were removed

The changesets give two reasons.

- **PICO publishes no client for it.** There is no `com.pico.pps` artifact for room mutations, matchmaking, RTC or player cloud storage, and PICO Spatial SDK 6.3.4 has no face tracking, scene mesh or anchor API. PPS signatures were checked with `javap` against the pinned `com.pico.pps` artifacts.
- **The method never reached a real SDK call.** Each removed export returned a constant, rejected on every call, or was a listener that never fired. In `@expo-pico/core`, neither the `@reactvision/react-viro` 3.6.0 renderer nor the `mikevocalz/virocore` fork has a method for the removed XR calls; the method lists come from `javap` on the 3.6.0 renderer AAR and from the fork's `ViroViewOpenXR.java`.

Result fields that were defaulted, inferred or duplicated went the same way: a result now carries only what the PPS call returned.

## Deleted packages

`@expo-pico/rtc` and `@expo-pico/storage` no longer exist. Every method in both rejected, and `isRtcAvailable()` and `isStorageAvailable()` were always `false`.

| Deleted package      | Use instead                                                                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@expo-pico/rtc`     | `rtcJoin`, `rtcLeave`, `rtcSetMuted`, `rtcOnUserJoined`, `rtcOnUserLeft` and `useRtcChannel` from [`@expo-pico/app-kit`](../packages/expo-pico-app-kit/README.md#voice), on Fishjam. |
| `@expo-pico/storage` | `picoStorage`, `getString` / `setString` and `useStorageEntry` from [`@expo-pico/app-kit`](../packages/expo-pico-app-kit/README.md#storage), an MMKV store on the device.            |

The rtc plugin's only job was adding `android.permission.RECORD_AUDIO`. Declare that permission in your app config. The MMKV store does not sync; for state that follows a player across headsets, write to your own backend keyed by `getUserProfile().userId`.

## How to migrate

1. Remove `@expo-pico/rtc` and `@expo-pico/storage` from `package.json` and from the `plugins` list in your app config. Declare `android.permission.RECORD_AUDIO` yourself if you use voice.
2. Install from the GitHub release branches, not npm. See [Installing from GitHub](INSTALL-FROM-GITHUB.md).
3. Upgrade `react-native-nitro-modules` and `nitro-core` together to `1.0.0-nightly.145.g8bde43445887`. The Nitro peer floor moved to that release.
4. If you render with Viro, move to `@reactvision/react-viro` 3.6.0. It declares Expo 58 and React Native 0.88 as peers while this repository builds on Expo 59 and React Native 0.89.1; see [Viro on Expo 59](VIRO-PICO-INTEGRATION.md#viro-on-expo-59).
5. Type-check your app. Each removed export is a compile error, and the tables below name the replacement.
6. Replace error handling that matched on `UNKNOWN`. Native rejections now carry their own code (`CANCELLED`, `NOT_SIGNED_IN`, `NOT_FOUND`, `PURCHASE_CANCELLED` and others).
7. Treat result fields as optional where the tables say so. A field PPS leaves unset is absent, where it used to read `''` or `0`.
8. Gate haptics and foveation on `capabilities.isAvailable()`. Published react-viro 3.6.0 has no haptics or foveation method, so `pulseHaptic()`, `capabilities.controllers.triggerHaptic()` and `capabilities.display.setFoveationLevel()` reject with a message that starts with `NOT_SUPPORTED:` unless the app uses the `mikevocalz/virocore` fork.

## Removed APIs by package

### `@expo-pico/core`

[Package README](../packages/expo-pico-core/README.md#removed-in-30)

| Removed API                                                                                                                                                                  | Why                                                                                                        | Use instead                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `capabilities.hand.getPose()`, `PicoHandPose`, `PicoHandPoseSide`                                                                                                            | The renderer keeps one hand listener and react-viro owns it. A second listener would cut react-viro's off. | `onHandUpdate` on react-viro's `ViroXRSceneNavigator`.                                   |
| `capabilities.display.getCurrentRefreshRate()`, `setRefreshRate()`                                                                                                           | No native call behind them.                                                                                | The `refreshRates` plugin option. `getSupportedRefreshRates()` reads it back.            |
| `capabilities.display.getFoveationLevel()`                                                                                                                                   | No renderer build has a getter.                                                                            | Keep the level you passed to `setFoveationLevel()`.                                      |
| `capabilities.eye`, `PicoEyePose`                                                                                                                                            | No native call behind them.                                                                                | Nothing in this package. `ensureEyeTrackingPermission()` still asks for the permission.  |
| `capabilities.face`, `capabilities.body`, `PicoBodyJoint`                                                                                                                    | No native call behind them.                                                                                | Nothing in this package.                                                                 |
| `capabilities.boundary`                                                                                                                                                      | No native call behind it.                                                                                  | Nothing in this package. react-viro exports `requestSpaceSetup` for the room setup flow. |
| `capabilities.scene`, `PicoDetectedPlane`                                                                                                                                    | No native call behind them.                                                                                | react-viro's plane and anchor components. `ensureSpatialDataPermission()` still asks.    |
| `capabilities.controllers.list()`, `PicoController`                                                                                                                          | No native call behind them.                                                                                | react-viro's controller events.                                                          |
| `capabilities.motionTracker`, `PicoMotionTracker`                                                                                                                            | No native call behind them.                                                                                | Nothing in this package.                                                                 |
| `capabilities.spatialAudio`                                                                                                                                                  | No native call behind it.                                                                                  | react-viro's `ViroSpatialSound`.                                                         |
| `addPassthroughDialListener()`, `PassthroughLevelEvent`, `Subscription`                                                                                                      | No renderer build reports the passthrough dial, so the listener never fired.                               | Nothing.                                                                                 |
| `PicoRuntime` members for all of the above, `PicoRuntime.removeListener()`, `PicoVec3`, `PicoQuat`, `PicoExtent`, `PicoJoint`, `PicoControllerHand`, `PicoTrackerAttachment` | They served only the calls above.                                                                          | Nothing.                                                                                 |
| `storage` and `rtc` keys of `getPlatformSdkProbe()`                                                                                                                          | `@expo-pico/storage` and `@expo-pico/rtc` no longer exist.                                                 | Nothing.                                                                                 |

The plugin options keep their names and still write the manifest entries.

### `@expo-pico/spatial`

[Package README](../packages/expo-pico-spatial/README.md#removed-in-30)

| Removed API                                                                                                 | Why                                                                              | Use instead                                                                                         |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `createSpatialAnchor`, `SpatialAnchorHandle`, `SpatialPose`                                                 | SDK 6.3.4 has no anchor API. The call always rejected.                           | Nothing in this package.                                                                            |
| `getSceneMesh`, `addSceneMeshUpdateListener`, `isSceneMeshAvailable`, `SceneMesh`, `SceneMeshRaw`           | SDK 6.3.4 has no scene mesh API. The call rejected and the listener never fired. | Nothing in this package.                                                                            |
| `addFaceListener`, `isFaceTrackingAvailable`, `FaceBlendShapes`                                             | SDK 6.3.4 has no face tracking API. The listener never fired.                    | Nothing in this package.                                                                            |
| `SpatialCapabilities.spatialAnchors`, `sceneUnderstanding`, `passthrough`, `handTracking`                   | They were hard-coded `false`.                                                    | Hand tracking and passthrough are `@expo-pico/core` calls.                                          |
| `WindowContainerProperties.width`, `height`, `depthOffset`, `resizable`                                     | The SDK has no runtime setter for depth offset or resizability.                  | `widthDp` and `heightDp`.                                                                           |
| `ExpoPicoSpatialModuleInterface`, `ExpoPicoSceneMeshModuleInterface`, `ExpoPicoFaceTrackingModuleInterface` | Unused leftovers from the Expo Modules bridge.                                   | Nothing.                                                                                            |
| `getSpatialSdkVersion()` returning `"present"`                                                              | Replaced by the linked SDK's version string.                                     | The same call. It now returns the version string, for example `6.3.4`.                              |
| `getSpaceState()` returning the configured `spatialMode`                                                    | It returned the build setting, not the live state.                               | The same call for the live state. `getSpatialMode()` in `@expo-pico/core` has the configured value. |
| `GazePose.valid`                                                                                            | The SDK has no source for it.                                                    | `GazePose.rotation` and `timestamp`.                                                                |
| Native `eyeGazeAvailable` and `bodyTrackingAvailable` properties                                            | Replaced by the support-state calls.                                             | `getEyeGazeSupportState()` and `getBodyTrackingSupportState()`.                                     |

### `@expo-pico/app-kit`

[Package README](../packages/expo-pico-app-kit/README.md#removed-in-30)

| Removed API                                                                                            | Why                                                                                                             | Use instead                                                                |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `rtc` and `storage` service wrappers                                                                   | `@expo-pico/rtc` and `@expo-pico/storage` were deleted. PICO publishes no RTC or player cloud-storage artifact. | `picoRtc` (Fishjam) and `picoStorage` (MMKV).                              |
| `getStringFresh()`, `syncToCloud()`, `hydrateFromCloud()`, the `hydrateStorage` option of `bootPico()` | They sat behind a capability that was never true.                                                               | `getString()` is the read. There is nothing to sync.                       |
| `PicoCapabilities.storage`                                                                             | Removed with the storage package.                                                                               | `PicoCapabilities.rtc` stays and reports whether the Fishjam client loads. |
| `getSceneMesh`, `onSceneMeshUpdate`, `SceneMesh`                                                       | PICO Spatial SDK 6.3.4 has no scene mesh API.                                                                   | Nothing in this package.                                                   |
| `onFace`, `FaceBlendShapes`                                                                            | PICO Spatial SDK 6.3.4 has no face tracking API.                                                                | Nothing in this package.                                                   |
| `createAnchor`, `AnchorPose`, `SpatialAnchor`                                                          | PICO Spatial SDK 6.3.4 has no anchor API.                                                                       | Nothing in this package.                                                   |
| `sceneMesh` and `faceTracking` capability flags                                                        | Removed with the calls they gated.                                                                              | Nothing.                                                                   |
| `WindowProperties.width`, `height` (and so the same `bootPico()` options)                              | `@expo-pico/spatial` now takes `widthDp` and `heightDp`.                                                        | `{ widthDp?, heightDp?, minimized? }`.                                     |
| `@expo-pico/rtc` and `@expo-pico/storage` as peer dependencies                                         | The packages were deleted.                                                                                      | Remove both from `package.json`.                                           |

### `@expo-pico/account`

[Package README](../packages/expo-pico-account/README.md#removed-in-30)

| Removed API                                                       | Why                                                                                                                   | Use instead                                                    |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `getAccountLinkStatus()`, `PicoAccountLinkStatus`                 | `ISignInClient` has no account-link call. The method returned `'unsupported'` every time.                             | `getAuthorizedScopes()` to read what the user granted the app. |
| `status` and `message` on the `login()` result, `PicoLoginStatus` | A cancelled sign-in rejects with `CANCELLED` and a failed one rejects, so `'cancelled'` and `'error'` never resolved. | `try` / `catch` around `login()`.                              |
| `code` on the `login()` result                                    | It held `SignInResponse.authCode`, which a token sign-in does not ask for.                                            | `sendAuthScopesRequest(scopes, 'auth-code')`.                  |

### `@expo-pico/iap`

[Package README](../packages/expo-pico-iap/README.md#removed-in-30)

| Removed API                            | Why                                                                                                            | Use instead                                    |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `consumePurchase(purchaseId)`          | The 1.1.2 client sends its argument as `CommonProductRequest.sku`, so a purchase id was the wrong value.       | `consumePurchase(sku)`, which resolves `void`. |
| `ConsumeResult`                        | Its `sku` was an empty string and `consumedAtMs` was the device clock. `ConsumeProductResponse` has no fields. | Nothing. The call resolving is the result.     |
| `PurchaseResult`                       | `purchase()` resolves the `IapPurchase` PPS returns.                                                           | `IapPurchase`.                                 |
| `IapPurchase.orderId`, `purchaseToken` | Both were copies of `purchaseId`.                                                                              | `purchaseId`.                                  |
| `IapPurchase.purchasedAtMs`            | It is now the value PPS sends, with no unit conversion.                                                        | `grantTime`.                                   |
| `IapPurchase.isConsumed`               | PPS has no such field. The bridge hard-coded `false`.                                                          | Nothing.                                       |
| `IapProduct.type`, `IapProductType`    | `'consumable'` was a guess from `isContinuous`.                                                                | `isContinuous`.                                |

### `@expo-pico/subscription`

[Package README](../packages/expo-pico-subscription/README.md#removed-in-30)

| Removed API                                                         | Why                                                                                                   | Use instead                                                                                                            |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `cancelSubscription()`                                              | `IapClient` has no cancel call. The method rejected on every call.                                    | `launchStore()` from `@expo-pico/social`, then re-read `getSubscriptionEntitlement(sku)`.                              |
| `getActiveSubscriptions()`                                          | Renamed. The result includes expired and cancelled subscriptions.                                     | `getSubscriptions()`, which resolves `SubscriptionEntitlement[]`. Filter on `status`.                                  |
| `EntitlementStatus`                                                 | Replaced by the PPS enum, member for member. `'not-subscribed'` merged PPS's `default` and `invalid`. | `SubscriptionStatus`: `active` is `valid`, `in-grace` is `grace-period`, `paused` is `pause`, `cancelled` is `cancel`. |
| `ActiveSubscription`, `SubscriptionEntitlement.currentSubscription` | `SubscriptionEntitlement` is flat.                                                                    | The fields on `SubscriptionEntitlement`.                                                                               |
| `currentPeriodStartMs`, `currentPeriodEndMs`, `expiresAtMs`         | They multiplied the PPS value by 1000, an assumption about its unit.                                  | `startTime` and `endTime`, as PPS sends them.                                                                          |
| `orderId`, `purchaseToken`                                          | Both were `outerID`.                                                                                  | `outerId`.                                                                                                             |
| `autoRenewing`                                                      | It was `nextPeriod > 0`, a guess.                                                                     | `nextPeriod`.                                                                                                          |
| `SubscriptionPeriod`, `SubscriptionProduct.period`                  | The mapping turned every unknown period into `'monthly'`.                                             | `periodType`.                                                                                                          |
| `SubscriptionProduct.trialDays`, `introductoryFormattedPrice`       | Renamed to the fields PPS sends.                                                                      | `trialPeriodUnit` and `trialPeriodValue`; `originalPrice`.                                                             |
| `SubscribeOptions.promoCode`                                        | The 1.1.2 client reads no `promoCode` key from the purchase extras, so the option did nothing.        | Nothing.                                                                                                               |

### `@expo-pico/social`

[Package README](../packages/expo-pico-social/README.md#removed-in-30)

| Removed API                                                                                                                       | Why                                                                                     | Use instead                                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `getPendingFriendRequests()`, `acceptFriendRequest()`, `declineFriendRequest()`, `removeFriend()`, `blockUser()`, `unblockUser()` | `IFriendClient` has none of these calls.                                                | Nothing. The user does them in the PICO system UI.                                                                        |
| `addFriendPresenceChangedListener()`, `FriendPresenceChangedEvent`                                                                | PPS has no presence callback, so the listener never fired.                              | `getFriendList()` when you need current presence.                                                                         |
| `addFriendRequestReceivedListener()`                                                                                              | `ISocialClient` has no such callback.                                                   | Nothing.                                                                                                                  |
| `addInviteReceivedListener()`, `InviteReceivedEvent`                                                                              | PPS has no received-invite callback. An accepted invite arrives as a launch.            | `getLaunchDetails()` at startup and `addLaunchDetailsListener()`, checking `launchType === 'invite'`.                     |
| `FriendRequest`                                                                                                                   | PPS gives a request no id, sender or time.                                              | `sendFriendRequest()` resolves the boolean `launchFriendRequestFlow` returns.                                             |
| `FriendshipStatus` members other than `'friends'` and `'not-friends'`                                                             | PPS reports nothing finer.                                                              | `'friends'` or `'not-friends'`.                                                                                           |
| `PresenceStatus`, `PresenceOptions.status`, `PresenceOptions.richText`                                                            | PPS presence is joinable or not; `'away'` and `'busy'` were sent as plain not-joinable. | `isJoinable` (`status: 'online'` is `isJoinable: true`) and `extra`.                                                      |
| Page-token and page-size arguments of `getFriendList()`, `getInvitableUsers()`, `getSentInvites()`, `getDestinations()`           | PPS takes no page size and pages by cursor.                                             | The returned `nextCursor` with `getNextFriendList`, `getNextInvitableUsers`, `getNextSentInvites`, `getNextDestinations`. |
| `FriendListResult.totalCount`                                                                                                     | It was the page length.                                                                 | Count the entries you read.                                                                                               |
| `SentInvite.inviteId`, `toUserId`, `destinationApiName`                                                                           | Renamed to the PPS `SentInviteInfo` fields.                                             | `id`, `recipient?.userId`, `destination?.apiName`.                                                                        |
| `SentInvite.sentAt`, `expiresAt`                                                                                                  | PPS sends neither.                                                                      | Nothing.                                                                                                                  |
| `InviteOptions.data`                                                                                                              | It was never sent.                                                                      | Session data on presence: `extra`, `lobbySessionId`, `matchSessionId`.                                                    |
| `SocialUser.isInSameApp`                                                                                                          | PPS sends no such field.                                                                | Nothing.                                                                                                                  |
| `SocialUser.presenceRichText`                                                                                                     | Split into the two fields PPS sends.                                                    | `presenceExtra` and `presenceDeepLinkMessage`.                                                                            |

### `@expo-pico/rooms`

[Package README](../packages/expo-pico-rooms/README.md#removed-in-30)

| Removed API                                                                                                                                                                                                                                                          | Why                                                                                              | Use instead                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `createRoom`, `joinRoom`, `leaveRoom`, `kickUser`, `updateRoomData`                                                                                                                                                                                                  | PICO publishes no client for these.                                                              | Your own room server (Fishjam rooms, Colyseus), keyed on `getUserProfile().userId` from `@expo-pico/account`.              |
| `requestMatchmaking`, `cancelMatchmaking`                                                                                                                                                                                                                            | PICO publishes no matchmaking client.                                                            | Matchmaking on your own server.                                                                                            |
| `getRoomSessionState`                                                                                                                                                                                                                                                | It returned a constant, `disconnected`.                                                          | Session state from your room server.                                                                                       |
| `addRoomUpdatedListener`, `addRoomUserJoinedListener`, `addRoomUserLeftListener`, `addMatchmakingFoundListener`                                                                                                                                                      | None ever fired.                                                                                 | Events from your room server. For voice presence, `rtcOnUserJoined` and `rtcOnUserLeft` in `@expo-pico/app-kit` (Fishjam). |
| `RoomInfo.members`, `memberCount`, `data`                                                                                                                                                                                                                            | The PPS `RoomInfo` message has none of them. `members` listed only the friends seen in the feed. | Nothing in PPS.                                                                                                            |
| `RoomInfo.joinPolicy` as `'everyone' \| 'friends-only' \| 'invite-only'`                                                                                                                                                                                             | The string names were a guess.                                                                   | `joinPolicy`, the integer PPS sends.                                                                                       |
| `RoomInfo.maxMembers`                                                                                                                                                                                                                                                | Renamed to the PPS field. It read `0` when PPS sent none.                                        | `maxUsers`, absent when PPS sends none.                                                                                    |
| `getFriendsAndRooms(): RoomInfo[]`                                                                                                                                                                                                                                   | It read the first page only and grouped it by room.                                              | `getFriendsAndRooms()` resolves `{ entries, nextCursor? }`; page on with `getNextFriendsAndRooms(cursor)`.                 |
| `RoomMember`, `RoomMemberRole`, `RoomJoinPolicy`, `RoomLeaveReason`, `RoomConnectionState`, `RoomSessionState`, `CreateRoomOptions`, `JoinRoomResult`, `MatchmakingOptions`, `RoomUpdatedEvent`, `RoomUserJoinedEvent`, `RoomUserLeftEvent`, `MatchmakingFoundEvent` | Removed with the methods they served.                                                            | Nothing.                                                                                                                   |

### `@expo-pico/leaderboards`

[Package README](../packages/expo-pico-leaderboards/README.md#removed-in-30)

| Removed API                                                          | Why                                                                   | Use instead                                                                                                                      |
| -------------------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `getUserEntry(apiName)`                                              | It read one row centered on the viewer and marked it as the viewer's. | `getEntriesByIds(apiName, [userId])` with the `userId` from `@expo-pico/account`.                                                |
| `Leaderboard.sortOrder`, `Leaderboard.title`, `LeaderboardSortOrder` | PPS sends neither field.                                              | Keep the order and title you set in the PICO developer console in your app. `destinationDisplayName` is the label PPS does send. |
| `LeaderboardEntry.isCurrentUser`                                     | PPS sends no flag for the signed-in player's row.                     | Compare `entry.userId` with the account `userId`.                                                                                |
| `LeaderboardEntry.userId`, `displayName`, `updatedAtMs` as required  | They are absent when PPS sends none.                                  | Treat all three as optional.                                                                                                     |
| `filter: 'viewer-and-friends'`                                       | PPS has no combined filter.                                           | `'friends'`.                                                                                                                     |
| `WriteScoreResult`                                                   | `previousScore` was always `null`.                                    | `writeScore` resolves the boolean PPS answers. Read the new rank with `getEntriesByIds`.                                         |
| `GetEntriesOptions` on `getEntriesAfterRank`                         | The call never used `filter` or `startAt`.                            | `LeaderboardPageOptions` (`pageSize`, `pageToken`).                                                                              |
| An unknown `pageToken` reading page 0                                | It hid a bad token.                                                   | The read rejects with `INVALID_ARGUMENT`.                                                                                        |

### Packages with no removed exports

- `@expo-pico/achievements` bumps major for behaviour changes: optional `unlockedAtMs`, `title` and `description`, a failed read-back that rejects, and `AchievementType` gaining `'unknown'`. See [Changed in 3.0](../packages/expo-pico-achievements/README.md#changed-in-30).
- `@expo-pico/platform-service-common` drops the `seamMethods` argument of `runPackageContractTests`. It is an internal package with no README.
- `@expo-pico/notifications` and `@expo-pico/template` remove nothing.
