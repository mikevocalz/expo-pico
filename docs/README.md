# expo-pico documentation

Guides and reference for building an Expo SDK 59 app for PICO headsets with expo-pico.

These files are the source of the documentation site. `docs-site/scripts/sync-docs.mjs` builds each site page from the Markdown file listed here, so there is one copy to edit. This index works directly on GitHub even when the site is not published.

## What is verified

CI compiles and links the example for all three flavors. The maintainer confirmed that both the 360° video and floating screen played real Mux streams on a headset in [PR #72](https://github.com/mikevocalz/expo-pico/pull/72#device--hardware-evidence). Full device and emulator acceptance is still outstanding. The [acceptance dashboard](ACCEPTANCE-DASHBOARD.md) tracks both kinds of evidence.

## Getting started

| Page                                          | What it covers                                                 |
| --------------------------------------------- | -------------------------------------------------------------- |
| [Quickstart](QUICKSTART.md)                   | From a new Expo project to a PICO build.                       |
| [Install from GitHub](INSTALL-FROM-GITHUB.md) | The release branch for each package, its peers, and pinning.   |
| [Testing on PICO](TESTING-ON-PICO.md)         | Unit tests, the PICO emulator and a headset, in that order.    |
| [FAQ](FAQ.md)                                 | Why Expo, why Android only, which renderer, how versions work. |

## Guides

| Page                                                                      | What it covers                                                    |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| [Viro on PICO](VIRO-PICO-INTEGRATION.md)                                  | Rendering with `@reactvision/react-viro` through OpenXR.          |
| [Migrating from Viro on Quest](MIGRATING-FROM-VIRO.md)                    | Porting a Viro Quest app to the `pico` flavor.                    |
| [App Functions](APP-FUNCTIONS.md)                                         | Declaring and calling App Functions on PICO OS 6.                 |
| [Spatial layout on PICO OS 6](PICO-SPATIAL-LAYOUT-6.md)                   | Window containers and Full Space with `@expo-pico/spatial`.       |
| [Nitro Modules on Android](NITRO-ANDROID.md)                              | How the Nitro bridges are built and linked.                       |
| [Example app](EXAMPLE-APP.md)                                             | The example's flavors, layout and Meta Horizon build.             |
| [EAS Build](EAS.md)                                                       | Build profiles, secrets, signing and store submission.            |
| [An unregistered app ID blocks launch](PICO-ENTITLEMENT-BLOCKS-LAUNCH.md) | Why PICO OS 5 closes an immersive app whose ID is not registered. |

## Persona call

| Page                                                                         | What it covers                                                                     |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [Persona call setup](PERSONA-CALL-SETUP.md)                                  | Settings and the three ways to run a call: AI direct, AI over Fishjam, two people. |
| [Gaussian avatars](GAUSSIAN-AVATARS.md)                                      | Avatar files, how they load and render through Viro, and the splat budget.         |
| [YouTube in the spatial screen](YOUTUBE-IN-THE-SPATIAL-SCREEN.md)            | Playing a YouTube playlist through the Mux media gateway.                          |
| [Experience 04: spatial persona call](EXPERIENCE-04-SPATIAL-PERSONA-CALL.md) | The call's architecture, server contract and motion-packet format.                 |

## Packages

Each package README is the reference for its API.

| Package                                                                     | What it does                                                        |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| [`@expo-pico/core`](../packages/expo-pico-core/README.md)                   | Config plugin, flavors, XR runtime calls, `expo-pico-doctor`.       |
| [`@expo-pico/spatial`](../packages/expo-pico-spatial/README.md)             | PICO Spatial SDK windows, Full Space, eye gaze, body tracking.      |
| [`@expo-pico/account`](../packages/expo-pico-account/README.md)             | Sign-in, user info and tokens.                                      |
| [`@expo-pico/iap`](../packages/expo-pico-iap/README.md)                     | Products, purchases and consumption.                                |
| [`@expo-pico/subscription`](../packages/expo-pico-subscription/README.md)   | Subscription products and status.                                   |
| [`@expo-pico/achievements`](../packages/expo-pico-achievements/README.md)   | Achievement definitions, progress and unlocks.                      |
| [`@expo-pico/leaderboards`](../packages/expo-pico-leaderboards/README.md)   | Leaderboard entries and writes.                                     |
| [`@expo-pico/social`](../packages/expo-pico-social/README.md)               | Friends, presence, invites and system social flows.                 |
| [`@expo-pico/rooms`](../packages/expo-pico-rooms/README.md)                 | Read-only friends-and-rooms discovery.                              |
| [`@expo-pico/notifications`](../packages/expo-pico-notifications/README.md) | PICO push registration.                                             |
| [`@expo-pico/app-kit`](../packages/expo-pico-app-kit/README.md)             | Boot probe and wrappers over the other packages; voice and storage. |
| [`expo-pico-template`](../packages/expo-pico-template/README.md)            | Starter app.                                                        |

## Automation and agent skills

| Page                                          | What it covers                                                       |
| --------------------------------------------- | -------------------------------------------------------------------- |
| [PICO CLI automation](PICO-CLI-AUTOMATION.md) | Every `yarn pico:*` command, its JSON output and exit codes.         |
| [PICO agent skills](PICO-AGENT-SKILLS.md)     | Installing and verifying the official PICO skills for coding agents. |

## Targets and acceptance

| Page                                                       | What it covers                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------------- |
| [Acceptance dashboard](ACCEPTANCE-DASHBOARD.md)            | The 20 acceptance items with status and evidence.                   |
| [Emulator and acceptance runs](EMULATOR-AND-ACCEPTANCE.md) | Running the acceptance scripts on the emulator and on a headset.    |
| [Release evidence](VIRO-PICO-RELEASE-EVIDENCE.md)          | The dated evidence ledger for the Viro and Expo-PICO pull requests. |

## Reference

| Page                                                                  | What it covers                                                             |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| [PPS API surface](PPS-API-SURFACE.md)                                 | Which PICO platform service calls each package reaches.                    |
| [PPS artifacts](PPS-ARTIFACTS.md)                                     | The Maven coordinates and versions the Gradle plugin adds.                 |
| [PPS 16 KB blocker](PPS-16KB-BLOCKER.md)                              | The one PICO library that is still 4 KB aligned, and why.                  |
| [Dependency audit](DEPENDENCY-AUDIT.md)                               | What each dependency is pinned to and why, with the native build settings. |
| [ADR 0001: spatial shell](adr/0001-spatial-shell-rail-main-detail.md) | The rail, main panel and detail panel layout decision.                     |
| [Contributing](../CONTRIBUTING.md)                                    | Setup, checks and pull request rules.                                      |

## Migration

| Page                                          | What it covers                                          |
| --------------------------------------------- | ------------------------------------------------------- |
| [Migrating to 3.0](MIGRATING-TO-3.0.md)       | Every removed API, by package, and what to use instead. |
| [Eskiu migration](ESKIU-MIGRATION.md)         | Moving native code to the Eskiu runtime.                |
| [Viro Eskiu ABI](migration/viro-eskiu-abi.md) | The ABI between Viro and the Eskiu runtime.             |

## Internal notes

[HANDOFF.md](HANDOFF.md) and [PPS-WIRING-GAPS.md](PPS-WIRING-GAPS.md) are dated working notes. They stay in the repository and are not pages on the site.
