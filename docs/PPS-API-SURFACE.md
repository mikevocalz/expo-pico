# PPS 1.x: the real API surface

The public signatures of the PICO Platform Service SDK that the `@expo-pico/*` packages call, read from the published artifacts with `javap`.

Extracted from the published artifacts on the public Volcengine Maven
(`https://artifact.bytedance.com/repository/Volcengine/`), the same repo
`withPicoGradle` already registers. Signatures below are `javap` output from
`com.pico.pps:platform-service-*:1.0.0` and `com.pico.pps:pps_sdk_base:1.0.0`,
not from documentation or inference.

They still hold for the versions pinned now (services at 1.1.2, `push` at
1.1.3, `pps_sdk_base` at 1.1.3). Diffing `javap -public` between 1.0.0 and
those versions shows no removed or changed member in any service this repo
wraps. The additions:

- `auth`: `ISignInClient.getIDTokenInfo(String, boolean)` returning
  `Task<TokenInfoResponse>`, `SignInApiAvailableChecker.isGetIDTokenInfoAvailable()`,
  and the `com.pico.pps.sdk.auth.idtoken` package.
- `iap`: a `purchaseProduct(Product, Map<String, String>, IapDialogLifecycleListener)`
  overload, plus `IapDialogLifecycleListener` and `IapDialogLifecycleEvent`.
- `push`: an `IPPSPushClient.register(String, IRegisterPPSPushCallback)`
  overload, which `registerForPushNotifications()` calls. The three-argument
  `register` is still there, now `@Deprecated`.
- `pps_sdk_base`: `LoaderManager` lost only synthetic `access$` accessors and
  gained an `ILoaderBridge` setter; `NativeHttpClient` is new.

`achievement`, `friend`, `leaderboard` and `social` are identical. Of the
additions, the `push` overload and `getIDTokenInfo` are wired; the
`purchaseProduct` overload with a dialog listener is not.

Reproduce with:

```bash
curl -O "https://artifact.bytedance.com/repository/Volcengine/com/pico/pps/platform-service-auth/1.0.0/platform-service-auth-1.0.0.aar"
unzip -o platform-service-auth-1.0.0.aar && mkdir cls && (cd cls && unzip -o ../classes.jar)
javap -classpath cls com.pico.pps.sdk.auth.ISignInClient
```

## The async primitive

Service calls return `Task<T>`, except in `push` and `speech`, which use plain
callbacks and return values (see below). `Task` is listener-based:

```java
public final class com.pico.pps.sdk.base.Task<Result> {
    public final Task<Result> addOnSuccessListener(OnSuccessListener<Result>);
    public final Task<Result> addOnFailureListener(OnFailureListener);
    public final Task<Result> addOnCancelListener(OnCancelListener);
    public final void cancel();
    public final void runTask(io.reactivex.Maybe<MatrixResult<Result>>);
}
```

Consequences for every Kotlin HybridObject:

- Each call wires three listeners. Each package that calls a `Task`-returning
  service has a suspend `Task<T>.await()` adapter (`Task+await.kt`) that does this, called from
  `Promise.async`. Cancel is a distinct outcome from failure and needs its own
  mapping: the bridge rejects with a
  `CANCELLED:` message (`PURCHASE_CANCELLED:` for `purchaseProduct`), which JS
  reports as `PicoErrorCode.CANCELLED` or `PURCHASE_CANCELLED`.
- `runTask` takes an RxJava `Maybe`, so RxJava is on the classpath whether
  or not the app wants it.
- Payloads are Square Wire protobuf messages (`extends com.squareup.wire.Message`),
  so responses are read via generated fields, e.g.
  `GetCurrentOpenUserInfoResponse.loginUser` → `OpenUserInfo`.
- Friend, social and room lists page with a cursor object:
  `NextInfo(hasNext: Boolean, nextId: Long, bodyParams: String)`, consumed by
  `getNext…(NextInfo)` methods. IAP lists page differently: the response has
  `hasMore` and a `bodyParams` string that goes back into the same call.

## Per-service surfaces

### auth: `PicoSignInClient.getSignInClient(Context)` → `ISignInClient`

```java
Task<SignInResponse>                    signIn(SignInRequest)
Task<TokenInfoResponse>                 getIDTokenInfo(String idToken, boolean isOverSea)   // 1.1.2
Task<Unit>                              signOut()
Task<GetCurrentOpenUserInfoResponse>    getUserInfo()
Task<GetAccessTokenResponse>            getAccessToken()
Task<AuthScopeResponse>                 sendAuthScopesRequest(AuthScopeRequest)
Task<OAuthByScopesResponse>             requestAuthScopes(List<String>)
Task<GetAuthorizedScopesResponse>       getAuthorizedScopes()
Task<Unit>                              cancelAuthorization()
Task<IsAdultResponse>                   isAdult()
```

