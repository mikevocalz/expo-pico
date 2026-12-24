---
'@expo-pico/account': major
'@expo-pico/subscription': major
'@expo-pico/social': major
'@expo-pico/rooms': major
'@expo-pico/app-kit': major
'@expo-pico/platform-service-common': major
'@expo-pico/core': patch
---

Every export with no PICO Platform Service call behind it is gone. Each one either returned a constant, rejected on every call, or was a listener that never fired. Signatures were checked with `javap` against the pinned `com.pico.pps` 1.1.2 artifacts. Not run on a headset.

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
