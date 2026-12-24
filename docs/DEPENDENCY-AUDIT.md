# Dependency and native-integration audit

Audit date: 2026-12-23. Baseline: `main` at `1ba478aa`. Registry state is npm and
`https://artifact.bytedance.com/repository/Volcengine/` on that date.

Nothing here was run on a headset or an emulator. Native results come from CI's
`example-android`, `example-android-pico` and `release-consumer` jobs.

To repeat the audit:

```sh
yarn install
(cd example && npx expo install --check && npx expo-doctor)
npm view <package> dist-tags          # per package
yarn test:scripts                     # runs scripts/dependency-invariants.test.mjs
```

## Upgrades

| Package                        | Was                                                        | Now                                                        | Decision | Evidence                                                                                                             |
| ------------------------------ | ---------------------------------------------------------- | ---------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------- |
| `expo`                         | 59.0.3                                                     | 59.0.7                                                     | upgrade  | `npm view expo dist-tags` (`next`); `npx expo install --check` clean                                                 |
| `expo-modules-core`            | 59.0.3                                                     | 59.0.6                                                     | upgrade  | `expo/bundledNativeModules.json`; patch `expo-modules-core@59.0.6.patch` still applies                               |
| `expo-router`                  | 59.0.3                                                     | 59.0.7                                                     | upgrade  | `expo/bundledNativeModules.json`                                                                                     |
| `expo-constants`               | 59.0.0                                                     | 59.0.1                                                     | upgrade  | `expo/bundledNativeModules.json`; patch `expo-constants@59.0.1.patch` still applies                                  |
| `expo-asset`                   | 59.0.1                                                     | 59.0.2                                                     | upgrade  | `expo/bundledNativeModules.json`                                                                                     |
| `expo-file-system`             | 59.0.2                                                     | 59.0.3                                                     | upgrade  | `expo/bundledNativeModules.json`                                                                                     |
| `expo-linking`                 | 59.0.0                                                     | 59.0.1                                                     | upgrade  | `expo/bundledNativeModules.json`                                                                                     |
| `@expo/config-plugins`         | 59.0.2                                                     | 59.0.4                                                     | upgrade  | version `expo@59.0.7` depends on                                                                                     |
| `babel-preset-expo`            | 59.0.3                                                     | 59.0.6                                                     | upgrade  | version `expo@59.0.7` depends on                                                                                     |
| `@babel/core`                  | ^7.29.0                                                    | ^7.29.7                                                    | upgrade  | `npx expo install --check` asked for it                                                                              |
| `@picoxr/pico-cli`             | 1.0.0                                                      | 1.0.1                                                      | upgrade  | `yarn test:pico-contract` 28 of 28 against 1.0.1; `pico-cli-contract` and `pico-agent-skills` CI jobs                |
| `jest`                         | 29.7.0                                                     | 30.5.2                                                     | upgrade  | major. 1139 of 1139 tests pass before and after; no removed matcher alias or CLI flag is used                        |
| `@types/jest`                  | 29.5.14                                                    | 30.0.0                                                     | upgrade  | follows `jest`                                                                                                       |
| `eslint`                       | 8.57.1                                                     | 9.39.5                                                     | upgrade  | major. 8.x is end of life. `.eslintrc.js` became `eslint.config.js`; `yarn lint` passes and still reports violations |
| `turbo`                        | 2.11.16                                                    | 2.11.17                                                    | upgrade  | patch                                                                                                                |
| `zustand`                      | 5.1.0                                                      | 5.1.1                                                      | upgrade  | patch                                                                                                                |
| `@changesets/cli`              | ^2.27.0 (lock 2.30.0)                                      | ^2.31.1                                                    | upgrade  | `yarn changeset status` exits 0                                                                                      |
| `semver`                       | transitive                                                 | ^7.7.4 devDependency                                       | declare  | imported by `scripts/dependency-invariants.test.mjs`; `yarn.lock` already resolved 7.7.4                             |
| Gradle fallbacks (10 packages) | AGP 8.9.1, Kotlin 2.1.20, compileSdk 36, NDK 27.1.12297006 | AGP 9.2.1, Kotlin 2.3.21, compileSdk 37, NDK 28.2.13676358 | align    | `node_modules/react-native/gradle/libs.versions.toml`                                                                |
| CI NDK install                 | `ndk;27.1.12297006`                                        | `ndk;28.2.13676358`                                        | align    | the last green `example-android` log showed Gradle downloading 28.2.13676358 while 27.1 sat unused                   |

