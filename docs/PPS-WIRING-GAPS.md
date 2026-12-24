# Wiring audit: TypeScript surface vs. the PPS SDK

Which PPS SDK call backs each export of the platform-service packages, and which PPS calls have no export.

The signatures come from [PPS-API-SURFACE.md](./PPS-API-SURFACE.md), which is
`javap` output from the published artifacts. Two questions per package: does
every export call PPS, and does every PPS call have an export.

Status as of 2026-12-23: this matches the code on `main`. Nothing here has been run on a headset or the PICO emulator. "Backed" means the Kotlin calls the
named PPS method and returns its result; it does not mean the call was seen to
succeed on a device.

## Exports with no PPS call behind them

None. `scripts/audit-native-bridge.mjs --strict` fails CI when a
platform-service package, `@expo-pico/core`, `@expo-pico/spatial` or `@expo-pico/app-kit` contains the
string `NOT_IMPLEMENTED` or `NOT_IN_PPS_1_0`, or ships a listener that only returns `NULL_SUBSCRIPTION`
(`NULL_SUB` in app-kit). Nothing throws either code, and `PicoErrorCode` no longer has a
`NOT_IMPLEMENTED` member. The package list is
`GUARDED_PACKAGES` in `scripts/lib/unbacked-surface.mjs`.

Removed for 3.0.0, because PPS has no call for them. The removals are on `main` and on the release branches, whose manifests still read 2.0.0; [Migrating to 3.0](./MIGRATING-TO-3.0.md) has the replacements:

| Package        | Removed                                                                                                                            |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `rtc`          | The package. No RTC artifact exists                                                                                                |
| `storage`      | The package. No player cloud-storage artifact exists                                                                               |
| `account`      | `getAccountLinkStatus()`                                                                                                           |
| `subscription` | `cancelSubscription()`                                                                                                             |
| `social`       | Accept, decline, remove, block, unblock, pending requests, and the presence, friend-request and invite listeners                   |
| `rooms`        | Create, join, leave, kick, update, matchmaking, session state and four listeners                                                   |
| `leaderboards` | `getUserEntry()`, `Leaderboard.sortOrder`, `LeaderboardEntry.isCurrentUser`, the `'viewer-and-friends'` filter, `WriteScoreResult` |

## What each export calls

