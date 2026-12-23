# expo-pico-social

[![partial](https://img.shields.io/badge/PPS_1.x-partial-946200?style=flat-square)](../../README.md#packages)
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
  sendFriendRequest,
  setPresence,
  sendInvites,
  getLaunchDetails,
  addLaunchDetailsListener,
} from '@expo-pico/social';

if (isSocialAvailable()) {
  // Get current user profile
  const me = await getCurrentUser();
  console.log('Logged in as:', me.displayName);

  // Paginate friends list
  const { friends, nextPageToken } = await getFriendList(20);

  // Send a friend request
  await sendFriendRequest('user-id-123');

  // Update presence
  await setPresence({ status: 'online', richText: 'In a match', destinationApiName: 'lobby_main' });

  // Invite friends to a destination
  await sendInvites({ destinationApiName: 'lobby_main', userIds: ['user-id-123'] });

  // An accepted invite reaches the app as a launch, not as an event.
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

| Function                               | Description                                                |
| -------------------------------------- | ---------------------------------------------------------- |
| `isSocialAvailable()`                  | Returns `true` on a PICO build with the Social SDK linked  |
| `getSocialSdkVersion()`                | Returns the PICO Platform SDK version string               |
| `getCurrentUser()`                     | Returns the authenticated user's `SocialUser` profile      |
| `getFriendList(pageSize?, pageToken?)` | Returns a paginated `FriendListResult`                     |
| `getFriendshipStatus(userId)`          | Returns the `FriendshipStatus` with a given user           |
| `sendFriendRequest(userId)`            | Sends a friend request; returns the `FriendRequest` record |
| `acceptFriendRequest(requestId)`       | Accepts an incoming friend request                         |
| `declineFriendRequest(requestId)`      | Declines an incoming friend request                        |
| `removeFriend(userId)`                 | Removes a friend                                           |
| `blockUser(userId)`                    | Blocks a user                                              |
| `unblockUser(userId)`                  | Unblocks a user                                            |
| `setPresence(options)`                 | Updates the current user's presence status                 |
| `clearPresence()`                      | Clears the current user's presence                         |
| `sendInvites(options)`                 | Sends invites to a destination; returns `SentInvite[]`     |
| `getPendingFriendRequests()`           | Returns all pending incoming `FriendRequest[]`             |
| `getLaunchDetails()`                   | Why the app was launched (invite, deep link, normal). Sync |
| `addLaunchDetailsListener(cb)`         | Fires when a new launch intent arrives while running       |
| `addFriendPresenceChangedListener(cb)` | Not in PPS 1.x. Warns `NOT_IN_PPS_1_0`, never fires        |
| `addFriendRequestReceivedListener(cb)` | Not in PPS 1.x. Warns `NOT_IN_PPS_1_0`, never fires        |
| `addInviteReceivedListener(cb)`        | Not in PPS 1.x. Warns `NOT_IN_PPS_1_0`, never fires        |

## Events

PPS 1.x has one push mechanism on the social side:
`ISocialClient.setLaunchIntentChangeCallback`. `addLaunchDetailsListener()` is
wired to it. The native module calls `PicoSocialClient.init(activity)` so PPS
sees the launch intent, and forwards intents from `onNewIntent` to PPS, which
fires the callback when the intent carries PICO launch keys.

`PicoSocialClient` and `PicoFriendClient` have no listener or callback for
friend presence, incoming friend requests or received invites. The three
matching listeners stay exported so existing code compiles, but each logs one
`NOT_IN_PPS_1_0` warning and returns a subscription that never fires.

- Presence: call `getFriendList()` when you need current state.
- Friend requests: PPS 1.x has no API for incoming requests at all.
- Invites: an accepted invite launches (or re-launches) the app. Read
  `getLaunchDetails()` and `addLaunchDetailsListener()` for
  `launchType === 'invite'`.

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
- Some bridge methods may surface `NOT_IMPLEMENTED` until the corresponding PPS endpoint ships in a future PPS release. The PPS Maven deps themselves resolve automatically on `picoDebug` builds; no AAR drop is required.

## Links

- Top-level [README](https://github.com/mikevocalz/expo-pico#readme)

## License

MIT
