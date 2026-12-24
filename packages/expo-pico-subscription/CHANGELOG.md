# @expo-pico/subscription

## 3.0.0

### Major Changes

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

- d1c6892: Every result now carries only what the PICO Platform Service call returned. Fields that were defaulted, inferred or duplicated are gone or optional, list calls read every page, and five PPS calls gain an export. Field lists and enum members were read with `javap` from the pinned `com.pico.pps` 1.1.2 artifacts. Not run on a headset.

  **`@expo-pico/account`**

  - New `getIDTokenInfo(idToken, isOverseas)` over `ISignInClient.getIDTokenInfo`.
  - `login()` resolves `{ userId?, accessToken? }`. `status`, `code`, `message` and `PicoLoginStatus` are gone: a cancelled sign-in rejects with `CANCELLED` and a failed one rejects, so wrap the call in `try` / `catch`. `code` held `SignInResponse.authCode`, which a token sign-in does not ask for; use `sendAuthScopesRequest(scopes, 'auth-code')`.
  - `PicoUserProfile.displayName` is optional. It read `''` when PPS sent none.
  - `getUserProfile()` rejects with `NOT_SIGNED_IN` when PPS returns a user with no id, and `getAccessToken()` does the same for an empty token.
  - `PicoAuthScopeResult` string fields are optional in place of `''`.

  **`@expo-pico/iap`**

  - `getProducts()` and `getPurchaseHistory()` read every page.
  - `consumePurchase(sku)` takes a SKU and resolves `void`. It took a purchase id, which `consumeProduct` does not accept, and returned a `ConsumeResult` with an empty `sku` and the current time. `ConsumeResult` is gone.
  - `purchase()` resolves `IapPurchase`. `PurchaseResult` is gone.
  - `IapPurchase`: read `purchaseId` in place of `orderId` and `purchaseToken`, which were copies of it. `purchasedAtMs` is now `grantTime`, as PPS sends it. `isConsumed` is gone; PPS has no such field. New optional `expirationTime`, `outerId`, `orderComment`.
  - `IapProduct`: `type` and `IapProductType` are gone, read `isContinuous`. `title`, `description`, `formattedPrice`, `priceMicros` and `currency` are optional. New `price`, the decimal string PPS sends.

  **`@expo-pico/subscription`**

  - `getActiveSubscriptions()` is now `getSubscriptions()` and resolves `SubscriptionEntitlement[]`, read from every page. It includes expired and cancelled entries; filter on `status`.
  - `EntitlementStatus` is now `SubscriptionStatus`, one member per PPS enum value: `'default' | 'valid' | 'invalid' | 'grace-period' | 'pause' | 'expired' | 'cancel'`. Map `active` to `valid`, `in-grace` to `grace-period`, `paused` to `pause`, `cancelled` to `cancel`.
  - `SubscriptionEntitlement` is flat. `currentSubscription` and `ActiveSubscription` are gone. `currentPeriodStartMs` is `startTime`, `currentPeriodEndMs` and `expiresAtMs` are `endTime`, both unconverted. `orderId` and `purchaseToken` were both `outerID`; read `outerId`. `autoRenewing` was `nextPeriod > 0`; read `nextPeriod`. New `periodType`, `cancelReason`, `isFreeTrial`.
  - `SubscriptionProduct.period` and `SubscriptionPeriod` are gone; an unknown period no longer reads as monthly. Read `periodType`. `trialDays` is now `trialPeriodUnit` and `trialPeriodValue`. `introductoryFormattedPrice` is now `originalPrice`.
  - `SubscribeOptions.promoCode` is gone. `IapClient` reads no such key.

  **`@expo-pico/social`**

  - `sendFriendRequest()` resolves the boolean `launchFriendRequestFlow` returns. The `FriendRequest` type is gone; PPS gives a request no id, sender or time.
  - Paging: `getFriendList()`, `getInvitableUsers()`, `getSentInvites()` and `getDestinations()` return `nextCursor?` and no longer take a page token. Pass the cursor to the new `getNextFriendList`, `getNextInvitableUsers`, `getNextSentInvites` and `getNextDestinations`. `getFriendList()` takes no page size, because PPS takes none, and `totalCount` is gone, because it was the page length.
  - `getFriendshipStatus()` reads every page before answering `'not-friends'`.
  - New `launchInviteUserJoinChallengeFlow(challengeId)`.
  - `SentInvite` is `{ id?, isActive?, lobbySessionId?, matchSessionId?, destination?, recipient? }`. `inviteId` is `id`, `toUserId` is `recipient?.userId`, `destinationApiName` is `destination?.apiName`. `sentAt` and `expiresAt` are gone; PPS sends neither. `InviteOptions.data` is gone; it was never sent.
  - `PresenceOptions` is `{ isJoinable, destinationApiName?, lobbySessionId?, matchSessionId?, extra? }`. `status: 'online'` is `isJoinable: true` and `richText` is `extra`. `PresenceStatus` is gone. `setPresence()` and `clearPresence()` resolve the SDK's boolean.
  - `SocialUser`: `displayName` is optional, `presenceStatus` is the integer PPS sends, `isInSameApp` is gone, `presenceRichText` is split into `presenceExtra` and `presenceDeepLinkMessage`, and the presence session fields are new.

  **`@expo-pico/leaderboards`**

  - New `getEntriesByIds(apiName, userIds, options?)`.
  - `getUserEntry()` is gone. It read one row centered on the viewer and marked it as the viewer's. Use `getEntriesByIds(apiName, [userId])` with the `userId` from `@expo-pico/account`.
  - `Leaderboard.sortOrder`, `Leaderboard.title` and `LeaderboardSortOrder` are gone; PPS sends neither field.
  - `LeaderboardEntry.isCurrentUser` is gone. Compare `entry.userId` with the account `userId`. `userId`, `displayName` and `updatedAtMs` are optional. New `displayScore`.
  - The `'viewer-and-friends'` filter is gone; use `'friends'`. `startAt` gains `'centered-on-viewer-or-top'`.
  - `writeScore()` resolves the boolean PPS returns. `WriteScoreResult` is gone: `previousScore` was always `null`. Read the new rank with `getEntriesByIds`.
  - An unknown `pageToken` rejects with `INVALID_ARGUMENT` in place of reading page 0.

  **`@expo-pico/achievements`**

  - `unlockedAtMs` is optional on `UnlockAchievementResult` and `AchievementUnlockedEvent`. It read the current time when PPS sent none.
  - When the read after `unlockAchievement()`, `addAchievementCount()` or `addAchievementBitfield()` fails, the call rejects (`NOT_FOUND` when PPS has no row). It resolved zeroed counters.
  - `Achievement.title` and `description` are optional. `AchievementType` gains `'unknown'`.
  - `getAllAchievements()` follows `hasNext` to the last page; the 200-page cap is gone.
  - `addAchievementUnlockedListener()` fires for unlocks made through this bridge. PPS has no unlock callback.

