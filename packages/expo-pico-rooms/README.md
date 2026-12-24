# expo-pico-rooms

[![PPS 1.x bridged](https://img.shields.io/badge/PPS_1.x-bridged-1F6F3F?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

Reads the PICO friends-and-rooms feed: the signed-in user's friends, each with
the room that friend is in.

> Part of the [`expo-pico`](https://github.com/mikevocalz/expo-pico) package family.

PICO publishes no room service for Android. The Volcengine Maven repo has no
room, matchmaking or RTC artifact under `com.pico.pps`, and no Kotlin client
for them. The room data PPS does have sits on the friend service, in two
calls, and this package wraps those.

## Install

```sh
yarn add "github:mikevocalz/expo-pico#release/core" "github:mikevocalz/expo-pico#release/platform-service-common" "github:mikevocalz/expo-pico#release/rooms" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

Add the plugin to `app.config.ts`:

```ts
plugins: [
  ['@expo-pico/core', { ... }],
  '@expo-pico/rooms',
]
```

The plugin declares `com.picovr.platform.permission.SOCIAL`, the same
permission `@expo-pico/social` declares.

## API

| Export                           | PPS call (`platform-service-friend` 1.1.2)                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `isRoomsAvailable()`             | `PicoFriendClient.getFriendClient(context)` returned a client                                                                               |
| `getRoomsSdkVersion()`           | The pinned artifact version. `''` when the PPS classes are not on the classpath, `'unavailable'` when the native module is not in the build |
| `getFriendsAndRooms()`           | `IFriendClient.getFriendsAndRooms()`                                                                                                        |
| `getNextFriendsAndRooms(cursor)` | `IFriendClient.getNextFriendsAndRooms(NextInfo)`                                                                                            |
| `getRoomInfo(roomId)`            | Both calls above, page by page, until a room id matches                                                                                     |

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
unchanged. `nextId` is a 64-bit id, so it is a decimal string. The exported
types are `RoomInfo`, `RoomFriend`, `FriendAndRoom`, `FriendsAndRoomsCursor`
and `FriendsAndRoomsPage`.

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

A failed call rejects with a `PicoServiceError`. `SERVICE_UNAVAILABLE` means the
friend service is not in this build (mobile flavor, non-PICO hardware).
`CANCELLED` means PPS cancelled the request.

## Removed in 3.0

3.0 is the pending major version; see [Migrating to 3.0](../../docs/MIGRATING-TO-3.0.md).
These exports had no PPS call behind them. They rejected, returned a constant,
or never fired.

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
