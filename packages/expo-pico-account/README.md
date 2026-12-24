# expo-pico-account

[![PPS 1.x bridged](https://img.shields.io/badge/PPS_1.x-bridged-1F6F3F?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

PICO platform account, session, and identity APIs for Expo apps.

> Part of the [`expo-pico`](https://github.com/mikevocalz/expo-pico) package family.

## Other packages depend on this one

PPS resolves account-scoped data from the signed-in session, so these packages
need a connected PICO account at runtime even though none of them import this
package:

| Package                    | Why                                             |
| -------------------------- | ----------------------------------------------- |
| `@expo-pico/iap`           | purchases resolve against the signed-in account |
| `@expo-pico/subscription`  | entitlements are per-account                    |
| `@expo-pico/achievements`  | progress is written against the signed-in user  |
| `@expo-pico/leaderboards`  | entries are written against the signed-in user  |
| `@expo-pico/social`        | friends and presence are per-account            |
| `@expo-pico/notifications` | unconfirmed: `register` takes only the app ID   |

Call `login()` once at boot before any of them. What PPS answers without a
signed-in account has not been checked on a headset. A call PPS fails rejects
with the PPS error.

## Status

- Maturity: alpha
- PICO Platform Service SDK (PPS) linkage: `PicoSignInClient` from `com.pico.pps:platform-service-auth:1.1.2` resolves from PICO's public Maven repository during the Gradle build of the `pico` and `dual` variants, through the `@expo-pico/core` config plugin. No local AAR is needed. Whether the service is usable at runtime depends on the build flavor and the device; see [Runtime diagnostics](#runtime-diagnostics).
- Platform: Android only (PICO is Android-only).
- Runtime target: PICO headsets, New Architecture. Not yet run on one.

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

| Function                                  | PPS call                                                      | Result                                                                                                                                        |
| ----------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `isAccountAvailable()`                    | `PicoSignInClient.getSignInClient(context)` returned a client | `boolean`                                                                                                                                     |
| `getAccountSdkVersion()`                  | none; the pinned artifact version                             | `'1.1.2'`. `''` when the PPS classes are not on the classpath, `'unavailable'` when the native module is not in the build                     |
| `getAccountSdkStatus()`                   | `SignInApiAvailableChecker.isSignInAvailable`                 | `'READY'`, `'SDK_NOT_LINKED'`, `'CONTEXT_UNAVAILABLE'`, `'CLIENT_UNAVAILABLE'` or `'API_UNAVAILABLE'`; `'unknown'` without the native library |
| `login()`                                 | `ISignInClient.signIn`                                        | `{ userId?, accessToken? }`. PPS can show its sign-in UI. Rejects with `CANCELLED` when PPS reports the sign-in cancelled                     |
| `logout()`                                | `ISignInClient.signOut`                                       | `void`                                                                                                                                        |
| `getUserProfile()`                        | `ISignInClient.getUserInfo`                                   | `{ userId, displayName?, avatarUrl? }`. Rejects with `NOT_SIGNED_IN` when nobody is signed in                                                 |
| `getAccessToken()`                        | `ISignInClient.getAccessToken`                                | `string`. Rejects with `NOT_SIGNED_IN` when there is no token                                                                                 |
| `getIDTokenInfo(idToken, isOverseas)`     | `ISignInClient.getIDTokenInfo`                                | `PicoIdTokenInfo`: the claims the PICO token-info endpoint returned                                                                           |
| `getAdultStatus()`                        | `ISignInClient.isAdult`                                       | `'adult'`, `'minor'`, or `'unknown'` when PICO has not verified the account                                                                   |
| `getAuthorizedScopes()`                   | `ISignInClient.getAuthorizedScopes`                           | `string[]`: scopes the user has granted this app                                                                                              |
| `requestAuthScopes(scopes)`               | `ISignInClient.requestAuthScopes`                             | `string[]`: the scopes actually granted                                                                                                       |
| `sendAuthScopesRequest(scopes, authType)` | `ISignInClient.sendAuthScopesRequest`                         | `PicoAuthScopeResult`: granted scopes plus the credential `authType` asked for                                                                |
| `cancelAuthorization()`                   | `ISignInClient.cancelAuthorization`                           | `void`. Revokes this app's authorization                                                                                                      |

Types: `PicoUserProfile`, `PicoLoginResult`, `PicoIdTokenInfo`, `PicoAdultStatus`, `PicoAuthType`, `PicoAuthScopeResult`.

PPS payloads are protobuf messages whose fields can all be unset. A field PPS
leaves unset is absent from the result; nothing is filled in with an empty
string or a default.

### Sign-in

```ts
import { login } from '@expo-pico/account';
import { isPicoServiceError, PicoErrorCode } from '@expo-pico/platform-service-common';

try {
  const { userId, accessToken } = await login();
} catch (e) {
  if (isPicoServiceError(e) && e.code === PicoErrorCode.CANCELLED) {
    // The user closed the sign-in UI.
  }
}
```

A resolved `login()` means the user is signed in. There is no `status` field
to check.

### ID token claims

```ts
import { getIDTokenInfo, sendAuthScopesRequest } from '@expo-pico/account';

const { idToken } = await sendAuthScopesRequest([], 'id-token');
if (idToken) {
  const claims = await getIDTokenInfo(idToken, true);
  // claims.subject, claims.issuer, claims.expiresAtSeconds, ...
}
```

`isOverseas` picks the endpoint the SDK posts the token to:
`platform-us.picovr.com` for `true`, `platform-cn.picovr.com` for `false`. Use
the region the app is published in. `PicoIdTokenInfo` carries `algorithm`,
`keyId`, `issuer`, `audience`, `authorizedParty`, `nonce`, `authContextClass`,
`expiresAtSeconds`, `issuedAtSeconds`, `authTimeSeconds`, `subject`, `nickname`
and `pictureUrl`, each absent when the endpoint did not send it. The call
rejects when the endpoint refuses the token.

For anything security-sensitive, verify the ID token on your own server. The
PICO SDK logs the token and the response body to logcat during this call.

## Removed in 3.0

3.0 is the pending major version; see [Migrating to 3.0](../../docs/MIGRATING-TO-3.0.md).

| Removed API                                                       | Why                                                                                                                   | Use instead                                                    |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `getAccountLinkStatus()`, `PicoAccountLinkStatus`                 | `ISignInClient` has no account-link call. The method returned `'unsupported'` every time.                             | `getAuthorizedScopes()` to read what the user granted the app. |
| `status` and `message` on the `login()` result, `PicoLoginStatus` | A cancelled sign-in rejects with `CANCELLED` and a failed one rejects, so `'cancelled'` and `'error'` never resolved. | `try` / `catch` around `login()`.                              |
| `code` on the `login()` result                                    | It held `SignInResponse.authCode`, which a token sign-in does not ask for.                                            | `sendAuthScopesRequest(scopes, 'auth-code')`.                  |

`ISignInClient` in `com.pico.pps:platform-service-auth:1.1.2` has ten methods
(`signIn`, `getIDTokenInfo`, `signOut`, `sendAuthScopesRequest`,
`cancelAuthorization`, `getUserInfo`, `getAccessToken`, `requestAuthScopes`,
`getAuthorizedScopes`, `isAdult`) and none reports an account link.

### Changed in 3.0

- `login()` resolves `{ userId?, accessToken? }`. `status`, `code`, `message`
  and the `PicoLoginStatus` type are gone: a cancelled sign-in rejects with
  `CANCELLED` and a failed one rejects with the SDK's error, so `'cancelled'`
  and `'error'` never resolved. Replace `result.status === 'success'` with a
  `try` / `catch` around `login()`.
- `PicoUserProfile.displayName` is optional. It read `''` when PPS sent none.
- `PicoAuthScopeResult`: `accessToken`, `refreshToken`, `idToken`, `authCode`,
  `userId` and `displayName` are optional. They read `''` when PPS left them
  unset. Checks such as `if (result.authCode)` keep working.
- `getUserProfile()` rejects with `NOT_SIGNED_IN` when PPS returns a user with
  no open user id. It resolved `userId: ''`. `getAccessToken()` does the same
  for an empty token.
- New `getIDTokenInfo(idToken, isOverseas)`.

## Runtime diagnostics

Use the reflection probe in [`expo-pico-core`](../expo-pico-core) to check whether the account SDK class is on the classpath at runtime:

```ts
import { getPlatformSdkProbe, isPlatformSdkPresent } from '@expo-pico/core';

if (isPlatformSdkPresent()) {
  const probe = await getPlatformSdkProbe();
  console.log('Account SDK present:', probe.account);
}
```

Or run the CLI before building: `npx expo-pico-doctor --fail-on-warning`. It reports `identity.missing` when a PICO build has no `platformService.picoAppId`. That finding has severity `info`, so it does not fail the run.

## Native artifacts

This package needs `com.pico.pps:platform-service-auth` on the Android classpath and compiles against
it as `compileOnly`. `@expo-pico/core` declares every `com.pico.pps`
coordinate once, in the app module, so installing this package next to other
`@expo-pico/*` packages never produces a second declaration of the same
artifact.

See [docs/PPS-ARTIFACTS.md](https://github.com/mikevocalz/expo-pico/blob/main/docs/PPS-ARTIFACTS.md)
for the full artifact list and the two cases that can still duplicate
(a vendored AAR shadowing the Maven copy, and version skew).

## Limitations

- Every function in the API table calls the `ISignInClient` method named
  beside it, from `com.pico.pps:platform-service-auth:1.1.2`. PPS has no
  account-link call, no silent session check, and no token refresh call, so
  this package has none either.
- `getUserProfile()` and `getAccessToken()` read the existing session without
  UI. Both call PPS methods marked deprecated in 1.1.2 in favour of `signIn`
  and `sendAuthScopesRequest`, which can show UI. `requestAuthScopes()` is
  deprecated in favour of `sendAuthScopesRequest` as well.
- `getIDTokenInfo()` is a network call to PICO's token-info endpoint. The SDK
  hard-codes the two hosts and logs the token to logcat.
- Signatures were read with `javap` from the published artifact. Not run on a
  headset.

## Links

- Top-level [README](https://github.com/mikevocalz/expo-pico#readme)
