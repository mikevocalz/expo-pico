# expo-pico-account

[![live](https://img.shields.io/badge/PPS_1.x-live-1F6F3F?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

PICO platform account, session, and identity APIs for Expo apps.

> Part of the [`expo-pico`](https://github.com/mikevocalz/expo-pico) package family.

## Other packages depend on this one

PPS resolves account-scoped data from the signed-in session, so these packages
need a connected PICO account at runtime even though none of them import this
package:

| Package                    | Why                                                     |
| -------------------------- | ------------------------------------------------------- |
| `@expo-pico/iap`           | purchases resolve against the signed-in account         |
| `@expo-pico/subscription`  | entitlements are per-account                            |
| `@expo-pico/achievements`  | progress is written against the signed-in user          |
| `@expo-pico/leaderboards`  | entries are written against the signed-in user          |
| `@expo-pico/social`        | friends and presence are per-account                    |
| `@expo-pico/notifications` | push registration binds the token to the signed-in user |

Call `login()` once at boot before any of them. Without it those packages return
empty results or `SERVICE_UNAVAILABLE` rather than throwing.

## Status

- Maturity: alpha
- PICO Platform Service SDK (PPS) linkage: `PicoSignInClient` from `com.pico.pps:platform-service-auth:1.1.2` is resolved automatically from Maven during PICO Gradle builds by Core's plugin. No local AAR is required. Runtime service availability depends on the build flavor and device; see [Runtime diagnostics](#runtime-diagnostics).
- Platform: Android only (PICO is Android-only).
- Runtime target: PICO OS 6 (PICO 4, 4 Ultra, Swan), New Architecture.

## Install

```bash
npm install "github:mikevocalz/expo-pico#release/core" "github:mikevocalz/expo-pico#release/platform-service-common" "github:mikevocalz/expo-pico#release/account" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

Core is a peer dependency and supplies the config plugin. Account autolinks as
a native module; it has no separate entry in the `app.config.ts` plugins array.

## Configure

```ts
// app.config.ts
export default {
  plugins: [
    [
      '@expo-pico/core',
      {
        // Account APIs need platform identity to initialize; populate
        // from a PICO developer console app, not checked-in secrets.
        platformService: {
          picoAppId: process.env.PICO_PLATFORM_APP_ID,
          picoAppKey: process.env.PICO_PLATFORM_APP_KEY,
        },
        buildVariant: 'pico',
        xrMode: 'pico-os5',
        appType: 'vr',
      },
    ],
  ],
};
```

Then run `npx expo prebuild --clean` to regenerate the native projects.

## Usage

```ts
import {
  isAccountAvailable,
  getAccountSdkVersion,
  getUserProfile,
  getAuthorizedScopes,
} from '@expo-pico/account';
import { hasPlatformIdentity } from '@expo-pico/core';

async function loadUser() {
  // Guard against non-PICO builds and missing identity.
  if (!hasPlatformIdentity() || !isAccountAvailable()) {
    return null;
  }

  const [profile, scopes] = await Promise.all([getUserProfile(), getAuthorizedScopes()]);
  return { profile, scopes, sdk: getAccountSdkVersion() };
}
```

## API

| Function                                  | Description                                                                                           |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `isAccountAvailable()`                    | `true` on a `picoDebug` build with the PPS auth client resolved.                                      |
| `getAccountSdkVersion()`                  | `'unavailable'` on a `mobile`-flavor build or when PPS wasn't resolved; otherwise the version string. |
| `getAccountSdkStatus()`                   | Native status token. `'READY'` once the SDK is usable.                                                |
| `login()`                                 | `ISignInClient.signIn`. Shows the PICO sign-in UI when no session exists.                             |
| `logout()`                                | `ISignInClient.signOut`.                                                                              |
| `getUserProfile()`                        | `ISignInClient.getUserInfo`. Rejects with `NOT_SIGNED_IN` when nobody is signed in.                   |
| `getAccessToken()`                        | `ISignInClient.getAccessToken`. Rejects with `NOT_SIGNED_IN` when there is no token.                  |
| `getAdultStatus()`                        | `ISignInClient.isAdult`. `'unknown'` when PICO has not verified the account.                          |
| `getAuthorizedScopes()`                   | `ISignInClient.getAuthorizedScopes`. Scopes the user has granted this app.                            |
| `requestAuthScopes(scopes)`               | `ISignInClient.requestAuthScopes`. Resolves with the scopes actually granted.                         |
| `sendAuthScopesRequest(scopes, authType)` | `ISignInClient.sendAuthScopesRequest`. Returns the granted scopes plus the token or auth code.        |
| `cancelAuthorization()`                   | `ISignInClient.cancelAuthorization`. Revokes this app's authorization.                                |

Types: `PicoUserProfile`, `PicoLoginResult`, `PicoLoginStatus`, `PicoAdultStatus`, `PicoAuthType`, `PicoAuthScopeResult`.

### Removed in 3.0.0

`getAccountLinkStatus()` and the `PicoAccountLinkStatus` type are gone. The call
resolved the constant `'unsupported'`: `ISignInClient` in
`com.pico.pps:platform-service-auth:1.1.2` has ten methods (`signIn`,
`getIDTokenInfo`, `signOut`, `sendAuthScopesRequest`, `cancelAuthorization`,
`getUserInfo`, `getAccessToken`, `requestAuthScopes`, `getAuthorizedScopes`,
`isAdult`) and none reports an account link. To learn what the user has granted
this app, call `getAuthorizedScopes()`.

## Runtime diagnostics

Use [`expo-pico-core`](../expo-pico-core)'s reflection probe to check whether the Account SDK is live at runtime:

```ts
import { getPlatformSdkProbe, isPlatformSdkPresent } from '@expo-pico/core';

if (isPlatformSdkPresent()) {
  const probe = await getPlatformSdkProbe();
  console.log('Account SDK live:', probe.account);
}
```

Or run the CLI before building: `npx expo-pico-doctor --fail-on-warning`. It surfaces the `identity.missing` warning when `platformService.picoAppId` is absent.

## Native artifacts

This package needs `com.pico.pps:platform-service-auth` on the Android classpath.

**It does not declare it.** `@expo-pico/core` declares every
`com.pico.pps` coordinate once, in the app module, and this package
reaches it through `implementation project(':expo-pico-core')`. So
installing it next to other `@expo-pico/*` packages never produces a
second declaration of the same artifact.

See [docs/PPS-ARTIFACTS.md](https://github.com/mikevocalz/expo-pico/blob/main/docs/PPS-ARTIFACTS.md)
for the full artifact list and the two cases that can still duplicate
(a vendored AAR shadowing the Maven copy, and version skew).

## Limitations

- Account bindings ride the modern PPS Maven artifact (`com.pico.pps:platform-service-auth:1.1.2`), which `withPicoGradle` resolves from public Maven on `picoDebug` builds. No AAR drop is required; bridge methods return real data automatically on PICO hardware.
- `getUserProfile()` and `getAccessToken()` read the existing session without UI. Both call PPS methods marked deprecated in 1.1.2 in favour of `signIn` and `sendAuthScopesRequest`, which can show UI.

## Links

- Top-level [README](https://github.com/mikevocalz/expo-pico#readme)

## License

MIT
