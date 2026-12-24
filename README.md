<div align="center">

# expo-pico

**Build an Expo app for PICO headsets with config plugins, Nitro Modules and Viro on OpenXR.**

[Documentation](https://mikevocalz.github.io/expo-pico/)

[![CI](https://github.com/mikevocalz/expo-pico/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/mikevocalz/expo-pico/actions/workflows/ci.yml)
![Expo SDK 59](https://img.shields.io/badge/Expo%20SDK-59-000020)
![React Native 0.89.1](https://img.shields.io/badge/React%20Native-0.89.1-61dafb)
![Nitro Modules V1 nightly 145](https://img.shields.io/badge/Nitro%20Modules-V1%20nightly%20145-black)
![PICO Spatial SDK 6.3.4](https://img.shields.io/badge/PICO%20Spatial%20SDK-6.3.4-black)
![PICO CLI 1.0.1](https://img.shields.io/badge/PICO%20CLI-1.0.1-black)

</div>

## What it is

expo-pico is a set of Expo config plugins and Nitro Modules (V1) that build an Expo SDK 59 Android app for PICO headsets from `app.config.ts`. `@expo-pico/core` writes the manifest, the `pico` product flavor and the launcher contract at prebuild, so the Android project is generated and not edited by hand. The other packages bridge PICO platform services and the PICO Spatial SDK. The example app renders with `@reactvision/react-viro` 3.6.0 through OpenXR.

The packages are not on npm. They install from GitHub release branches ([docs/INSTALL-FROM-GITHUB.md](docs/INSTALL-FROM-GITHUB.md)).

Nothing in the current build has been run on a PICO headset or on the PICO emulator. CI builds the app and runs the tests; the [acceptance dashboard](docs/ACCEPTANCE-DASHBOARD.md) says what that proves for each of the 20 acceptance items.

## What is verified and how

| Check                    | What it covers                                                                                                                                                                                                                       | Where                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Built in CI              | The example app compiles and links for the `mobile`, `quest` and `pico` flavors. The `pico` APK is checked for ABI, manifest entries, the OpenXR loader and 16 KB alignment.                                                         | `example-android` and `example-android-pico` jobs in [ci.yml](.github/workflows/ci.yml) |
| Unit-tested              | Jest tests for the plugins and bridges, Node tests for the scripts and the automation layer, JVM tests for the Viro view bridge and App Function call handling, pack-content tests, and a contract test against the pinned PICO CLI. | `verify`, `pico-cli-contract` and `example-android-pico` jobs                           |
| Installed for real       | The official PICO agent skills, installed into an empty `HOME` and verified.                                                                                                                                                         | `pico-agent-skills` job                                                                 |
| Not yet run on a headset | Install, launch and every runtime call: passthrough, hand tracking, platform services, Spatial SDK windows, App Functions. The same holds for the PICO OS 6 emulator.                                                                | [docs/ACCEPTANCE-DASHBOARD.md](docs/ACCEPTANCE-DASHBOARD.md)                            |

The automation tests that involve a device use recorded CLI payloads with invented device content, and say "mocked device" or "mocked emulator" in their titles. A passing mocked test is not a device result.

[docs/VIRO-PICO-RELEASE-EVIDENCE.md](docs/VIRO-PICO-RELEASE-EVIDENCE.md) is the dated evidence ledger for an earlier revision. Its on-device gate (G5) is recorded as BLOCKED.

## Quick start

This builds the example app's `pico` APK from a clean clone, with the commands the `example-android-pico` CI job runs. It needs no headset.

You need Node 22.18.0 or newer, Yarn 1.22.22, JDK 17, Python 3, and an Android SDK with NDK 28.2.13676358 and CMake 3.22.1.

```bash
git clone https://github.com/mikevocalz/expo-pico.git
cd expo-pico
yarn install --frozen-lockfile
bash scripts/install-eskiuc.sh       # pinned eskiuc into ~/.local, checksum verified
export PICO_APP_ID=<your registered app ID>   # optional; leave unset to build without one
yarn example:prebuild:android
yarn example:assemble:pico           # builds the APK, then checks 16 KB alignment
yarn pico:artifact --json            # ABI, manifest, OpenXR loader, alignment
```

The APK is `example/android/app/build/outputs/apk/pico/debug/app-pico-debug.apk`. The build works without `PICO_APP_ID`. A placeholder such as `your-pico-app-id` or `1234567` stops prebuild with an error that names the option. PICO OS 5 closes an immersive app whose ID is not registered for its package ([docs/PICO-ENTITLEMENT-BLOCKS-LAUNCH.md](docs/PICO-ENTITLEMENT-BLOCKS-LAUNCH.md)), so a device run needs the ID from the PICO Developer Console.

With a headset connected over ADB, `yarn pico:run --device SERIAL` builds, installs, launches and scans the log. That path has not been run on hardware yet.

To add the packages to your own Expo app, or to start from the template, follow [docs/QUICKSTART.md](docs/QUICKSTART.md).

## Packages

| Package                                                                  | What it does                                                                                                 |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| [`@expo-pico/core`](packages/expo-pico-core/README.md)                   | Config plugin, flavors, launcher contract, XR runtime calls through Viro, App Functions, `expo-pico-doctor`. |
| [`@expo-pico/spatial`](packages/expo-pico-spatial/README.md)             | PICO Spatial SDK 6.3.4: window containers, Full Space, eye gaze and body tracking.                           |
| [`@expo-pico/account`](packages/expo-pico-account/README.md)             | Sign-in, user info and tokens.                                                                               |
| [`@expo-pico/iap`](packages/expo-pico-iap/README.md)                     | Products, purchases and consumption.                                                                         |
| [`@expo-pico/subscription`](packages/expo-pico-subscription/README.md)   | Subscription products and status.                                                                            |
| [`@expo-pico/achievements`](packages/expo-pico-achievements/README.md)   | Achievement definitions, progress and unlocks.                                                               |
| [`@expo-pico/leaderboards`](packages/expo-pico-leaderboards/README.md)   | Leaderboard entries and score writes.                                                                        |
| [`@expo-pico/social`](packages/expo-pico-social/README.md)               | Friends, presence, invites and the system social flows.                                                      |
| [`@expo-pico/rooms`](packages/expo-pico-rooms/README.md)                 | Read-only friends-and-rooms discovery.                                                                       |
| [`@expo-pico/notifications`](packages/expo-pico-notifications/README.md) | PICO push registration.                                                                                      |
| [`@expo-pico/app-kit`](packages/expo-pico-app-kit/README.md)             | Boot probe, capability cache and wrappers over the other packages. Voice on Fishjam, storage on MMKV.        |
| [`expo-pico-template`](packages/expo-pico-template/README.md)            | Starter app with `@expo-pico/core` configured.                                                               |

PICO publishes no client for RTC, player cloud storage, room mutations or matchmaking, so no package exposes them. `@expo-pico/rtc` and `@expo-pico/storage` were deleted; [docs/MIGRATING-TO-3.0.md](docs/MIGRATING-TO-3.0.md) lists every removed API and what to use instead.

## Automation

`yarn pico:*` wraps the pinned PICO CLI (`@picoxr/pico-cli@1.0.1`). Every command takes `--json` and exits with a fixed code: 0 ok, 1 check failed, 2 usage error, 3 environment not ready, 4 no device, 5 CLI failure, 6 unsupported for an Expo/Viro app, 70 internal error. [docs/PICO-CLI-AUTOMATION.md](docs/PICO-CLI-AUTOMATION.md) has the flags and the JSON shape of each.

| Command                    | What it calls                                                               | Needs a device?                        |
| -------------------------- | --------------------------------------------------------------------------- | -------------------------------------- |
| `pico:env`                 | `java`, `adb`, `pico-cli --version`, `pico-cli doctor`, the Nitro peer test | no                                     |
| `pico:devices`             | `device list`, `device info`, `device props`                                | no (lists nothing without one)         |
| `pico:project`             | `project detect`, `project compat`                                          | no                                     |
| `pico:build`               | `yarn example:assemble:pico`                                                | no                                     |
| `pico:artifact`            | `aapt2 dump xmltree`, `scripts/verify-16kb-alignment.py`                    | no                                     |
| `pico:compare`             | none; compares two PNG files                                                | no                                     |
| `pico:install`             | `app install`                                                               | yes                                    |
| `pico:launch`              | `app launch`, `app info`                                                    | yes                                    |
| `pico:run`                 | target check, build, `aapt2` XR-mode check, install, launch, log scan       | yes                                    |
| `pico:logs`                | `app logcat`, `log --buffer crash`                                          | yes, or `--from-file`                  |
| `pico:screenshot`          | `capture screenshot`                                                        | yes                                    |
| `pico:perf`                | `perf doctor check`, `perf trace record`, `perf trace analysis`             | yes, or `--metrics`                    |
| `pico:accessibility`       | `interact query`                                                            | yes                                    |
| `pico:interact`            | `interact act`, `interact query`, `capture screenshot`                      | yes                                    |
| `pico:emulator`            | `emulator list`, `start`, `stop`, `status`, `log`, `config`, `input`        | an emulator, except `list` and `start` |
| `pico:app-function`        | `app-function list`, `cmd app_function execute-app-function`                | yes, Android 16                        |
| `pico:acceptance:emulator` | `pico:env`, `emulator start`, the `pico:run` steps, screenshot, interact    | starts one                             |
| `pico:acceptance:device`   | `pico:env`, `device list`, the `pico:run` steps, screenshot, interact       | yes, a headset                         |

`pico-cli accessibility` in contract mode and `pico-cli scene-inspector` are native Spatial SDK features. For this app the automation returns a typed "unsupported for Expo/Viro" result and exits 6.

## Agent skills

PICO publishes agent skills for its CLI. This repository does not copy them: the pinned CLI installs them per user, and `scripts/pico/skills-manifest.json` records which apply to an Expo, Viro and OpenXR app. 12 do. The 21 native Spatial SDK skills are refused for this repository.

```bash
yarn pico:skills:verify --host claude-code     # or codex, cursor
yarn pico:skills:install --host claude-code --region row
yarn pico:skills:list
```

[docs/PICO-AGENT-SKILLS.md](docs/PICO-AGENT-SKILLS.md) lists each skill with the task it goes with.

## Targets

| Target                                                  | `xrMode`    | Status                                                                                             |
| ------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------- |
| PICO OS 5 headset (PICO 4, 4 Ultra, 4 Ultra Enterprise) | `pico-os5`  | CI builds the APK. `yarn pico:acceptance:device` has not been run.                                 |
| PICO OS 6 emulator                                      | `pico-swan` | CI builds the APK. `yarn pico:acceptance:emulator` has not been run. No CI job starts an emulator. |
| PICO OS 6 headset (Project Swan)                        | `pico-swan` | CI builds the APK. Not run on a headset.                                                           |

PICO OS 5 hardware and the PICO OS 6 emulator are separate targets, and an emulator result is never hardware evidence. `yarn pico:devices` refuses to pair an OS 5 headset with `pico-swan` or an emulator with `pico-os5`.

The emulator runs on Apple Silicon macOS 14 or newer and on Windows, not on Linux, which is why CI has no emulator job.

Tracking, controller input, passthrough, real frame timing, thermal behaviour and the entitlement check need a physical headset. [docs/EMULATOR-AND-ACCEPTANCE.md](docs/EMULATOR-AND-ACCEPTANCE.md) walks through both acceptance runs.

## Version constraints

- Expo SDK 59 (`expo` ~59.0.7), React Native 0.89.1, React 19.3.0. New Architecture only. Android only.
- `react-native-nitro-modules` 1.0.0-nightly.145.g8bde43445887, pinned exactly in every package.
- `@reactvision/react-viro` 3.6.0. Its peer range is Expo 58 and React Native 0.88 (`expo >=58.0.0 <59.0.0`, `react-native >=0.88.0 <0.89.0`), so installing it beside Expo 59 raises a peer warning. CI builds the combination; it has not been run on a headset.
- Published react-viro 3.6.0 has no haptics or foveation method. `capabilities.controllers.triggerHaptic()` and `capabilities.display.setFoveationLevel()` need the `mikevocalz/virocore` fork and reject with `NOT_SUPPORTED` without it.
- App Functions need Android 16 (API 36), which means PICO OS 6. PICO OS 5 ignores the declaration.
- PICO Spatial SDK 6.3.4, added by the `@expo-pico/spatial` plugin when `enableSpatialSdk` is true.
- 16 KB page alignment: `@expo-pico/core` overlays the Khronos `libopenxr_loader.so` 1.1.65. One PICO library, `libpxrplatformloader4j.so`, is 4 KB aligned and allowlisted; achievements and leaderboards need it. The other 4 KB loader, `libpxrplatformloader.so`, is left out of the `pico` and `dual` APKs because nothing loads it ([docs/PPS-16KB-BLOCKER.md](docs/PPS-16KB-BLOCKER.md)).
- Capability options (`handTracking`, `eyeTracking`, `bodyTracking`, `spatialData`, `sceneUnderstanding`, `sceneMesh`) write the PICO runtime `<application>` meta-data next to their permissions. The [core README](packages/expo-pico-core/README.md#hardware-capability-declarations) has the names.
- Node 22.18.0 or newer and Yarn 1.22.22 for this repository.

[docs/DEPENDENCY-AUDIT.md](docs/DEPENDENCY-AUDIT.md) lists what each dependency is pinned to and why, with the native build settings.

Major versions are pending. The changesets in `.changeset/` remove APIs from core, spatial, account, iap, subscription, social, rooms, leaderboards and app-kit, and every package is still at 2.0.0. The `Version Packages` workflow fails on each merge to `main` until the repository setting "Allow GitHub Actions to create and approve pull requests" is turned on, so the version pull request is not opened automatically. The `Release branches` workflow does run and updates the `release/<name>` branches.

## Docs

The [documentation site](https://mikevocalz.github.io/expo-pico/) is built from the files below. [docs/README.md](docs/README.md) is the full index.

| Start here                                                      |                                                       |
| --------------------------------------------------------------- | ----------------------------------------------------- |
| [Quickstart](docs/QUICKSTART.md)                                | From a new Expo project to a PICO build.              |
| [Install from GitHub](docs/INSTALL-FROM-GITHUB.md)              | The release branch for each package and its peers.    |
| [Viro on PICO](docs/VIRO-PICO-INTEGRATION.md)                   | Rendering with react-viro through OpenXR.             |
| [App Functions](docs/APP-FUNCTIONS.md)                          | Declaring and calling App Functions on PICO OS 6.     |
| [PICO CLI automation](docs/PICO-CLI-AUTOMATION.md)              | Every `yarn pico:*` command.                          |
| [PICO agent skills](docs/PICO-AGENT-SKILLS.md)                  | Installing and verifying the official skills.         |
| [Emulator and acceptance runs](docs/EMULATOR-AND-ACCEPTANCE.md) | The two acceptance scripts, step by step.             |
| [Acceptance dashboard](docs/ACCEPTANCE-DASHBOARD.md)            | Status and evidence for the 20 acceptance items.      |
| [Migrating to 3.0](docs/MIGRATING-TO-3.0.md)                    | Every removed API and its replacement.                |
| [Example app](docs/EXAMPLE-APP.md)                              | The example's flavors, layout and Meta Horizon build. |
| [EAS Build](docs/EAS.md)                                        | Build profiles, secrets, signing and submission.      |
| [FAQ](docs/FAQ.md)                                              | Why Expo, why Android only, which renderer.           |

## Contributing

```bash
yarn install --frozen-lockfile
yarn build
yarn prettier:check
yarn lint
yarn typecheck
yarn test
yarn test:scripts
yarn test:pack
```

[CONTRIBUTING.md](CONTRIBUTING.md) has the rules for changes and what a pull request must show. The docs site is a separate npm project in [docs-site/](docs-site/README.md).
