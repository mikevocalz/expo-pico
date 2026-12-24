# expo-pico-leaderboards

[![live](https://img.shields.io/badge/PPS_1.x-live-1F6F3F?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

PICO platform leaderboard APIs for Expo apps. Query rankings, write scores, and paginate entries on PICO OS 6 devices.

> Part of the [`expo-pico`](https://github.com/mikevocalz/expo-pico) package family.

## Installation

```sh
yarn add "github:mikevocalz/expo-pico#release/core" "github:mikevocalz/expo-pico#release/platform-service-common" "github:mikevocalz/expo-pico#release/leaderboards" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

Add to `app.config.ts` after `expo-pico-core`:

```ts
plugins: [
  ['@expo-pico/core', { ... }],
  '@expo-pico/leaderboards',
]
```

## Requires a signed-in PICO account

Scores are written and read for the signed-in player, so sign in with `@expo-pico/account` first. This
package does not import it. Without a signed-in account PPS fails the call
and it rejects with the PPS error.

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
- PICO Platform Service SDK (PPS) linkage: live on `picoDebug` builds. The `LeaderboardClient` from `com.pico.pps:platform-service-leaderboard:1.1.2` is pulled automatically from the public Bytedance Maven repo by `expo-pico-core`'s plugin, so no AAR drop is needed. Bridge methods only return `SERVICE_UNAVAILABLE` on the `mobile` flavor, on non-PICO hardware, or if Gradle was offline at prebuild time.
- Platform: Android only.
- Runtime target: PICO OS 6 (PICO 4, 4 Ultra, Swan), New Architecture.

## Runtime diagnostics

To check whether the `leaderboards` SDK surface is live at runtime:

```ts
import { getPlatformSdkProbe, isPlatformSdkPresent } from '@expo-pico/core';

if (isPlatformSdkPresent()) {
  const probe = await getPlatformSdkProbe();
  console.log('leaderboards SDK live:', probe.leaderboards);
}
```

Or run `npx expo-pico-doctor --fail-on-warning` before prebuild to catch misconfigs early.

### Configure for Android

Add `expo-pico-core` and `expo-pico-leaderboards` to your `app.config.ts` plugins array. `expo-pico-core` must appear first:

```ts
export default {
  plugins: [
    ['@expo-pico/core', { picoAppId: 'your-pico-app-id', buildVariant: 'pico' }],
    '@expo-pico/leaderboards',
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
  isLeaderboardsAvailable,
  getAllLeaderboards,
  writeScore,
  getEntries,
  getEntriesByIds,
} from '@expo-pico/leaderboards';
import { getUserProfile } from '@expo-pico/account';

if (isLeaderboardsAvailable()) {
  // PPS answers a write with one boolean: whether the board was updated.
  const didUpdate = await writeScore('weekly_high_score', 9500, { forceUpdate: false });

  const page = await getEntries('weekly_high_score', {
    filter: 'none',
    startAt: 'top',
    pageSize: 20,
  });

  if (page.nextPageToken) {
    const next = await getEntries('weekly_high_score', {
      startAt: 'top',
      pageToken: page.nextPageToken,
    });
  }

  // The signed-in player's own row.
  const { userId } = await getUserProfile();
  const mine = (await getEntriesByIds('weekly_high_score', [userId])).items[0];
  console.log('My rank:', mine?.rank);
}
```

## API

Each function is one `ILeaderboardClient` call from
`com.pico.pps:platform-service-leaderboard` and returns what that call returned.

| Function                                            | PPS call                                                        |
| --------------------------------------------------- | --------------------------------------------------------------- |
| `isLeaderboardsAvailable()`                         | `LeaderboardClient.getLeaderboardClient(context)` gave a client |
| `getLeaderboardsSdkVersion()`                       | The pinned service version, `'unavailable'` without the library |
| `getAllLeaderboards()`                              | `getLeaderboardArray("")`                                       |
| `getEntries(apiName, options?)`                     | `getEntries(name, pageSize, pageIdx, filter, startAt)`          |
| `getEntriesByIds(apiName, userIds, options?)`       | `getEntriesByIds(name, pageSize, pageIdx, startAt, userIds)`    |
| `getEntriesAfterRank(apiName, afterRank, options?)` | `getEntriesAfterRank(name, pageSize, pageIdx, afterRank)`       |
| `writeScore(apiName, score, options?)`              | `writeEntry`, or `writeEntryWithSupplementaryMetric`            |

### Options

| Option      | Applies to                      | Values                                                         | Default                                                                |
| ----------- | ------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `filter`    | `getEntries`                    | `'none'`, `'friends'`                                          | `'none'`                                                               |
| `startAt`   | `getEntries`, `getEntriesByIds` | `'top'`, `'centered-on-viewer'`, `'centered-on-viewer-or-top'` | `'centered-on-viewer'` for `getEntries`, `'top'` for `getEntriesByIds` |
| `pageSize`  | all three reads                 | number                                                         | `20`                                                                   |
| `pageToken` | all three reads                 | `nextPageToken` of the previous page                           | first page                                                             |

`filter` and `startAt` map to `ppfLeaderboardFilterType` and
`ppfLeaderboardStartAt`. PPS's third filter, by user id, is `getEntriesByIds`.

### Pagination

The three reads resolve a `LeaderboardEntryPage`:

```ts
interface LeaderboardEntryPage {
  items: LeaderboardEntry[];
  nextPageToken?: string;
  totalCount: number;
}
```

`nextPageToken` is present when PPS reports another page. Pass it as
`options.pageToken`, with the same `filter` and `startAt`, to read that page. A
`pageToken` that did not come from a previous page rejects with
`INVALID_ARGUMENT`.

### What an entry and a board carry

`LeaderboardEntry` has the fields of the PPS message: `rank`, `score`,
`displayScore`, `supplementaryMetric`, `extraData`, `userId`, `displayName` and
`updatedAtMs`. `Leaderboard` has `apiName`, `id` and the three destination
fields. PPS sends no title, no sort order and no flag for the signed-in
player's row, so none of those is exported.

Types: `Leaderboard`, `LeaderboardEntry`, `LeaderboardEntryPage`, `LeaderboardFilter`, `LeaderboardStartAt`, `LeaderboardPageOptions`, `GetEntriesOptions`, `GetEntriesByIdsOptions`, `WriteScoreOptions`.

## Removed in 3.0

3.0 is the pending major version; see [Migrating to 3.0](../../docs/MIGRATING-TO-3.0.md).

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

## Native artifacts

This package needs `com.pico.pps:platform-service-leaderboard` on the Android classpath.

**It does not declare it.** `@expo-pico/core` declares every
`com.pico.pps` coordinate once, in the app module, and this package
reaches it through `implementation project(':expo-pico-core')`. So
installing it next to other `@expo-pico/*` packages never produces a
second declaration of the same artifact.

See [docs/PPS-ARTIFACTS.md](https://github.com/mikevocalz/expo-pico/blob/main/docs/PPS-ARTIFACTS.md)
for the full artifact list and the two cases that can still duplicate
(a vendored AAR shadowing the Maven copy, and version skew).

## Limitations

- Android only, and New Architecture only (`newArchEnabled: true`).
- Requires `expo-pico-core` as a peer dependency.
- Every exported function calls PPS. On a build without the PPS library (the
  `mobile` flavor, non-PICO hardware) each rejects with `SERVICE_UNAVAILABLE`.
- `filter` and `startAt` are read from the PPS native library at call time. If
  it cannot be loaded the read rejects with `SERVICE_UNAVAILABLE`.
- `score` and `supplementaryMetric` are sent as 64-bit integers.
- PPS does not state the unit of an entry's timestamp. `updatedAtMs` reads a
  value below 1e12 as seconds.
- Not verified on a headset.

## Links

- Top-level [README](https://github.com/mikevocalz/expo-pico#readme)

## License

MIT