| Package         | Export                                                                       | PPS call                                                                                   |
| --------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `account`       | `login()`                                                                    | `ISignInClient.signIn(SignInRequest)`                                                      |
| `account`       | `logout()`                                                                   | `signOut()`                                                                                |
| `account`       | `getUserProfile()`                                                           | `getUserInfo()`                                                                            |
| `account`       | `getAccessToken()`                                                           | `getAccessToken()`                                                                         |
| `account`       | `getIDTokenInfo(idToken, isOverseas)`                                        | `getIDTokenInfo(String, boolean)`                                                          |
| `account`       | `getAdultStatus()`                                                           | `isAdult()`                                                                                |
| `account`       | `getAuthorizedScopes()` / `requestAuthScopes()`                              | `getAuthorizedScopes()` / `requestAuthScopes(List<String>)`                                |
| `account`       | `sendAuthScopesRequest()` / `cancelAuthorization()`                          | `sendAuthScopesRequest(AuthScopeRequest)` / `cancelAuthorization()`                        |
| `iap`           | `getProducts(skus)`                                                          | `IapClient.getProductList(List<String>, String)`, every page                               |
| `iap`           | `getPurchaseHistory()`                                                       | `getPurchasedProductList(String)`, every page                                              |
| `iap`           | `purchase(sku)`                                                              | `getProductList`, then `purchaseProduct(Product, Map)`                                     |
| `iap`           | `consumePurchase(sku)`                                                       | `consumeProduct(String)`                                                                   |
| `iap`           | `isProductPurchased(sku)`                                                    | `queryProductPurchaseStatus(String)`                                                       |
| `subscription`  | `getSubscriptionProducts(skus)`                                              | `getProductList`, every page, keeping `isContinuous`                                       |
| `subscription`  | `getSubscriptions()`                                                         | `getPurchasedProductList`, every page, then `queryProductSubscriptionStatus` per SKU       |
| `subscription`  | `getSubscriptionEntitlement(sku)`                                            | `queryProductSubscriptionStatus(String)`                                                   |
| `subscription`  | `subscribe({ sku })`                                                         | `getProductList`, then `purchaseProduct(Product, Map)`                                     |
| `achievements`  | `getAllAchievements()` / `getUnlockedAchievements()`                         | `IArchievementClient.getAllDefinitions(int, int)` + `getAllProgress(int, int)`, every page |
| `achievements`  | `getAchievementProgress(apiNames)`                                           | `getDefinitionsByName(String[])` + `getProgressByName(String[])`                           |
| `achievements`  | `unlockAchievement()` / `addAchievementCount()` / `addAchievementBitfield()` | `unlock` / `addCount` / `addFields`, then a read-back                                      |
| `achievements`  | `addAchievementUnlockedListener()`                                           | None. Fires for unlocks made through this bridge                                           |
| `leaderboards`  | `getAllLeaderboards()`                                                       | `ILeaderboardClient.getLeaderboardArray(String)`                                           |
| `leaderboards`  | `getEntries()` / `getEntriesByIds()` / `getEntriesAfterRank()`               | `getEntries` / `getEntriesByIds` / `getEntriesAfterRank`                                   |
| `leaderboards`  | `writeScore()`                                                               | `writeEntry` or `writeEntryWithSupplementaryMetric`                                        |
| `social`        | `getCurrentUser()`                                                           | `IFriendClient.loadAccountInfo(List<String>)`                                              |
| `social`        | `getFriendList()` / `getNextFriendList(cursor)`                              | `getFriends()` / `getNextFriendList(NextInfo)`                                             |
| `social`        | `getFriendshipStatus(userId)`                                                | `getFriends()` and `getNextFriendList()` to the last page                                  |
| `social`        | `sendFriendRequest(userId)`                                                  | `launchFriendRequestFlow(String)`                                                          |
| `social`        | `setPresence()` / `clearPresence()`                                          | `ISocialClient.setPresence(PresenceOptions)` / `clearPresence()`                           |
| `social`        | `getInvitableUsers()` / `getNextInvitableUsers(cursor)`                      | `getInvitableUsers(InviteOptions)` / `getNextInvitableUsersList(NextInfo)`                 |
| `social`        | `sendInvites()`                                                              | `sendInvites(List<String>, String)`                                                        |
| `social`        | `getSentInvites()` / `getNextSentInvites(cursor)`                            | `getSentInvites()` / `getNextSentInvitesListPage(NextInfo)`                                |
| `social`        | `getDestinations()` / `getNextDestinations(cursor)`                          | `getDestinations()` / `getNextDestinationListPage(NextInfo)`                               |
| `social`        | `launchPresenceInvitePanel()`                                                | `launchPresenceInvitePanel()`                                                              |
| `social`        | `launchInviteUserJoinRoomFlow()` / `launchInviteUserJoinChallengeFlow()`     | `launchInviteUserJoinRoomFlow(String)` / `launchInviteUserJoinChallengeFlow(String)`       |
| `social`        | `launchApp()` / `launchStore()`                                              | `launchApp` or `launchAppByAppId`, `launchStore()`                                         |
| `social`        | `shareVideo()` / `shareImages()`                                             | `shareVideo(String, String)` / `shareImages(List<String>)`                                 |
| `social`        | `getLaunchDetails()` / `addLaunchDetailsListener()`                          | `getLaunchDetails()` / `setLaunchIntentChangeCallback`                                     |
| `rooms`         | `getFriendsAndRooms()` / `getNextFriendsAndRooms(cursor)`                    | `IFriendClient.getFriendsAndRooms()` / `getNextFriendsAndRooms(NextInfo)`                  |
| `rooms`         | `getRoomInfo(roomId)`                                                        | The two calls above, page by page, until the room id matches                               |
| `notifications` | `registerForPushNotifications()`                                             | `IPPSPushClient.register(String, IRegisterPPSPushCallback)`                                |
| `notifications` | `unregisterForPushNotifications()`                                           | `unRegister(IUnregisterPPSPushCallback)`                                                   |
| `notifications` | `addPushMessageListener()` / `addPushRevocationListener()`                   | `setPushMsgReceiver(IPPSPushMsgReceiver)`                                                  |