### Minor Changes

- 616b8e5: Build against `react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887`. The Nitro peer floor moves to that release, so apps on an older Nitro nightly must upgrade `react-native-nitro-modules` and `nitro-core` together. The generated bindings are unchanged from nightly.141.

### Patch Changes

- c302b8a: Move to the current Expo SDK 59 patch set: `expo` 59.0.7, `expo-modules-core` 59.0.6 and `@expo/config-plugins` 59.0.4. The config plugins now depend on `@expo/config-plugins@~59.0.4`. The template pins `expo@~59.0.7`.
- d955bea: The Gradle fallbacks in `android/build.gradle` now match React Native 0.89.1's version catalog: AGP 9.2.1, Kotlin 2.3.21, compileSdk 37 and NDK 28.2.13676358 (were 8.9.1, 2.1.20, 36 and 27.1.12297006). An Expo 59 app already overrides all four through `rootProject.ext`, so its build does not change. The fallbacks only apply to a project that sets none of them.
- 171ddfb: Native rejections now carry their real error code. `wrapNativeCall` only recognised `NOT_IMPLEMENTED:`, so `SERVICE_UNAVAILABLE:`, `NOT_IN_PPS_1_0:`, `CANCELLED:`, `NOT_SIGNED_IN:`, `UNKNOWN_SKU:`, `UNSUPPORTED_FILTER:`, `ROOM_NOT_FOUND:`, `PPS_ENUM_UNAVAILABLE:`, `NO_CONTEXT:` and `NO_ACTIVITY:` all reached JS as `UNKNOWN`. They now map to `SERVICE_UNAVAILABLE`, `NOT_SUPPORTED`, `PRODUCT_NOT_FOUND`, `INITIALIZATION_FAILED` and three new codes: `CANCELLED`, `NOT_SIGNED_IN` and `NOT_FOUND`. A cancelled `purchase()` or `subscribe()` rejects with `PURCHASE_CANCELLED`. Code that matched these failures on `UNKNOWN` needs the new code.

  `registerForPushNotifications()` passed an empty app ID, which the PICO push client refuses with `101 appId is empty!`. It now reads the ID from the `pvr.app.id` manifest meta-data and rejects with `INITIALIZATION_FAILED` when `platformService.picoAppId` is not set. Not verified on a headset.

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
  - @expo-pico/core@3.0.0
  - @expo-pico/platform-service-common@3.0.0

