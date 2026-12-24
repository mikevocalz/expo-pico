---
'@expo-pico/account': major
'@expo-pico/iap': major
'@expo-pico/subscription': major
'@expo-pico/social': major
'@expo-pico/leaderboards': major
'@expo-pico/achievements': major
---

Every result now carries only what the PICO Platform Service call returned. Fields that were defaulted, inferred or duplicated are gone or optional, list calls read every page, and five PPS calls gain an export. Field lists and enum members were read with `javap` from the pinned `com.pico.pps` 1.1.2 artifacts. Not run on a headset.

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