Each package README has the result type next to every row.

## Values passed through unconverted

PPS documents no unit or meaning for these, so the bridge returns what it gets:

- `iap`: `grantTime`, `expirationTime`. `subscription`: `startTime`, `endTime`,
  `nextPeriod`, and the integer `periodType` on a product.
- `rooms`: `RoomInfo.type` and `joinPolicy` are integers with no enum in the
  artifact. `social`: `SocialUser.presenceStatus` likewise.
- The booleans that `setPresence`, `clearPresence`, `sendFriendRequest`,
  `writeScore` and the `launch…Flow` calls resolve are the SDK's own.

One conversion is a heuristic: `achievements` and `leaderboards` report
`unlockedAtMs` / `updatedAtMs` in milliseconds and treat an SDK value below
1e12 as seconds. A zero is reported as absent.

## PPS calls with no export

| Artifact | Call                                                        | Notes                                              |
| -------- | ----------------------------------------------------------- | -------------------------------------------------- |
| `iap`    | `purchaseProduct(Product, Map, IapDialogLifecycleListener)` | The two-argument overload is the one wired         |
| `push`   | `register(String, String, IRegisterPPSPushCallback)`        | `@Deprecated` in 1.1.3; it discards the app secret |

## Services with no package

| Artifact                       | Entry point                                                                     | Notes                                                                                                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `platform-service-entitlement` | `PicoEntitlementClient.getEntitlementClient` → `entitlementCheck(boolean)`      | DRM / ownership verification. `expo-pico-core` already has an `entitlementCheck` config plugin option, so the plugin knows about it while no package implements it. |
| `platform-service-compliance`  | `PicoComplianceClient.getComplianceClient` → `detectSensitive(int, String)`     | Content moderation for UGC.                                                                                                                                         |
| `platform-service-sport`       | `PicoSportClient.getSportClient` → `getUserInfo / getDailySummary / getSummary` | Fitness data.                                                                                                                                                       |
| `platform-service-speech`      | `PicoSpeechClient.getSportClient` → ASR engine                                  | On-device speech recognition. Note the misnamed getter.                                                                                                             |

Name one of these in `platformService.services` to put it on the classpath
(see [PPS-ARTIFACTS.md](./PPS-ARTIFACTS.md)).

## No artifact at all

PICO publishes no Maven artifact and no Kotlin client for room mutations,
matchmaking, RTC or player cloud storage. No package wraps them.
`@expo-pico/app-kit` covers voice on Fishjam and device-local storage on MMKV.

## Shapes the bridge has to adapt

- `purchaseProduct` takes a `Product` message, so `purchase(sku)` and
  `subscribe({ sku })` look the SKU up with `getProductList` first.
- Friend, invite, destination and room lists page with
  `NextInfo(hasNext, nextId, bodyParams)`. The TypeScript cursor is
  `{ nextId: string; bodyParams: string }`, present only when `hasNext` is true,
  and goes to a separate `getNext…` function. `nextId` is a `long`, so it
  travels as a decimal string.
- Product and purchase lists page with `hasMore` and a `bodyParams` string. The
  bridge reads every page and returns one array.
- `consumeProduct(String)` takes a SKU. `IapClientImpl` builds the same
  `CommonProductRequest` for it as for `queryProductPurchaseStatus`.