## 2.0.0

### Minor Changes

- b30f82c: Update the PICO packages and template for Expo SDK 59, React Native 0.89.1 and Nitro v1. Use PICO Spatial SDK 6.3.4 and Eskiu 0.17.0. Disable the legacy renderer overlay before upgrading from Viro 3.0.2 on PICO or Quest.

### Patch Changes

- Use `react-native-nitro-modules@1.0.0-nightly.141.gd8c0fd3b1c0d` with the matching `nitro-core` and generated bindings. Regenerate custom bindings with `nitrogen@1.0.0-nightly.141.gd8c0fd3b1c0d`. Earlier nightly builds used different callback signatures.
- e962042: PICO-only permissions and features no longer reach the Quest and mobile APKs. `com.picovr.payment.BILLING` (iap, subscription), `com.picovr.platform.permission.SOCIAL` (rooms, social) and the spatial `pico.software.*` features used to be written to the main AndroidManifest, which every flavor merges. They now go to the pico (and dual) flavor manifest through core's new `withPicoFlavorPermission` / `withPicoFlavorFeature` helpers, and a re-run of prebuild removes copies an older prebuild left in main. Apps with `buildVariant: 'mobile'` have no pico flavor and keep the entries in main. These packages now need `@expo-pico/core` 1.1.0 or newer.
- f304f15: PICO Platform Service SDK moves from 1.0.0 to each artifact's newest stable release on the Volcengine Maven: `platform-service-{auth,achievement,friend,iap,leaderboard,social}` 1.1.2, `platform-service-{push,sport}` 1.1.3, `pps_sdk_base` 1.1.3. `compliance`, `entitlement` and `speech` have never published past 1.0.0 and stay there. Versions are now per artifact (`PPS_SERVICE_VERSIONS` in `ppsArtifacts.ts`); one shared version would have requested coordinates that do not exist. The generated `constraints` block and the project-level resolution pin use the same per-artifact map, and `pps_sdk_base` is forced to 1.1.3 for every service. The 1.1.2 services' POMs name 1.1.2, but `pps_sdk_base` 1.1.2 and 1.1.3 have the same public API. No member the wrapped packages call was removed or changed. `sdkVersion` on each bridge reports the new version.

  An `android/` generated by an earlier version picks up the new pins on the next `npx expo prebuild`; `--clean` is not needed. The plugin now rewrites its PPS dependency block, its `app/libs` block and the project-level resolution pin in place instead of skipping them when their marker exists. `expo-pico-doctor` reports pins under `pps-coordinate-version-skew`, now checked per artifact: a stale line inside the generated block gets "run `npx expo prebuild`", a hand-written one gets "remove it".

  `@expo-pico/app-kit` no longer tells you to declare `com.pico.pps:platform-service-*` yourself or put a PPS AAR in `android/app/libs/`. `expo-pico-core` declares the Maven artifacts, and its `fileTree` excludes PPS AARs by name.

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
- Updated dependencies [a6423a2]
- Updated dependencies [0fad7d5]
- Updated dependencies [eae9f76]
- Updated dependencies [b30f82c]
- Updated dependencies [a12c25c]
  - @expo-pico/core@2.0.0
  - @expo-pico/platform-service-common@2.0.0

## 1.0.0

### Patch Changes

- Updated dependencies [f410e49]
  - @expo-pico/core@1.0.0
  - @expo-pico/platform-service-common@1.0.0