Sign-in takes a scope list:
`SignInRequest(List<String> scopeList, AUTH_TYPE authType)`. There is no account-link call.

`getIDTokenInfo` posts the token to PICO's `token_info` endpoint; `isOverSea`
picks the host (`platform-us.picovr.com` when true, `platform-cn.picovr.com`
when false). `TokenInfoData` carries `alg`, `kid`, `iss`, `aud`, `azp`,
`nonce`, `acr`, `exp`, `iat`, `authTime`, `sub`, `nickname`, `picture`.

### iap: `PicoIapClient.getIapClient(Context)` → `IapClient`

```java
Task<GetProductListResponse>              getProductList(List<String>, String)
Task<PurchaseProductResponse>             purchaseProduct(Product, Map<String,String>)
Task<QueryProductPurchaseStatusResponse>  queryProductPurchaseStatus(String)
Task<GetPurchasedProductListResponse>     getPurchasedProductList(String)
Task<ConsumeProductResponse>              consumeProduct(String)
Task<QueryProductSubscriptionStatusResponse> queryProductSubscriptionStatus(String)
```

There is no cancel-subscription call. `consumeProduct` takes a SKU and
`ConsumeProductResponse` has no fields. `PurchasedProduct` has no consumed flag
and no purchase token.

`QueryProductSubscriptionStatusResponse` has `sku`, `startTime`, `endTime`,
`outerID`, `periodType`, `status`, `cancelReason`, `IsFreeTrial` (capital `I`)
and `nextPeriod`. Its enums:

- `SubscriptionStatus`: `DEFAULT`, `VALID`, `INVALID`, `GracePeriod`, `PAUSE`,
  `EXPIRED`, `CANCEL`.
- `PeriodType`: `INVALID`, `NONE`, `HOUR`, `DAY`, `WEEK`, `MONTH`, `QUARTER`,
  `YEAR`.
- `SubscriptionCancelReason`: `DEFAULT`, `USER_CANCELS_EXPIRATION`,
  `DEDUCTIONFAILED_EXPIRED`, `NO_MAIN_APPLICATION_INTEREST`.

### achievement: `AchievementClient.getArchievementClient(Context)` → `IArchievementClient`

Note `AchievementClient.init(Context)` exists and is separate from the getter.

```java
Task<AchievementUpdate>          unlock(String, byte[])
Task<AchievementUpdate>          addCount(String, long, byte[])
Task<AchievementUpdate>          addFields(String, String, byte[])
Task<AchievementDefinitionList>  getAllDefinitions(int, int)
Task<AchievementDefinitionList>  getDefinitionsByName(String[])
Task<AchievementProgressList>    getProgressByName(String[])
Task<AchievementProgressList>    getAllProgress(int, int)
```

`AchievementUpdate` has `justUnlocked` and `name` only, so a write is followed
by a read-back for counters. There is no unlock callback.

### leaderboard: `LeaderboardClient.getLeaderboardClient(Context)` → `ILeaderboardClient`

```java
Task<LeaderboardArray>       getLeaderboardArray(String)
Task<LeaderboardEntryArray>  getEntries(String, int, int, int, int)
Task<LeaderboardEntryArray>  getEntriesByIds(String, int, int, int, List<String>)
Task<LeaderboardEntryArray>  getEntriesAfterRank(String, int, int, long)
Task<Boolean>                writeEntry(String, long, byte[], boolean)
Task<Boolean>                writeEntryWithSupplementaryMetric(String, long, long, byte[], boolean)
```

`getEntriesByIds` takes `(name, pageSize, pageIdx, startAt, userIds)`.
`Leaderboard` has `apiName`, `id` and three destination fields: no sort order
and no title. `LeaderboardEntry` has no field that marks the viewer. Filters
are `FilterNone`, `FilterFriends` and `FilterUserIds`.

### friend: `PicoFriendClient.getFriendClient(Context)` → `IFriendClient`

```java
Task<GetFriendsResponse>            getFriends()
Task<GetFriendsResponse>            getNextFriendList(NextInfo)
Task<Boolean>                       launchFriendRequestFlow(String)
Task<List<OpenUserInfo>>            loadAccountInfo(List<String>)
Task<LoadFriendsAndRoomsResponse>   getFriendsAndRooms()
Task<LoadFriendsAndRoomsResponse>   getNextFriendsAndRooms(NextInfo)
```

