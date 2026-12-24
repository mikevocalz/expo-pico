# expo-pico-social

[![live](https://img.shields.io/badge/PPS_1.x-live-1F6F3F?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

PICO platform social APIs for Expo apps. Friends, presence, invites, and launch details on PICO OS 6 devices.

> Part of the [`expo-pico`](https://github.com/mikevocalz/expo-pico) package family.

## Installation

```sh
yarn add "github:mikevocalz/expo-pico#release/core" "github:mikevocalz/expo-pico#release/platform-service-common" "github:mikevocalz/expo-pico#release/social" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

Add to `app.config.ts` after `expo-pico-core`:

```ts
plugins: [
  ['@expo-pico/core', { ... }],
  '@expo-pico/social',
]
```

## Requires a signed-in PICO account

`@expo-pico/account` is a runtime prerequisite for this package — friends and presence are per-account. It is
**not** a code-level import, so nothing here fails to compile without it; calls
simply return no data or `SERVICE_UNAVAILABLE` until a PICO account is connected.

```bash
yarn add "github:mikevocalz/expo-pico#release/core" "github:mikevocalz/expo-pico#release/platform-service-common" "github:mikevocalz/expo-pico#release/account" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

```ts
import { login, isAccountAvailable } from '@expo-pico/account';

if (isAccountAvailable()) {
  await login(); // connect the PICO account before calling into this package
}
```

## Status

- Maturity: alpha
- PICO Platform Service SDK (PPS) linkage: live on `picoDebug` builds. `PicoSocialClient` (plus the friend client) from `com.pico.pps:platform-service-social:1.1.2` and `…:friend:1.1.2` is pulled automatically from the public Bytedance Maven repo by `expo-pico-core`'s plugin, so no AAR drop is needed. Bridge methods only return `SERVICE_UNAVAILABLE` on the `mobile` flavor, on non-PICO hardware, or if Gradle was offline at prebuild time.
- Platform: Android only.
- Runtime target: PICO OS 6 (PICO 4, 4 Ultra, Swan), New Architecture.

## Runtime diagnostics

To check whether the `social` SDK surface is live at runtime:

```ts
import { getPlatformSdkProbe, isPlatformSdkPresent } from '@expo-pico/core';

if (isPlatformSdkPresent()) {
  const probe = await getPlatformSdkProbe();
  console.log('social SDK live:', probe.social);
}
```

Or run `npx expo-pico-doctor --fail-on-warning` before prebuild to catch misconfigs early.

### Configure for Android

Add `expo-pico-core` and `expo-pico-social` to your `app.config.ts` plugins array. `expo-pico-core` must appear first. The social plugin injects the `com.picovr.platform.permission.SOCIAL` permission:

```ts
export default {
  plugins: [
    ['@expo-pico/core', { picoAppId: 'your-pico-app-id', buildVariant: 'pico' }],
    '@expo-pico/social',
  ],
};
```

Then run:

```
npx expo prebuild --clean
```

## Usage

```ts
import {
  isSocialAvailable,
  getCurrentUser,
  getFriendList,
  getNextFriendList,
  sendFriendRequest,
  setPresence,
  sendInvites,
  getLaunchDetails,
  addLaunchDetailsListener,
} from '@expo-pico/social';

if (isSocialAvailable()) {
  const me = await getCurrentUser();
  console.log('Signed in as:', me.displayName ?? me.userId);

  // Read every page of the friend list.
  let page = await getFriendList();
  const friends = [...page.friends];
  while (page.nextCursor) {
    page = await getNextFriendList(page.nextCursor);
    friends.push(...page.friends);
  }

  // Opens the system friend-request flow. `opened` is the boolean PPS returns.
  const opened = await sendFriendRequest('user-id-123');

  await setPresence({
    isJoinable: true,
    destinationApiName: 'lobby_main',
    lobbySessionId: 'lobby-42',
    extra: 'In a match',
  });

  const sent = await sendInvites({ destinationApiName: 'lobby_main', userIds: ['user-id-123'] });

  // An accepted invite reaches the app as a launch.
  const launch = getLaunchDetails();
  if (launch.launchType === 'invite') joinDestination(launch.destinationApiName);

  // Invites accepted while the app is already running
  const launchSub = addLaunchDetailsListener((details) => {
    if (details.launchType === 'invite') joinDestination(details.destinationApiName);
  });
  // Later: launchSub.remove();
}
```

## API

Every method calls the PPS method named beside it and returns what that call
returned. The signatures were read with `javap` from
`platform-service-social` and `platform-service-friend` 1.1.2.

| Function                                         | PPS call                                                                     | Resolves with                                   |
| ------------------------------------------------ | ---------------------------------------------------------------------------- | ----------------------------------------------- |
| `isSocialAvailable()`                            | `PicoSocialClient.getSocialClient`, `PicoFriendClient.getFriendClient`       | `true` when both clients load                   |
| `getSocialSdkVersion()`                          | none                                                                         | The pinned artifact version, or `'unavailable'` |
| `getCurrentUser()`                               | `IFriendClient.loadAccountInfo(emptyList())`                                 | `SocialUser`                                    |
| `getFriendList()`                                | `IFriendClient.getFriends()`                                                 | `FriendListResult`                              |
| `getNextFriendList(cursor)`                      | `IFriendClient.getNextFriendList(NextInfo)`                                  | `FriendListResult`                              |
| `getFriendshipStatus(userId)`                    | `getFriends()` then `getNextFriendList()` until the last page                | `'friends'` or `'not-friends'`                  |
| `sendFriendRequest(userId)`                      | `IFriendClient.launchFriendRequestFlow(String)`                              | `boolean`                                       |
| `setPresence(options)`                           | `ISocialClient.setPresence(PresenceOptions)`                                 | `boolean`                                       |
| `clearPresence()`                                | `ISocialClient.clearPresence()`                                              | `boolean`                                       |
| `getInvitableUsers(suggestedUserIds?)`           | `ISocialClient.getInvitableUsers(InviteOptions)`                             | `InvitableUsersResult`                          |
| `getNextInvitableUsers(cursor)`                  | `ISocialClient.getNextInvitableUsersList(NextInfo)`                          | `InvitableUsersResult`                          |
| `sendInvites(options)`                           | `ISocialClient.sendInvites(List<String>, String)`                            | `SentInvite[]`                                  |
| `getSentInvites()`                               | `ISocialClient.getSentInvites()`                                             | `SentInviteListResult`                          |
| `getNextSentInvites(cursor)`                     | `ISocialClient.getNextSentInvitesListPage(NextInfo)`                         | `SentInviteListResult`                          |
| `getDestinations()`                              | `ISocialClient.getDestinations()`                                            | `DestinationListResult`                         |
| `getNextDestinations(cursor)`                    | `ISocialClient.getNextDestinationListPage(NextInfo)`                         | `DestinationListResult`                         |
| `launchPresenceInvitePanel()`                    | `ISocialClient.launchPresenceInvitePanel()`                                  | `boolean`                                       |
| `launchInviteUserJoinRoomFlow(roomId)`           | `ISocialClient.launchInviteUserJoinRoomFlow(String)`                         | `boolean`                                       |
| `launchInviteUserJoinChallengeFlow(challengeId)` | `ISocialClient.launchInviteUserJoinChallengeFlow(String)`                    | `boolean`                                       |
| `launchApp(options)`                             | `ISocialClient.launchAppByAppId` when `targetAppId` is set, else `launchApp` | `string`                                        |
| `launchStore()`                                  | `ISocialClient.launchStore()`                                                | `string`                                        |
| `shareVideo(videoPath, description)`             | `ISocialClient.shareVideo(String, String)`                                   | `boolean`                                       |
| `shareImages(imagePaths)`                        | `ISocialClient.shareImages(List<String>)`                                    | `boolean`                                       |
| `getLaunchDetails()`                             | `ISocialClient.getLaunchDetails()`. Synchronous                              | `PicoLaunchDetails`                             |
| `addLaunchDetailsListener(cb)`                   | `ISocialClient.setLaunchIntentChangeCallback`                                | `Subscription`                                  |

### Paging

Friends, invitable users, sent invites and destinations are paged. The first
call returns a page with `nextCursor` when PPS reports another page. Pass that
cursor, unchanged, to the matching `getNext…` function. PPS chooses the page
size; no call takes one.

The cursor is `{ nextId: string; bodyParams: string }`, the two fields of the
PPS `NextInfo` that the next request reads. `nextId` is a 64-bit integer and
travels as a decimal string.

### Result types

- `SocialUser`: `userId`, and where PPS sent them `displayName`, `avatarUrl`,
  `presenceStatus`, `isJoinable`, `presenceDestinationApiName`,
  `presenceLobbySessionId`, `presenceMatchSessionId`, `presenceExtra`,
  `presenceDeepLinkMessage`, `presencePackage`. `presenceStatus` is the integer
  PPS sends. The artifact has no enum for it.
- `SentInvite`: `id`, `isActive`, `lobbySessionId`, `matchSessionId`,
  `destination`, `recipient`, all optional. These are the six fields of the PPS
  `SentInviteInfo`. It has no sent or expiry time.
- `PicoDestination`: `apiName`, and where PPS sent them `displayName` and
  `deepLinkMessage`.
- `PresenceOptions`: `isJoinable`, and optionally `destinationApiName`,
  `lobbySessionId`, `matchSessionId`, `extra`. These are the five fields of the
  PPS `PresenceOptions`. A field you leave out is not sent.

All exported types: `SocialUser`, `FriendshipStatus`, `SocialPageCursor`,
`FriendListResult`, `InvitableUsersResult`, `SentInvite`,
`SentInviteListResult`, `InviteOptions`, `PresenceOptions`, `PicoDestination`,
`DestinationListResult`, `PicoLaunchType`, `PicoLaunchResult`,
`PicoLaunchDetails` and `LaunchAppOptions`.

## Events

PPS 1.x has one push mechanism on the social side:
`ISocialClient.setLaunchIntentChangeCallback`. `addLaunchDetailsListener()` is
wired to it. The native module calls `PicoSocialClient.init(activity)` so PPS
sees the launch intent, and forwards intents from `onNewIntent` to PPS, which
fires the callback when the intent carries PICO launch keys.

`PicoSocialClient` and `PicoFriendClient` have no listener or callback for
friend presence, incoming friend requests or received invites, so this package
exports no listener for them.

- Presence: call `getFriendList()` when you need current state.
- Invites: an accepted invite launches (or re-launches) the app. Read
  `getLaunchDetails()` and `addLaunchDetailsListener()` for
  `launchType === 'invite'`.

## Friend management

`IFriendClient` can list friends and open the system friend-request flow.
It has no call to list pending requests, accept or decline a request, remove a
friend, or block or unblock a user, so this package exports none. The user does
those in the PICO system UI. `sendFriendRequest(userId)` opens the system flow
for one user.

`sendFriendRequest(userId)` resolves with the boolean
`launchFriendRequestFlow` returns once the flow is on screen. PPS does not
report whether the user went on to send the request.

`getFriendshipStatus(userId)` returns `'friends'` or `'not-friends'`. It reads
the whole friend list, one request per page. PPS reports no pending or blocked
state.

## Removed in 3.0

3.0 is the pending major version; see [Migrating to 3.0](../../docs/MIGRATING-TO-3.0.md).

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

## Native artifacts

This package needs `com.pico.pps:platform-service-social`, `com.pico.pps:platform-service-friend` on the Android classpath.

**It does not declare them.** `@expo-pico/core` declares every
`com.pico.pps` coordinate once, in the app module, and this package
reaches them through `implementation project(':expo-pico-core')`. So
installing it next to other `@expo-pico/*` packages never produces a
second declaration of the same artifact.

`platform-service-friend` is shared with `@expo-pico/rooms`. Installing both emits one line, not two.

See [docs/PPS-ARTIFACTS.md](https://github.com/mikevocalz/expo-pico/blob/main/docs/PPS-ARTIFACTS.md)
for the full artifact list and the two cases that can still duplicate
(a vendored AAR shadowing the Maven copy, and version skew).

## Limitations

- Android only (PICO is an Android platform)
- New Architecture only (`newArchEnabled: true` required)
- Requires `expo-pico-core` as a peer dependency
- The PPS Maven dependencies resolve on `picoDebug` builds; no AAR drop is required.
- PPS has no call to list pending friend requests, accept or decline one,
  remove a friend, or block or unblock a user. The user does those in the PICO
  system UI.
- PPS pushes no friend presence, friend request or received invite events.
  `addLaunchDetailsListener()` is the only listener.
- `sendInvites()` sends user ids and a destination api name. PPS takes no
  custom payload on an invite; put session data on presence (`extra`,
  `lobbySessionId`, `matchSessionId`).
- A user or destination PPS returns without an id is left out of the result,
  because nothing else identifies it.
- `IFriendClient.loadAccountInfo`, which backs `getCurrentUser()`, is marked
  `@Deprecated("Legacy")` in the 1.1.2 artifact with no replacement named.
- Not run on a headset.

## Links

- Top-level [README](https://github.com/mikevocalz/expo-pico#readme)

## License

MIT
