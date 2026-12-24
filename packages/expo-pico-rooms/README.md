# expo-pico-rooms

[![read-only](https://img.shields.io/badge/PPS_1.x-read--only-946200?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

Reads the PICO friends-and-rooms feed: the signed-in user's friends, each with
the room that friend is in.

> Part of the [`expo-pico`](https://github.com/mikevocalz/expo-pico) package family.

PICO publishes no room service for Android. The Volcengine Maven repo has no
room, matchmaking or RTC artifact under `com.pico.pps`, and no Kotlin client
for them. The room data PPS does have sits on the friend service, so this
package wraps those two calls and exports nothing else.

## Installation

```sh
yarn add "github:mikevocalz/expo-pico#release/core" "github:mikevocalz/expo-pico#release/platform-service-common" "github:mikevocalz/expo-pico#release/rooms" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

Add to `app.config.ts` after `expo-pico-core`:

```ts
plugins: [
  ['@expo-pico/core', { ... }],
  '@expo-pico/rooms',
]
```

The plugin declares `com.picovr.platform.permission.SOCIAL`, the same
permission `@expo-pico/social` declares.

## API

| Export                           | PPS call (`platform-service-friend` 1.1.2)                             |
| -------------------------------- | ---------------------------------------------------------------------- |
| `isRoomsAvailable()`             | `PicoFriendClient.getFriendClient(context)` returned a client          |
| `getRoomsSdkVersion()`           | The pinned friend-service version, `'unavailable'` without the library |
| `getFriendsAndRooms()`           | `IFriendClient.getFriendsAndRooms()`                                   |
| `getNextFriendsAndRooms(cursor)` | `IFriendClient.getNextFriendsAndRooms(NextInfo)`                       |
| `getRoomInfo(roomId)`            | Both calls above, page by page, until a room id matches                |

### Reading the feed

```ts
import { getFriendsAndRooms, getNextFriendsAndRooms, type FriendAndRoom } from '@expo-pico/rooms';

const entries: FriendAndRoom[] = [];
let page = await getFriendsAndRooms();
entries.push(...page.entries);
while (page.nextCursor) {
  page = await getNextFriendsAndRooms(page.nextCursor);
  entries.push(...page.entries);
}

for (const { user, room } of entries) {
  if (user && room) console.log(`${user.displayName} is in ${room.name ?? room.roomId}`);
}
```

A page holds `entries` and, when PPS reports another page, `nextCursor`. The
cursor is the SDK's `NextInfo` (`nextId` and `bodyParams`); pass it back
unchanged. `nextId` is a 64-bit id, so it is a decimal string.

### Types

`RoomInfo` has the eight fields of the PPS `RoomInfo` message. Only `roomId`
is always present.

| Field           | PPS field       | Notes                                           |
| --------------- | --------------- | ----------------------------------------------- |
| `roomId`        | `id`            | 64-bit id as a decimal string                   |
| `applicationId` | `applicationId` |                                                 |
| `name`          | `name`          |                                                 |
| `description`   | `description`   |                                                 |
| `type`          | `type`          | Raw integer. PICO publishes no names for values |
| `maxUsers`      | `maxUser`       |                                                 |
| `joinPolicy`    | `joinPolicy`    | Raw integer. PICO publishes no names for values |
| `isLocked`      | `isLocked`      |                                                 |

`RoomFriend` is `userId` (the PPS `openUid`), `displayName` and `avatarUrl`.
A `FriendAndRoom` entry has `user` (the friend) and `room`, both optional: `room` is
absent when the friend is not in a room, and either is absent when PPS sent
the record without an id.

PPS does not report who else is in a room, how many people are in it, or any
key/value room data, so the package has no member list, member count or
`data` field.

### Looking up one room

```ts
import { getRoomInfo } from '@expo-pico/rooms';

const room = await getRoomInfo('7234567890123456789');
```

PPS has no lookup by room id. `getRoomInfo` reads the feed page by page and
stops at the first matching room, so it finds a room only when a friend of
the signed-in user is in it. Otherwise it rejects with `NOT_FOUND`.

### Errors

Every call rejects with a `PicoServiceError`. `SERVICE_UNAVAILABLE` means the
friend service is not in this build (mobile flavor, non-PICO hardware).
`CANCELLED` means PPS cancelled the request.

## Removed in 3.0

These exports had no PPS call behind them. They rejected, or returned a
constant, on every device.

| Removed                                                                                                                                                                                                    | Use instead                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `createRoom`, `joinRoom`, `leaveRoom`, `kickUser`, `updateRoomData`                                                                                                                                        | Your own room server (Fishjam rooms, Colyseus), keyed on `getUserProfile().userId` from `@expo-pico/account`              |
| `requestMatchmaking`, `cancelMatchmaking`                                                                                                                                                                  | Matchmaking on your own server                                                                                            |
| `getRoomSessionState`                                                                                                                                                                                      | Session state from your room server. This always returned `disconnected`                                                  |
| `addRoomUpdatedListener`, `addRoomUserJoinedListener`, `addRoomUserLeftListener`, `addMatchmakingFoundListener`                                                                                            | Events from your room server. For voice presence, `rtcOnUserJoined` and `rtcOnUserLeft` in `@expo-pico/app-kit` (Fishjam) |
| `RoomInfo.members`, `memberCount`, `data`                                                                                                                                                                  | Nothing in PPS. `members` listed only the friends seen in the feed                                                        |
| `RoomInfo.joinPolicy` as `'everyone' \| 'friends-only' \| 'invite-only'`                                                                                                                                   | `joinPolicy` is now the raw integer. The old names were a guess                                                           |
| `RoomInfo.maxMembers`                                                                                                                                                                                      | `maxUsers`, absent when PPS sends none (it used to read `0`)                                                              |
| `getFriendsAndRooms(): RoomInfo[]`                                                                                                                                                                         | It now returns a `FriendsAndRoomsPage`. It used to read the first page only and group it by room                          |
| Types `RoomMember`, `RoomMemberRole`, `RoomJoinPolicy`, `RoomLeaveReason`, `RoomConnectionState`, `RoomSessionState`, `CreateRoomOptions`, `JoinRoomResult`, `MatchmakingOptions` and the four event types | No replacement                                                                                                            |

To send a friend into a room your server owns, `@expo-pico/social` has
`sendInvites` and `launchInviteUserJoinRoomFlow`.

## Limitations

- `IFriendClient.getFriendsAndRooms()` and `getNextFriendsAndRooms()` carry
  `@Deprecated("Legacy")` in the 1.1.2 artifact. PICO names no replacement.
- Not run on a headset.

## Requirements

- `@expo-pico/core >= 2.0.0` (peer)
- Expo SDK 58 or 59
- New Architecture
- Android only

## Native artifacts

This package needs `com.pico.pps:platform-service-friend` on the Android
classpath and compiles against it as `compileOnly`. `@expo-pico/core`
declares every `com.pico.pps` coordinate once, in the app module, so
installing this package next to other `@expo-pico/*` packages never produces
a second declaration of the same artifact.

`platform-service-friend` is shared with `@expo-pico/social`. Installing both
emits one line.

See [docs/PPS-ARTIFACTS.md](https://github.com/mikevocalz/expo-pico/blob/main/docs/PPS-ARTIFACTS.md)
for the full artifact list and the two cases that can still duplicate
(a vendored AAR shadowing the Maven copy, and version skew).

## Links

- Top-level [README](https://github.com/mikevocalz/expo-pico#readme)

## License

MIT