No accept / decline / remove / block / unblock and no pending-request list, so
`@expo-pico/social` exports none. The user does these in the PICO system UI.

`RoomInfo` has `id`, `applicationId`, `type`, `maxUser`, `description`,
`isLocked`, `joinPolicy` and `name`.

### social: `PicoSocialClient.getSocialClient(Context)` → `ISocialClient`

`PicoSocialClient.init(Activity)` takes an `Activity`, not a `Context`.

```java
Task<Boolean>                    setPresence(PresenceOptions) / clearPresence()
Task<InvitableUsersListResult>   getInvitableUsers(InviteOptions) / getNextInvitableUsersList(NextInfo)
Task<Boolean>                    launchPresenceInvitePanel()
Task<Boolean>                    launchInviteUserJoinRoomFlow(String)
Task<Boolean>                    launchInviteUserJoinChallengeFlow(String)
Task<List<SentInviteInfo>>       sendInvites(List<String>, String)
Task<InvitedInfoListResult>      getSentInvites() / getNextSentInvitesListPage(NextInfo)
Task<DestinationsListResult>     getDestinations() / getNextDestinationListPage(NextInfo)
Task<String>                     launchApp(LaunchAppOptions) / launchAppByAppId(LaunchAppOptions) / launchStore()
LaunchDetails                    getLaunchDetails()            // synchronous
void                             setLaunchIntentChangeCallback(ILaunchIntentChangeCallback)
Task<Boolean>                    shareVideo(String, String) / shareImages(List<String>)
```

The only callback is `setLaunchIntentChangeCallback`: PPS pushes no presence,
friend-request or invite events. `PresenceOptions` has `destinationApiName`,
`isJoinable`, `lobbySessionId`, `matchSessionID` and `extra`. `SentInviteInfo`
has `id`, `is_active`, `lobby_session_id`, `match_session_id`, `destination`
and `recipient`, and no timestamps.

### push: `PPSPushClient.getClientImpl(Context)` → `IPPSPushClient`

Not `Task`-based; plain callbacks.

```java
void register(String appId, IRegisterPPSPushCallback)                  // 1.1.3
void register(String appId, String appSec, IRegisterPPSPushCallback)   // @Deprecated in 1.1.3
void unRegister(IUnregisterPPSPushCallback)
void setPushMsgReceiver(IPPSPushMsgReceiver)
void removePushMsgReceiver()
```

Parameter names are from the `LocalVariableTable` of `PPSPushClientImpl` in
`platform-service-push:1.1.3`. There is no FCM token parameter. In that class
the three-argument overload null-checks `appSec`, discards it and calls
`register(appId, callback)`, which answers an empty `appId` with
`callback.onFailed("101", "appId is empty!")`. The push client does not read
the app ID from the manifest, so `HybridPicoNotifications` reads `pvr.app.id`
itself and passes it in. With no such meta-data the call rejects with
`PICO_APP_ID_MISSING` (`PicoErrorCode.INITIALIZATION_FAILED`).

This is from bytecode. Registration and token delivery have not been run on a
headset.

### entitlement: `PicoEntitlementClient.getEntitlementClient(Context)`

```java
Task<EntitlementCheckResponse> entitlementCheck(boolean)
```

### compliance: `PicoComplianceClient.getComplianceClient(Context)`

```java
Task<ComplianceResponse> detectSensitive(int, String)
```

### sport: `PicoSportClient.getSportClient(Context)`

```java
Task<SportGetUserInfoResponse>      getUserInfo()
Task<SportGetDailySummaryResponse>  getDailySummary(Long, Long)
Task<SportGetSummaryResponse>       getSummary(Long, Long)
```

### speech: `PicoSpeechClient.getSportClient(Context)` → `ISpeechClient`

The getter is named `getSportClient`, a copy-paste bug in PICO's own
SDK. Any reflection lookup must use that name, not `getSpeechClient`.

```java
void initAsrEngine(Application)
int  startAsr(boolean, int, boolean)
int  stopAsr()
int  unInitAsrEngine()
void setAsrResultCallback(SpeechListener)
```

## Services with no artifact

There is no `platform-service-rtc`, `-room`, or `-storage` on the repo, and no
matchmaking client. No package wraps them. Rooms are reachable only as
read-only data through `friend.getFriendsAndRooms()`, which is what
`@expo-pico/rooms` exposes.
