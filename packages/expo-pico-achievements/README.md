# expo-pico-achievements

[![live](https://img.shields.io/badge/PPS_1.x-live-1F6F3F?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

PICO platform achievements APIs for Expo apps. Unlock, track progress, and listen for achievement events on PICO OS 6 devices.

> Part of the [`expo-pico`](https://github.com/mikevocalz/expo-pico) package family.

## Installation

```sh
yarn add "github:mikevocalz/expo-pico#release/core" "github:mikevocalz/expo-pico#release/platform-service-common" "github:mikevocalz/expo-pico#release/achievements" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

Add to `app.config.ts` after `expo-pico-core`:

```ts
plugins: [
  ['@expo-pico/core', { ... }],
  '@expo-pico/achievements',
]
```

## Requires a signed-in PICO account

Progress is written and read for the signed-in player, so sign in with `@expo-pico/account` first. This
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
- PICO Platform Service SDK (PPS) linkage: live on `picoDebug` builds. The achievements client from `com.pico.pps:platform-service-achievement:1.1.2` is pulled automatically from the public Bytedance Maven repo by `expo-pico-core`'s plugin, so no AAR drop is needed. Bridge methods only return `SERVICE_UNAVAILABLE` on the `mobile` flavor, on non-PICO hardware, or if Gradle was offline at prebuild time.
- Platform: Android only.
- Runtime target: PICO OS 6 (PICO 4, 4 Ultra, Swan), New Architecture.

## Runtime diagnostics

To check whether the `achievements` SDK surface is live at runtime:

```ts
import { getPlatformSdkProbe, isPlatformSdkPresent } from '@expo-pico/core';

if (isPlatformSdkPresent()) {
  const probe = await getPlatformSdkProbe();
  console.log('achievements SDK live:', probe.achievements);
}
```

Or run `npx expo-pico-doctor --fail-on-warning` before prebuild to catch misconfigs early.

### Configure for Android

Add `expo-pico-core` and `expo-pico-achievements` to your `app.config.ts` plugins array. `expo-pico-core` must appear first:

```ts
export default {
  plugins: [
    ['@expo-pico/core', { picoAppId: 'your-pico-app-id', buildVariant: 'pico' }],
    '@expo-pico/achievements',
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
  isAchievementsAvailable,
  getAllAchievements,
  unlockAchievement,
  addAchievementCount,
  addAchievementUnlockedListener,
} from '@expo-pico/achievements';

// Guard against non-PICO builds
if (isAchievementsAvailable()) {
  const achievements = await getAllAchievements();

  // Unlock a simple achievement
  const result = await unlockAchievement('first_launch');
  console.log('Just unlocked:', result.justUnlocked);

  // Increment a count achievement
  await addAchievementCount('kills_total', 1);

  // Called when a write made through this package unlocks an achievement
  const sub = addAchievementUnlockedListener((event) => {
    console.log('Achievement unlocked:', event.apiName);
  });
  // Later: sub.remove();
}
```

## API

| Function                                | PPS call (`IArchievementClient`)                                                   |
| --------------------------------------- | ---------------------------------------------------------------------------------- |
| `isAchievementsAvailable()`             | `AchievementClient.getArchievementClient(context)` gave a client                   |
| `getAchievementsSdkVersion()`           | The pinned service version, `'unavailable'` without the library                    |
| `getAllAchievements()`                  | Every page of `getAllDefinitions` and `getAllProgress`, joined on name             |
| `getUnlockedAchievements()`             | The same read, keeping rows whose progress is unlocked                             |
| `getAchievementProgress(apiNames)`      | `getDefinitionsByName` and `getProgressByName`, joined on name                     |
| `unlockAchievement(apiName)`            | `unlock`, then a read-back for the unlock time                                     |
| `addAchievementCount(apiName, count)`   | `addCount`, then a read-back for the count and target                              |
| `addAchievementBitfield(apiName, bits)` | `addFields`, then a read-back for the bits set                                     |
| `addAchievementUnlockedListener(cb)`    | No PPS call. Fires for unlocks made through this package; returns a `Subscription` |

### Writes and the read-back

`unlock`, `addCount` and `addFields` answer with `justUnlocked` and the name,
nothing more. The counters and the unlock time in a result come from reading
the achievement back. If that read fails, the call rejects with the read's
error. If it returns no row for the achievement, the call rejects with
`NOT_FOUND`. In both cases the write itself has gone through, and no result
with placeholder counters is returned.

`unlockedAtMs` is absent when PPS sends no unlock time.

### The unlocked listener

PPS pushes no achievement event: `IArchievementClient` is request and response
only. `addAchievementUnlockedListener` fires when `unlockAchievement`,
`addAchievementCount` or `addAchievementBitfield` in this app session reports
`justUnlocked`. An unlock made on the PICO server, on another device or in
another session does not reach it. Call `getAllAchievements()` to see those.

Types: `Achievement`, `AchievementType`, `AchievementVisibility`, `AchievementUnlockedEvent`, `UnlockAchievementResult`, `AddCountResult`, `AddBitfieldResult`.

### Changed in 3.0

3.0 is the pending major version; see [Migrating to 3.0](../../docs/MIGRATING-TO-3.0.md). No export was removed from this package.

| Changed                                             | What to do                                                   |
| --------------------------------------------------- | ------------------------------------------------------------ |
| `UnlockAchievementResult.unlockedAtMs` is optional  | Handle `undefined`. It used to fall back to the current time |
| `AchievementUnlockedEvent.unlockedAtMs` is optional | Handle `undefined`                                           |
| `Achievement.title` and `description` are optional  | Handle `undefined`. They used to be `''` when PPS sent none  |
| `AchievementType` gains `'unknown'`                 | Add a branch. The type used to be guessed from the target    |
| A failed read-back rejects                          | Catch it. The call used to resolve with counters of `0`      |

## Native artifacts

This package needs `com.pico.pps:platform-service-achievement` on the Android classpath.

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
- Every exported function except the listener calls PPS. On a build without
  the PPS library (the `mobile` flavor, non-PICO hardware) each rejects with
  `SERVICE_UNAVAILABLE`, and the listener returns a subscription that never fires.
- The unlocked listener covers unlocks made through this package only.
- Archived definitions are left out of every read.
- The achievement type is read from the PPS native library at call time. If it
  cannot be loaded the read rejects with `SERVICE_UNAVAILABLE`.
- The extra-data blob PPS accepts on a write is not exposed and is sent empty.
- PPS does not state the unit of `unlockTime`. `unlockedAtMs` reads a value
  below 1e12 as seconds.
- Not verified on a headset.

## Links

- Top-level [README](https://github.com/mikevocalz/expo-pico#readme)

## License

MIT