Already at the newest release that fits, so unchanged: `react-native` 0.89.1,
`@react-native/eslint-config` 0.89.1, `prettier` 3.10.3, `ts-jest` 29.4.15,
`eslint-config-prettier` 10.2.0, `@types/node` 26.6.12, `@types/react` 19.3.4,
`react-native-screens` 4.31.0, `react-native-safe-area-context` 5.11.1,
`react-native-svg` 15.16.2, `react-native-mmkv` 4.3.2,
`react-native-permissions` 5.7.1, `@fishjam-cloud/react-native-client` 0.32.0,
`@metavr/*` 1.1.0, `expo-horizon-core` 59.0.0, `@reactvision/react-viro` 3.6.0,
`expo-status-bar` 59.0.0, the Nitro packages at
`1.0.0-nightly.145.g8bde43445887`, every `com.pico.pps` artifact and the PICO
Spatial SDK at 6.3.4.

## Removed

| Removed                                                             | Evidence it was dead                                                                           |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `eslint-plugin-prettier` (root)                                     | no config referenced `plugin:prettier` or the `prettier/prettier` rule; `yarn lint` unchanged  |
| `expo-modules-core` as a direct dependency (example, template)      | `expo-doctor`: "should not be installed directly"; it arrives through `expo`                   |
| `expo-status-bar` (template)                                        | no import in the template                                                                      |
| `@expo/config-plugins` devDependency (`@expo-pico/account`)         | the package has no config plugin and no import of it                                           |
| `packages/__jest_stubs__/expo-modules-core.js` and its mapping      | no test resolved it after the direct dependency went; 1139 tests still pass                    |
| `.github/workflows/sdk58-lock-refresh.yml`, `format-foundation.yml` | triggered only on `codex/pico-cli-bridge`, merged as PR #1 on 2026-10-01                       |
| nested `react-native-get-random-values@1.11.0`                      | `expo-doctor` duplicate-native-module warning; root `resolutions` pins 2.1.0 (see constraints) |
| `libpxrplatformloader.so` from the pico APK                         | nothing loads it; [PPS-16KB-BLOCKER.md](./PPS-16KB-BLOCKER.md)                                 |

Added where a dependency was used but undeclared: `@expo-pico/app-kit` now
depends on `@expo/config-plugins`, which its exported `plugins/withPicoCompat.js`
and `plugins/withPicoPostpatch.js` require.

`expo-doctor` went from 17 of 20 checks to 20 of 20.

The `rtc` and `storage` packages left the workspace earlier. No script, release
list, issue template or example dependency still names them; the only mentions
are changelog history and the README migration table. Their published branches
`release/rtc` and `release/storage` still exist on the remote and were left in
place.

Kept on purpose although no JavaScript imports them: the example's
`@fishjam-cloud/react-native-client`, `react-freeze`, `react-native-permissions`,
`expo-asset` and `expo-file-system` (autolinking, config and Metro coverage),
and the `nitro-core` devDependencies (`scripts/nitro-peers.test.mjs` requires
them).

## Native build configuration

Expo's Gradle plugin loads React Native's version catalog and puts it on
`rootProject.ext`, so these are the values every app build uses.

| Setting       | Value                                      | Source                                            | Regression check                                                                |
| ------------- | ------------------------------------------ | ------------------------------------------------- | ------------------------------------------------------------------------------- |
| AGP           | 9.2.1                                      | `react-native/gradle/libs.versions.toml`          | `dependency-invariants`: package fallbacks equal the catalog                    |
| Kotlin        | 2.3.21                                     | same                                              | same                                                                            |
| compileSdk    | 37                                         | same                                              | same                                                                            |
| minSdk        | 24                                         | same                                              | same                                                                            |
| NDK           | 28.2.13676358                              | same                                              | same, plus the `ndk;` version CI installs                                       |
| Gradle        | 9.4.1                                      | wrapper Expo prebuild writes                      | `example-android` builds with it                                                |
| ABI           | `arm64-v8a`                                | `PICO_FLAVOR_ABI_FILTERS`, pico and dual flavors  | plugin tests; `pico:artifact` `abi-arm64-v8a` on the built APK                  |
| 16 KB flag    | `-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON` | every package `build.gradle`                      | `dependency-invariants`; `verify:apk:pico` and `verify:apk:quest` on built APKs |
| OpenXR loader | packaged or declared                       | Viro renderer AAR, `openXrLoaderDeclaration`      | `pico:artifact` `openxr-loader`                                                 |
| AGP 9 patches | 4 files                                    | `scripts/patches/android/<pkg>@<version>.patch`   | `dependency-invariants`: each patch names the installed version                 |
| PICO SDK pins | PPS 1.1.x, Spatial 6.3.4                   | `ppsArtifacts.ts`, `withPicoSpatialSdkRuntime.ts` | `dependency-invariants`: `compileOnly` coordinates equal the plugin's versions  |

