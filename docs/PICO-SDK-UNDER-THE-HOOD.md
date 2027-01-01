# The PICO SDK under expo-pico

expo-pico does for PICO headsets what [`expo-horizon-core`](https://github.com/software-mansion-labs/expo-horizon) does for Meta Quest. A config plugin adds a PICO build flavor to an Expo app at prebuild, a runtime module tells your JavaScript which device, OS and build it is running on, and one package per PICO service exposes that service's API.

The packages call PICO's own published Android SDKs. They do not reimplement them: each native module holds the SDK client and forwards your call to it, and the result comes back as a promise.

## Which SDK each package calls

| Package                                                                     | PICO SDK and the client it calls                                                                       |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [`@expo-pico/account`](../packages/expo-pico-account/README.md)             | Platform Service auth: `PicoSignInClient`                                                              |
| [`@expo-pico/iap`](../packages/expo-pico-iap/README.md)                     | Platform Service IAP: `PicoIapClient`                                                                  |
| [`@expo-pico/subscription`](../packages/expo-pico-subscription/README.md)   | Platform Service IAP: `PicoIapClient`                                                                  |
| [`@expo-pico/achievements`](../packages/expo-pico-achievements/README.md)   | Platform Service achievements: `AchievementClient`                                                     |
| [`@expo-pico/leaderboards`](../packages/expo-pico-leaderboards/README.md)   | Platform Service leaderboards: `LeaderboardClient`                                                     |
| [`@expo-pico/social`](../packages/expo-pico-social/README.md)               | Platform Service social and friends: `PicoSocialClient`, `PicoFriendClient`                            |
| [`@expo-pico/rooms`](../packages/expo-pico-rooms/README.md)                 | Platform Service friends: `PicoFriendClient`                                                           |
| [`@expo-pico/notifications`](../packages/expo-pico-notifications/README.md) | Platform Service push: `PPSPushClient`                                                                 |
| [`@expo-pico/spatial`](../packages/expo-pico-spatial/README.md)             | Spatial SDK 6.3.4, PICO OS 6: `SpatialContainerManager`, `EyeTrackingProvider`, `BodyTrackingProvider` |
| [`@expo-pico/core`](../packages/expo-pico-core/README.md)                   | The PICO OS manifest contract, OpenXR loader entries and Android App Functions                         |

They come from these Maven artifacts, which the `@expo-pico/core` config plugin adds to the app once:

| Maven artifact                                                                                               | Used by           |
| ------------------------------------------------------------------------------------------------------------ | ----------------- |
| `com.pico.pps:platform-service-auth`                                                                         | account           |
| `com.pico.pps:platform-service-iap`                                                                          | iap, subscription |
| `com.pico.pps:platform-service-achievement`                                                                  | achievements      |
| `com.pico.pps:platform-service-leaderboard`                                                                  | leaderboards      |
| `com.pico.pps:platform-service-social`                                                                       | social            |
| `com.pico.pps:platform-service-friend`                                                                       | social, rooms     |
| `com.pico.pps:platform-service-push`                                                                         | notifications     |
| `com.pico.spatial.core:core`, `com.pico.spatial.foundation:foundation`, `com.pico.spatial.tracking:tracking` | spatial           |

Every Platform Service package also uses `com.pico.pps:pps_sdk_base`, the shared base the services load through. [PPS artifacts](PPS-ARTIFACTS.md) lists the resolved versions, and [PPS 1.x: the real API surface](PPS-API-SURFACE.md) lists each client's public signatures, read from the published AARs with `javap`.

`@expo-pico/app-kit` calls no SDK itself. It gives an app one import over the packages above, with a capability table and wrappers that resolve `false` when a package or its SDK is missing.

PICO publishes four more Platform Service artifacts that no package wraps yet: `compliance`, `entitlement`, `speech` and `sport`. The plugin can still declare them. `@expo-pico/core` only checks whether the entitlement client is present, for its capability table.

## How it maps to expo-horizon-core

If you have built for Quest with `expo-horizon-core`, the same ideas carry over:

| What you want              | `expo-horizon-core`                                  | `@expo-pico/core`                                                      |
| -------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------- |
| Add the headset build      | config plugin, `quest` flavor                        | config plugin, `pico` flavor                                           |
| Keep the phone build       | `mobile` flavor                                      | `mobile` flavor                                                        |
| Run it                     | `npx expo run:android --variant questDebug`          | `npx expo run:android --variant picoDebug`                             |
| Is this the headset build? | `isHorizonBuild`                                     | `isPicoBuild()`                                                        |
| Is this a headset?         | `isHorizonDevice`                                    | `isPicoDevice()`                                                       |
| Store app ID               | `horizonAppId` option                                | `platformService.picoAppId` option, `hasPlatformIdentity()`            |
| OS version check           | `horizonOsVersion`, `isHorizonSdkVersionAtLeast()`   | `getPicoOsVersion()`, `isPicoOsVersionAtLeast()`                       |
| Which OS generation        | not applicable                                       | `getXrMode()`: `pico-os5` (PICO 4, 4 Ultra) or `pico-swan` (PICO OS 6) |
| Platform services          | separate forks, such as `expo-horizon-notifications` | one package per service, listed above                                  |
| Check the project          | not included                                         | `npx expo-pico-doctor`                                                 |

The getters are synchronous. They read values the plugin wrote at build time and facts read once when the module loads, so shared code can call them on a phone, where they return `false` or `null`.

## What each SDK needs

- **Platform Service calls** need a PICO Developer Console app ID and key in the `platformService` plugin option, and most need a signed-in PICO account. PICO OS 5 also closes an app at launch when its app ID is not registered for the package name; see [An unregistered app ID blocks launch](PICO-ENTITLEMENT-BLOCKS-LAUNCH.md).
- **Spatial SDK calls** need PICO OS 6. Where a WindowContainer call cannot run, it returns a result with the reason instead of throwing; the package's diagnostics report which SDK classes and runtime capabilities it found.
- **App Functions** are an Android 16 feature, so they also need PICO OS 6. See [App Functions](APP-FUNCTIONS.md).
- **Rendering** is not part of expo-pico. The immersive scene renders through OpenXR with a renderer you choose; [Viro on PICO](VIRO-PICO-INTEGRATION.md) covers the one this repository builds with.

## One copy of each SDK in the APK

Each package compiles against the service it wraps and packages nothing. The `@expo-pico/core` config plugin declares every Platform Service artifact the app needs, once, in the app module, derived from the packages you installed. Installing both `@expo-pico/social` and `@expo-pico/rooms` still adds one copy of the friends service. [One copy of the SDK](../packages/expo-pico-core/README.md#one-copy-of-the-sdk-however-many-packages-you-install) in the core README explains how vendored AARs and version skew are kept out.
