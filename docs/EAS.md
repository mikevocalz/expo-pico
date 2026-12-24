# EAS Build and Submit: PICO integration

How to build a PICO Expo app with [EAS Build](https://docs.expo.dev/build/introduction/) and submit it through the PICO Developer Platform. The EAS setup is standard; the build profiles and environment variables are the parts specific to `@expo-pico/*`.

Try a build profile locally with `eas build --local` before running it on the hosted build service. This repo's CI builds the example with Gradle and does not run EAS, and no build from it has been submitted to the PICO Store, so treat the profiles and the submission steps as a starting point.

## Prerequisites

- `eas-cli` installed (`yarn global add eas-cli` or `npx eas-cli`).
- An Expo / EAS account. PICO Developer Platform credentials are separate (see §4).
- A project that already builds with `npx expo prebuild --clean` and the `@expo-pico/core` plugin. Run `npx expo-pico-doctor --fail-on-warning` first.

## 1. `eas.json` profiles

A PICO app needs a `mobile` variant for development on a phone and a `pico` variant for the headset. [`example/eas.json`](../example/eas.json) has two development profiles, one preview profile and two production profiles:

```json
{
  "cli": { "version": ">= 5.0.0" },
  "build": {
    "base": {
      "distribution": "internal",
      "android": {
        "autoIncrement": true,
        "image": "latest"
      }
    },
    "dev-mobile": {
      "extends": "base",
      "developmentClient": true,
      "android": { "gradleCommand": ":app:assembleMobileDebug" }
    },
    "dev-pico": {
      "extends": "base",
      "developmentClient": true,
      "android": { "gradleCommand": ":app:assemblePicoDebug" }
    },
    "preview-pico": {
      "extends": "base",
      "android": { "gradleCommand": ":app:assemblePicoRelease" }
    },
    "production-pico": {
      "extends": "base",
      "distribution": "store",
      "android": {
        "gradleCommand": ":app:bundlePicoRelease",
        "buildType": "app-bundle"
      }
    },
    "production-mobile": {
      "extends": "base",
      "distribution": "store",
      "android": {
        "gradleCommand": ":app:bundleMobileRelease",
        "buildType": "app-bundle"
      }
    }
  },
  "submit": {
    "production-mobile": { "android": { "track": "internal" } }
  }
}
```

Key points:

- Each `gradleCommand` names one flavor's task. `:app:assembleDebug` would build every flavor in the same job.
- `bundlePicoRelease` produces an AAB and `assemblePicoRelease` (the `preview-pico` profile) produces an APK. Confirm in the PICO Developer Console which format it accepts for your app.
- `distribution: "store"` tells EAS the build is for production distribution. Use it for the PICO Store as you would for Google Play.

## 2. Secrets

Plugin options that come from environment variables (`PICO_APP_ID`, `PICO_PLATFORM_APP_ID`, `PICO_PLATFORM_APP_KEY`, the IAP merchant and pay keys, and their `_FOREIGN` siblings) must be set when prebuild and Gradle run.

### EAS environment variables

Use these for hosted builds.

```bash
eas env:set --name PICO_PLATFORM_APP_ID --value xxxxxx --environment production --visibility secret
eas env:set --name PICO_PLATFORM_APP_KEY --value xxxxxx --environment production --visibility secret
eas env:set --name PICO_MERCHANT_ID --value xxxxxx --environment production --visibility secret
eas env:set --name PICO_PAY_KEY --value xxxxxx --environment production --visibility secret
```

EAS sets these in builds for that environment. Your `app.config.ts` reads them from `process.env`, as [`example/app.config.ts`](../example/app.config.ts) does.

### `.env` files

For `eas build --local`, keep a `.env.production` that the build reads. Never commit this file.

If the app ID is missing at build time, the build still succeeds and the `@expo-pico/core` doctor reports `identity.missing`. That finding has severity `info`, so `--fail-on-warning` does not fail on it. Read the doctor output, or check for the id in its JSON:

```bash
npx expo-pico-doctor --json
```

Without the ID, Platform Service calls fail at runtime, and an immersive PICO OS 5 app can be closed at launch by the headset's entitlement service (see [PICO launch requirements](./PICO-ENTITLEMENT-BLOCKS-LAUNCH.md)).

## 3. Signing

The build is signed with a standard Android keystore. EAS generates one on the first build, or you can manage it yourself:

```bash
eas credentials
```

- Generate a new Android Keystore.
- One keystore is enough for both flavors. Set credentials per profile only if `mobile` and `pico` need separate keystores.
- Back up the keystore. Android accepts an update only when it is signed with the same key as the installed app.

For an app with several developers, store the keystore and its password in a shared secret manager and import them into EAS with `eas credentials --platform android`.

## 4. PICO Developer Platform

EAS builds the APK or AAB and PICO distributes it. You need separate PICO developer credentials:

1. Register at [developer.picoxr.com](https://developer.picoxr.com/).
2. Create an app to get `PICO_PLATFORM_APP_ID` + `PICO_PLATFORM_APP_KEY`. Add both as EAS environment variables (§2).
3. If you need IAP, set up merchant account and billing keys in the PICO Developer Console.
4. For the Global region, create a second app record and populate `platformService.foreign.*` fields in `app.config.ts`.

### Submission

`eas submit` has no PICO Store target. Upload the build by hand:

1. Build: `eas build --profile production-pico`.
2. Download the resulting AAB from EAS.
3. Upload via the PICO Developer Console → app → release → upload build.
4. Attach release notes, screenshots, etc.
5. Submit for review.

## 5. Verifying the build

After EAS produces the APK or AAB, check that the merged manifest has the PICO entries before you submit:

```bash
# Inspect the merged manifest
aapt dump xmltree path/to/app.apk AndroidManifest.xml > /tmp/merged-manifest.xml

# Check launcher contract
grep -E 'pvr\.app\.type|IMMERSIVE_HMD|com\.pico\.intent\.category\.VR' /tmp/merged-manifest.xml

# Check Platform SDK identity
grep -E 'UnityAuthInterface|PicoSDKBrowser' /tmp/merged-manifest.xml

# Check OpenXR loader + ABI
grep libopenxr_loader.so /tmp/merged-manifest.xml
aapt dump badging path/to/app.apk | grep native-code
```

If an entry you expected is missing, rerun `npx expo prebuild --clean` + `npx expo-pico-doctor` before rebuilding.

## 6. CI recipes

### GitHub Actions: build on tag

```yaml
name: EAS Build

on:
  push:
    tags: ['v*']

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22.18.0, cache: yarn }
      - run: yarn install --frozen-lockfile

      - name: Verify plugin config
        run: npx expo-pico-doctor --project example --fail-on-warning

      - uses: expo/expo-github-action@v8
        with:
          eas-version: latest
          token: ${{ secrets.EXPO_TOKEN }}

      - run: eas build --profile production-pico --non-interactive --platform android
```

### GitHub Actions: prerelease on `main`

Same as above with the trigger changed to `push: branches: [main]` and `--profile preview-pico`.

## 7. Troubleshooting

| Problem                                                                                                                                               | Cause                                                                                                                                                                           | Fix                                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `eas build` fails with `Task :app:assemblePicoDebug not found`                                                                                        | `@expo-pico/core` plugin not listed, or `buildVariant` is `'mobile'`.                                                                                                           | Add the plugin, set `buildVariant: 'pico'` or `'dual'`.                                                                                                                                 |
| PPS Platform SDK calls (account, IAP, social, leaderboards, achievements, notifications, subscription, rooms) return `SERVICE_UNAVAILABLE` at runtime | `picoDebug` was built with Gradle unable to reach `https://artifact.bytedance.com/repository/Volcengine/`, or the active flavor is `mobile`, or the host is not a PICO headset. | PPS dependencies (`com.pico.pps:platform-service-*`) resolve from public Maven. Confirm network access during the Gradle build, the `picoDebug` variant and a PICO headset as the host. |
| An import of `createSpatialAnchor`, `getSceneMesh` or `addFaceListener` from `@expo-pico/spatial` fails                                               | These exports were removed. PICO Spatial SDK 6.3.4 has no anchor, scene mesh or face tracking API.                                                                              | See [Migrating to 3.0](./MIGRATING-TO-3.0.md).                                                                                                                                          |
| Programmatic `setPassthrough()` or `pulseHaptic()` rejects with `SERVICE_UNAVAILABLE`                                                                 | The call ran outside the immersive scene, or the app has no Viro OpenXR renderer. These calls go to the renderer's view and need no AAR.                                        | Call them from the scene registered with `registerImmersiveScene()`, after `enterImmersiveScene()`.                                                                                     |
| `pulseHaptic()` rejects with `NOT_SUPPORTED`                                                                                                          | The linked Viro renderer has no `ViroViewOpenXR.triggerHaptic`. The `@reactvision/react-viro` 3.6.0 renderer has none, and no `setFoveationLevel` either.                       | Build with a renderer that has it, such as the `mikevocalz/virocore` fork.                                                                                                              |
| `pvr.app.type` missing from merged manifest                                                                                                           | `appType: '2d'` or `buildVariant: 'mobile'` is set.                                                                                                                             | Set `appType: 'vr'` and `buildVariant: 'pico'`.                                                                                                                                         |
| APK installs but PICO launcher doesn't enumerate it as immersive                                                                                      | Missing launcher contract.                                                                                                                                                      | Run `expo-pico-doctor`; confirm OpenXR `IMMERSIVE_HMD` category lands in merged manifest (§5).                                                                                          |
| 32-bit ABI slice included in the AAB                                                                                                                  | `ndkAbiFilters: false` (explicit opt-out).                                                                                                                                      | Flip to `true` unless you have a specific reason to ship armeabi-v7a.                                                                                                                   |
| `System.loadLibrary("openxr_loader")` fails at runtime                                                                                                | `<uses-native-library>` not emitted.                                                                                                                                            | Confirm `openXrLoaderDeclaration: true`; `targetSdkVersion >= 31` requires the declaration.                                                                                             |

## Links

- [Quickstart](./QUICKSTART.md): first-time setup
- [README](../README.md): package overview
- [EAS Build docs](https://docs.expo.dev/build/introduction/)
- [PICO Developer Platform](https://developer.picoxr.com/)