`@expo-pico/core` also compiles `android/src/appfunctions`, the Android 16 App
Function service. `android.app.appfunctions` is an API 36 package, so it needs
compileSdk 36 or later; the catalog's 37 and the package fallback both satisfy
that. minSdk stays 24: `PicoAppFunctionService` is `@RequiresApi(36)` and
`HybridPicoAppFunctions` checks `Build.VERSION.SDK_INT` before using it. The
directory is listed in the package's `java.srcDirs`, and
`dependency-invariants` fails if any directory under a package's `android/src`
is in no source set. The `<service>` entry (exported, guarded by
`android.permission.BIND_APP_FUNCTION_SERVICE`, action
`android.app.appfunctions.AppFunctionService`) is written to the PICO flavor
manifest only while the `appFunctions` option declares a function;
`withPicoAppFunctions.test.ts` asserts it.

`packages/expo-pico-core/__tests__/gradle-fixture` keeps its own AGP 9.1.0,
compileSdk 36 and Gradle 9.3.1 wrapper. It only evaluates the Gradle text the
plugin generates and does not compile the packages.

## 16 KB page-size alignment

One library in the pico APK is under-aligned, and CI allowlists exactly it:

| Library                     | `PT_LOAD` alignment | Ships in                                         | Status                        |
| --------------------------- | ------------------- | ------------------------------------------------ | ----------------------------- |
| `libpxrplatformloader4j.so` | `0x1000`            | `com.pico.pps:pps_platform_java_base:0.0.1-rc.0` | allowlisted, needed, upstream |
| `libpxrplatformloader.so`   | `0x1000`            | same artifact                                    | excluded from the APK         |

Every other library passes at `0x4000`, and the quest APK has no allowance. The
evidence for both rows is in [PPS-16KB-BLOCKER.md](./PPS-16KB-BLOCKER.md).

## PICO manifest declarations

Checked against the manifest writers in PICO's own SDKs
(`Pico-Developer/PICO-Unity-OpenXR-SDK` `Editor/PICOModifyAndroidManifest.cs`,
`Pico-Developer/PICO-Unity-Integration-SDK` `Editor/PXR_BuildProcessor.cs`) and
the Khronos loader manifest
(`KhronosGroup/OpenXR-SDK-Source` `src/tests/hello_xr/AndroidManifest.xml`).

| Declaration                                                                             | Option                 | Plugin test                        |
| --------------------------------------------------------------------------------------- | ---------------------- | ---------------------------------- |
| meta-data `pvr.app.type`                                                                | `appType`              | `withPicoLauncherActivity.test.ts` |
| meta-data `pvr.app.id`                                                                  | `platformService`      | `withPicoFlavorEntries.test.ts`    |
| `com.picovr.permission.HAND_TRACKING`, `handtracking`, `controller`                     | `handTracking`         | `withPicoCapabilities.test.ts`     |
| `com.picovr.permission.EYE_TRACKING`, `picovr.software.eye_tracking`                    | `eyeTracking`          | same                               |
| `com.picovr.permission.FACE_TRACKING`                                                   | `faceTracking`         | same                               |
| `PICO.swift.feature`                                                                    | `bodyTracking`         | same                               |
| `com.picovr.permission.SPATIAL_DATA`, `enable_spatial_anchor`                           | `spatialData`          | same                               |
| `enable_scene_anchor`                                                                   | `sceneUnderstanding`   | same                               |
| `enable_mesh_anchor`                                                                    | `sceneMesh`            | same                               |
| category `org.khronos.openxr.intent.category.IMMERSIVE_HMD`                             | `appType: 'vr'`        | `withPicoLauncherActivity.test.ts` |
| `org.khronos.openxr.permission.OPENXR`, `OPENXR_SYSTEM`, broker and service `<queries>` | `withPicoOpenXrLoader` | `withPicoFlavorEntries.test.ts`    |

The meta-data rows for hand, eye and body tracking and the three anchor
switches were missing before this audit; the plugin wrote only the permissions.

Not changed, with the reason:

- `enable_vst` is written by the Integration SDK only, not by the OpenXR SDK
  path that Viro's renderer mirrors. `enable_mr_safeguard` and
  `eyetracking_calibration` are per-app settings in PICO's tooling, not
  consequences of a capability.
- `picovr.software.face_tracking`: PICO's writer sets the literal value
  `false/true`, so the right value is not known.
