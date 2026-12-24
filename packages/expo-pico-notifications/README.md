# expo-pico-notifications

[![PPS 1.x bridged](https://img.shields.io/badge/PPS_1.x-bridged-1F6F3F?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

PICO push notification registration and token APIs for Expo apps.

> Part of the [`expo-pico`](https://github.com/mikevocalz/expo-pico) package family.

## Requires a signed-in PICO account

Sign in with `@expo-pico/account` before registering. This package does not import
that one. `register` takes only the app ID, and whether the PICO push service
also needs a signed-in account has not been checked on a headset.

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
- PICO Platform Service SDK (PPS) linkage: The PPS push client from `com.pico.pps:platform-service-push:1.1.3` resolves from PICO's public Maven repository during the Gradle build of the `pico` and `dual` variants, through the `@expo-pico/core` config plugin. No local AAR is needed. Calls reject with `SERVICE_UNAVAILABLE` on the `mobile` flavor and on non-PICO hardware.
- Platform: Android only.
- Runtime target: PICO headsets. Not yet run on one.

## Install

```bash
yarn add "github:mikevocalz/expo-pico#release/core" "github:mikevocalz/expo-pico#release/platform-service-common" "github:mikevocalz/expo-pico#release/notifications" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

## Configure

```ts
// app.config.ts
export default {
  plugins: [
    [
      '@expo-pico/core',
      {
        platformService: {
          picoAppId: process.env.PICO_PLATFORM_APP_ID,
          picoAppKey: process.env.PICO_PLATFORM_APP_KEY,
        },
        buildVariant: 'pico',
        xrMode: 'pico-os5',
      },
    ],
    [
      '@expo-pico/notifications',
      {
        // Android 13+ requires runtime POST_NOTIFICATIONS consent.
        // Default: true. Set to false to skip the manifest entry.
        requestPostNotificationsPermission: true,
      },
    ],
  ],
};
```

Then: `npx expo prebuild --clean`.

## Usage

```ts
import {
  isNotificationsAvailable,
  getNotificationPermissionStatus,
  requestPermissions,
  registerForPushNotifications,
} from '@expo-pico/notifications';

async function setupPush() {
  if (!isNotificationsAvailable()) return null;

  // Request runtime permission on Android 13+.
  const status = getNotificationPermissionStatus();
  if (status !== 'granted') {
    const result = await requestPermissions();
    if (result.status !== 'granted') return null;
  }

  // Register with the PICO push service; returns a PICO-specific token.
  const token = await registerForPushNotifications();
  console.log('PICO push token:', token.token);

  // Send `token.token` to your backend, which sends the push.
  return token;
}
```

## API

| Function                            | Description                                                                                                                                  |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `isNotificationsAvailable()`        | `true` when the PPS push client resolves.                                                                                                    |
| `getNotificationsSdkVersion()`      | The pinned artifact version. `''` when the PPS classes are not on the classpath, `'unavailable'` when the native module is not in the build. |
| `getNotificationPermissionStatus()` | `'granted'`, `'denied'` or `'not-determined'`, read on each call. `'not-determined'` without the native module.                              |
| `requestPermissions()`              | Resolves `{ status, prompted }`. Shows the `POST_NOTIFICATIONS` prompt on Android 13+ (API 33+) while the status is `'not-determined'`.      |
| `registerForPushNotifications()`    | Resolves a `NotificationToken`: `{ token, provider, registeredAtMs }`.                                                                       |
| `unregisterForPushNotifications()`  | Releases the push token.                                                                                                                     |
| `addPushMessageListener(fn)`        | Calls `fn` for each incoming push. Returns `{ remove() }`.                                                                                   |
| `addPushRevocationListener(fn)`     | Calls `fn` when the server revokes a push. Returns `{ remove() }`.                                                                           |

`registerForPushNotifications()` passes the PICO app ID to the push service. It
reads the ID from the `pvr.app.id` manifest meta-data, which `@expo-pico/core`
writes when `platformService.picoAppId` (or `picoAppId`) is set. Without it the
call rejects with `INITIALIZATION_FAILED` and a `PICO_APP_ID_MISSING` message
that names the option. Registration and token delivery have not been verified
on a headset.

Types: `NotificationToken`, `NotificationPermissionStatus`, `NotificationPermissionResult`, `NotificationProvider`, `PicoPushMessage`, `PicoPushRevocation`.

## Runtime diagnostics

```ts
import { getPlatformSdkProbe } from '@expo-pico/core';

const probe = await getPlatformSdkProbe();
console.log('Push SDK present:', probe.notifications);
```

`getPicoDiagnostics()` from `@expo-pico/core` reports the finding `permission.ungranted:android.permission.POST_NOTIFICATIONS` when the user hasn't accepted the runtime prompt yet.

## Native artifacts

This package needs `com.pico.pps:platform-service-push` on the Android classpath and compiles against
it as `compileOnly`. `@expo-pico/core` declares every `com.pico.pps`
coordinate once, in the app module, so installing this package next to other
`@expo-pico/*` packages never produces a second declaration of the same
artifact.

See [docs/PPS-ARTIFACTS.md](https://github.com/mikevocalz/expo-pico/blob/main/docs/PPS-ARTIFACTS.md)
for the full artifact list and the two cases that can still duplicate
(a vendored AAR shadowing the Maven copy, and version skew).

## Limitations

- Sending a push is your backend's job. This package registers, returns the token and passes incoming messages to listeners.
- Android 13+ requires runtime `POST_NOTIFICATIONS` consent. The plugin option `requestPostNotificationsPermission: true` (default) declares the permission. Call `requestPermissions()` where the app first needs notifications.
- `addPushMessageListener()` and `addPushRevocationListener()` return a subscription that never fires when the push SDK is not in the build.
- The package has unit tests. It has not been run on a headset or the PICO emulator.

## Links

- Top-level [README](https://github.com/mikevocalz/expo-pico#readme)
