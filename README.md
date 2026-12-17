# expo-pico-leaderboards

[![live](https://img.shields.io/badge/PPS_1.x-live-1F6F3F?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

PICO platform leaderboard APIs for Expo apps. Query rankings, write scores, and paginate entries on PICO OS 6 devices.

> Part of the [`expo-pico`](https://github.com/mikevocalz/expo-pico) package family.

## Installation

```sh
yarn add "github:mikevocalz/expo-pico#release/core" "github:mikevocalz/expo-pico#release/platform-service-common" "github:mikevocalz/expo-pico#release/leaderboards" react-native-nitro-modules@1.0.0-nightly.141.gd8c0fd3b1c0d
```

Add to `app.config.ts` after `expo-pico-core`:

```ts
plugins: [
  ['@expo-pico/core', { ... }],
  '@expo-pico/leaderboards',
]
```

## Requires a signed-in PICO account

`@expo-pico/account` is a runtime prerequisite for this package — entries are written against the signed-in user. It is
**not** a code-level import, so nothing here fails to compile without it; calls
simply return no data or `SERVICE_UNAVAILABLE` until a PICO account is connected.

```bash
yarn add "github:mikevocalz/expo-pico#release/core" "github:mikevocalz/expo-pico#release/platform-service-common" "github:mikevocalz/expo-pico#release/account" react-native-nitro-modules@1.0.0-nightly.141.gd8c0fd3b1c0d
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
  getUserEntry,
} from '@expo-pico/leaderboards';

if (isLeaderboardsAvailable()) {
  // Write a score
  const result = await writeScore('weekly_high_score', 9500, { forceUpdate: false });
  console.log('Score updated:', result.didUpdate, 'Rank:', result.newRank);

  // Paginate top entries
  const page = await getEntries('weekly_high_score', {
    filter: 'none',
    startAt: 'top',
    pageSize: 20,
  });
  console.log('Top entries:', page.items);

  // Fetch next page
  if (page.nextPageToken) {
    const next = await getEntries('weekly_high_score', { pageToken: page.nextPageToken });
  }

  // Get the current user's entry
  const mine = await getUserEntry('weekly_high_score');
  console.log('My rank:', mine?.rank);
}
```

## API

| Function                                            | Description                                                         |
| --------------------------------------------------- | ------------------------------------------------------------------- |
| `isLeaderboardsAvailable()`                         | Returns `true` on a PICO build with the Leaderboards SDK linked     |
| `getLeaderboardsSdkVersion()`                       | Returns the PICO Platform SDK version string                        |
| `getAllLeaderboards()`                              | Lists all leaderboard definitions for the app                       |
| `getEntries(apiName, options?)`                     | Returns a paginated page of leaderboard entries                     |
| `getEntriesAfterRank(apiName, afterRank, options?)` | Returns entries starting after the given rank                       |
| `getUserEntry(apiName)`                             | Returns the current user's entry, or `null` if not on the board     |
| `writeScore(apiName, score, options?)`              | Writes a score; returns `didUpdate`, `previousScore`, and `newRank` |

### `getEntries` options

| Option     | Values                          | Default                |
| ---------- | ------------------------------- | ---------------------- |
| `filter`   | `'none'`, `'friends'`           | `'none'`               |
| `startAt`  | `'top'`, `'centered-on-viewer'` | `'centered-on-viewer'` |
| `pageSize` | number                          | `20`                   |

`filter: 'viewer-and-friends'` is part of the shared type but PICO has no matching filter, so
`getEntries` rejects it with an error whose message starts with `UNSUPPORTED_FILTER`. Any other
unrecognised `filter` or `startAt` string is rejected by Nitro's enum conversion before it
reaches native code, so it never falls back to the global board.

### Pagination

All paginated methods return `PicoPage<T>`:

```ts
interface PicoPage<T> {
  items: T[];
  nextPageToken: string | null;
  totalCount: number;
}
```

Pass `nextPageToken` as `options.pageToken` in the next call to advance pages.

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

- Android only (PICO is an Android platform)
- New Architecture only (`newArchEnabled: true` required)
- Requires `expo-pico-core` as a peer dependency
- Some bridge methods may surface `NOT_IMPLEMENTED` until the corresponding PPS endpoint ships in a future PPS release. The PPS Maven deps themselves resolve automatically on `picoDebug` builds; no AAR drop is required.

## Links

- Top-level [README](https://github.com/mikevocalz/expo-pico#readme)

## License

MIT