- The plugin also writes names that PICO's public SDK source does not contain:
  `com.picovr.permission.BODY_TRACKING`, `BOUNDARY`, `CONTROLLER`,
  `MOTION_TRACKER`, `com.picovr.payment.BILLING`,
  `com.picovr.platform.permission.SOCIAL`, the `pico.hardware.*` and
  `pico.software.*` features, and the `com.pico.intent.category.VR` and
  `com.picovr.intent.category.VR` categories. Android ignores an unknown
  permission, a feature with `required="false"` and unknown meta-data, so they
  do not block install. Removing them needs a headset to show nothing depends
  on them.
- `pvr.app.type` is written as `mr` for `appType: 'mr'`. PICO's writers only
  ever write `vr`. Device behaviour decides this one.

## Version constraints we cannot remove

| Constraint                                           | Evidence                                                                                                                                                                                                        |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Expo SDK 59 comes from the npm `next` tag            | `npm view expo dist-tags`: `latest` is 58.x, `next` is 59.0.7                                                                                                                                                   |
| `react` stays at 19.3.0                              | React Native 0.89.1's renderer is built for 19.3.0 and `expo/bundledNativeModules.json` pins 19.3.0. 19.3.1 exists on npm                                                                                       |
| `@reactvision/react-viro` 3.6.0 on Expo 59           | newest release. Its peers are `expo >=58.0.0 <59.0.0` and `react-native >=0.88.0 <0.89.0`; the example is outside both. The warning is left visible. See [VIRO-PICO-INTEGRATION.md](./VIRO-PICO-INTEGRATION.md) |
| Nitro pinned to `1.0.0-nightly.145.g8bde43445887`    | it is the current npm `nightly` tag. Generated C++ includes headers from the generating Nitro, so the packages' peer ranges start at the pin (`scripts/nitro-peers.test.mjs`)                                   |
| `libpxrplatformloader4j.so` is 4 KB aligned          | `pps_platform_java_base` has one published version, `0.0.1-rc.0`. [PPS-16KB-BLOCKER.md](./PPS-16KB-BLOCKER.md)                                                                                                  |
| `typescript` stays at 6.0.3                          | `ts-jest` 29.4.15, the newest, peers `typescript >=4.3 <7`. TypeScript 7.1.2 is `latest`                                                                                                                        |
| `eslint` stops at 9.x                                | `@react-native/eslint-config` 0.89.1 peers `eslint ^8.0.0 \|\| ^9.0.0`. ESLint 10.17.0 is `latest`                                                                                                              |
| `@changesets/cli` stays on 2.x                       | 3.x declares `engines.yarn >=4.5.2`; this repo uses Yarn 1.22.22                                                                                                                                                |
| `@babel/core` stays on 7.x                           | Expo 59 asks for `^7.29.7` (`npx expo install --check`)                                                                                                                                                         |
| `resolutions.react-native-get-random-values` = 2.1.0 | `@fishjam-cloud/react-native-client` 0.32.0 pins 1.11.0 exactly, which put a second native module in the app. The resolution has not been exercised on a device                                                 |
| AGP 9 patches for four packages                      | `expo-constants` 59.0.1 and `expo-modules-core` 59.0.6 still use `libraryVariants` and `android.ndkDirectory`; `expo-horizon-core` 59.0.0 and `react-native-permissions` 5.7.1 are unchanged upstream           |

## Checks that fail on regression

`scripts/dependency-invariants.test.mjs`, part of `yarn test:scripts` and so of
CI's `verify` job:

- `yarn.lock` resolves one version of `react`, `react-native`, `expo`,
  `expo-modules-core`, `react-native-nitro-modules`, `nitro-core`, `nitrogen`
  and `react-native-get-random-values`
- every workspace's `expo`, `expo-*` and `@expo/*` dependency is on the
  installed Expo SDK major
- no two workspaces pin different versions of one external dependency
- the example satisfies every peer range of the workspace packages it installs
- each Android patch file names the installed version of its package
- package Gradle fallbacks and the CI NDK equal React Native's version catalog,
  and every package keeps the 16 KB page-size flag
- `compileOnly` PICO SDK coordinates equal the versions the config plugins add
- every directory under a package's `android/src` belongs to a source set, and
  compileSdk is at least the 36 the App Function service needs

Already in place and still covering their part: `scripts/pico-cli.test.mjs`
(one `@picoxr/pico-cli` pin across the wrapper, `package.json`, docs and CI),
`scripts/nitro-peers.test.mjs`, `scripts/android-patches.test.mjs`, and in CI
`yarn verify:apk:pico`, `yarn verify:apk:quest`, `yarn pico:artifact` and the
step that fails when `libpxrplatformloader.so` is packaged or named.
