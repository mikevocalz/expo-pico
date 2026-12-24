# Acceptance dashboard

The 20 acceptance items for expo-pico, each with one status, the code behind it, the tests that cover it, and what is still missing.

> GREEN means code exists AND its relevant tests pass. Hardware-dependent items must remain YELLOW until actual device testing succeeds.

That is the owner's rule, and every status below follows it. Each item has exactly one of three
statuses:

- GREEN — implemented and verified
- YELLOW — implemented but awaiting external validation
- RED — incomplete or failing

CI evidence: run [51510521883](https://github.com/mikevocalz/expo-pico/actions/runs/51510521883) on [`e3f0b30f`](https://github.com/mikevocalz/expo-pico/commit/e3f0b30f), 2026-12-24 (UTC). All eight jobs passed.

Nothing in this work has been run on a PICO headset or on the PICO emulator. CI compiles and links
the Android app for the mobile, quest and pico flavors, runs the unit, script, contract and pack
tests, and installs the agent skills with the real PICO CLI. Every test that involves a device uses
a mocked device, and says so in its title. Where an item is split, the row says so and takes the
lower status.

## Summary

| #   | Item                         | Status                                                | Evidence in one line                                                                                                                           |
| --- | ---------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | PICO CLI 1.0 integration     | GREEN — implemented and verified                      | One pin, `@picoxr/pico-cli@1.0.1`; CI runs the real CLI's `--help` for every subcommand and flag the scripts pass                              |
| 2   | Official agent skills        | GREEN — implemented and verified                      | CI installs the pack with `pico-cli setup` into an empty home and finds all 12 skills for three hosts                                          |
| 3   | Device management            | YELLOW — implemented but awaiting external validation | `pico:devices` is unit-tested against a mocked device; the classification rule has not met a headset                                           |
| 4   | Build/install/launch         | YELLOW — implemented but awaiting external validation | Split: CI builds the APK; install and launch are mocked-device tests only                                                                      |
| 5   | Emulator workflows           | YELLOW — implemented but awaiting external validation | `pico:emulator` is unit-tested against a mocked emulator; no emulator has been started                                                         |
| 6   | Screenshot and capture       | YELLOW — implemented but awaiting external validation | Split: `pico:compare` is fully tested without a device; `pico:screenshot` is mocked-device only                                                |
| 7   | Logs and debugging           | YELLOW — implemented but awaiting external validation | Split: the log scanner is tested on a saved file; collecting from a device is mocked-device only                                               |
| 8   | Performance tooling          | YELLOW — implemented but awaiting external validation | Baseline comparison is tested; no trace has been recorded, so the metric names are unknown                                                     |
| 9   | Accessibility                | RED — incomplete or failing                           | Split: the panel tree audit is implemented (mocked-device tests); contract mode is refused with exit 6 and nothing replaces it                 |
| 10  | App Function                 | YELLOW — implemented but awaiting external validation | Plugin, JS API and CLI are unit-tested and the Kotlin compiles in CI; no function has been registered or called on a ROM                       |
| 11  | Scene Inspector              | RED — incomplete or failing                           | No scene inspection exists for this app; `--mode scene` returns a typed refusal, exit 6                                                        |
| 12  | Expo SDK 59 compatibility    | GREEN — implemented and verified                      | `expo@~59.0.7`, `react-native@0.89.1`; CI builds three flavors and a packed-package consumer app                                               |
| 13  | Nitro v1                     | GREEN — implemented and verified                      | Every workspace pins `1.0.0-nightly.145.g8bde43445887`; peer-range test, bridge audit and native build pass in CI                              |
| 14  | Viro/OpenXR integration      | YELLOW — implemented but awaiting external validation | `@reactvision/react-viro@3.6.0` builds and its bridge has JVM tests; nothing has rendered on a headset at this version                         |
| 15  | Native Android configuration | GREEN — implemented and verified                      | Plugin tests, Gradle guard tests and manifest checks on the built APKs all pass in CI                                                          |
| 16  | Automated tests              | GREEN — implemented and verified                      | Every suite passes in run 51510521883; none of them touches a device                                                                           |
| 17  | CI workflows                 | RED — incomplete or failing                           | `CI` and `Release branches` are green on `e3f0b30f`; `Version Packages` fails on every merge to `main`                                         |
| 18  | OS 5 hardware acceptance     | YELLOW — implemented but awaiting external validation | `pico:acceptance:device` exists and is tested against mocks; it has not been run on a headset                                                  |
| 19  | OS 6 emulator acceptance     | YELLOW — implemented but awaiting external validation | `pico:acceptance:emulator` exists and is tested against mocks; it has not been run on an emulator                                              |
| 20  | Documentation                | YELLOW — implemented but awaiting external validation | The README, the docs and the docs site are checked and built in CI; GitHub Pages is not enabled on the repository, so the site is not deployed |

Six items are GREEN, eleven are YELLOW and three are RED.

## CI jobs used as evidence

All from run [51510521883](https://github.com/mikevocalz/expo-pico/actions/runs/51510521883) on `e3f0b30f`.

| Job                                | What it proves                                                                                                                                                           | Result  |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| [verify][verify]                   | prettier, lint, typecheck, `audit:native-bridge:strict`, `yarn test` (jest), `yarn test:scripts`, the Gradle guard tests, build, pack contents, release-branches dry run | success |
| [example-android][android]         | prebuild, then `assembleMobileDebug`, `assembleQuestDebug` and `assemblePicoDebug` with no PICO app ID; manifest isolation checks on the quest and mobile APKs           | success |
| [example-android-pico][pico]       | prebuild and `assemblePicoDebug` with a PICO app ID set, the Viro view bridge JVM tests, manifest checks, `yarn pico:artifact --json`                                    | success |
| [pico-cli-contract][contract]      | the real pinned PICO CLI: `--help` for every subcommand and flag in `scripts/pico/contract.mjs`, plus its no-device payloads                                             | success |
| [pico-agent-skills][skills]        | a real `pico-cli setup` into an empty home for Claude Code, Codex and Cursor, then `verify`                                                                              | success |
| [eskiu][eskiu]                     | the pinned icon compiler, its host tests and the Android object compile                                                                                                  | success |
| [release-consumer (npm)][rc-npm]   | a fresh app installs the packed packages with npm and survives clean prebuilds                                                                                           | success |
| [release-consumer (pnpm)][rc-pnpm] | a fresh app installs the packed packages with pnpm and assembles                                                                                                         | success |

[verify]: https://github.com/mikevocalz/expo-pico/actions/runs/51510521883/job/159190563343
[android]: https://github.com/mikevocalz/expo-pico/actions/runs/51510521883/job/159190563415
[pico]: https://github.com/mikevocalz/expo-pico/actions/runs/51510521883/job/159190563327
[contract]: https://github.com/mikevocalz/expo-pico/actions/runs/51510521883/job/159190563002
[skills]: https://github.com/mikevocalz/expo-pico/actions/runs/51510521883/job/159190563446
[eskiu]: https://github.com/mikevocalz/expo-pico/actions/runs/51510521883/job/159190563398
[rc-npm]: https://github.com/mikevocalz/expo-pico/actions/runs/51510521883/job/159195738483
[rc-pnpm]: https://github.com/mikevocalz/expo-pico/actions/runs/51510521883/job/159195738413

## 1. PICO CLI 1.0 integration

GREEN — implemented and verified

- Exists: the pin `PICO_CLI_PACKAGE = '@picoxr/pico-cli@1.0.1'` in `scripts/pico-cli.mjs`, shared
  by `scripts/pico/core.mjs` and `scripts/pico/skills.mjs`; the `pico:*` scripts in `package.json`;
  the table of every subcommand and flag the layer passes, `scripts/pico/contract.mjs`.
- Tests: `scripts/pico-cli.test.mjs` (one pin across the wrapper, root scripts and docs),
  `scripts/pico/contract.test.mjs` (the real CLI), `scripts/pico/automation.test.mjs` (no command
  builds an argument outside the contract).
- Evidence: [#54](https://github.com/mikevocalz/expo-pico/pull/54)
  [`d4736e3d`](https://github.com/mikevocalz/expo-pico/commit/d4736e3d),
  [#60](https://github.com/mikevocalz/expo-pico/pull/60)
  [`3f9cf17f`](https://github.com/mikevocalz/expo-pico/commit/3f9cf17f); jobs
  [pico-cli-contract][contract] and [verify][verify].
- Missing: nothing for the integration itself. What each command does on a device is items 3 to 10.

## 2. Official agent skills

GREEN — implemented and verified

- Exists: `scripts/pico/skills.mjs`, `scripts/pico/skills-manifest.json` (12 skills in the
  `expo-viro` profile, 21 in `native-spatial-sdk` that are refused for this repository),
  `.claude/settings.json`, `AGENTS.md`, `.cursor/rules/pico-agent-skills.mdc`,
  [PICO-AGENT-SKILLS.md](./PICO-AGENT-SKILLS.md).
- Tests: `scripts/pico/skills.test.mjs`, `scripts/pico/skills.install.test.mjs`.
- Evidence: [#59](https://github.com/mikevocalz/expo-pico/pull/59)
  [`8fb93455`](https://github.com/mikevocalz/expo-pico/commit/8fb93455); job
  [pico-agent-skills][skills], which runs the install for real.
- Missing: no test loads a skill inside an agent session. The tests show the skills are on disk
  where each host looks for them.

## 3. Device management

YELLOW — implemented but awaiting external validation

- Exists: `scripts/pico/device.mjs` (`pico:devices`, `classify`, `compatibility`,
  `requireTarget`).
- Tests: `scripts/pico/automation.test.mjs` ("mocked device" cases, plus the recorded no-device
  payloads); `scripts/pico/contract.test.mjs` maps an offline serial to exit 4 through the real
  CLI.
- Evidence: [#60](https://github.com/mikevocalz/expo-pico/pull/60)
  [`3f9cf17f`](https://github.com/mikevocalz/expo-pico/commit/3f9cf17f); jobs [verify][verify] and
  [pico-cli-contract][contract].
- Missing: a run against a headset. The rule that reads the OS version from
  `ro.build.display.id` comes from the CLI's source and has not been checked on a device.

## 4. Build/install/launch

YELLOW — implemented but awaiting external validation

Split item. The build is CI-proven; install and launch need a device, so the item takes YELLOW.

- Exists: `scripts/pico/device.mjs` (`pico:build`, `pico:install`, `pico:launch`, `pico:run`),
  `scripts/pico/artifact.mjs` (`pico:artifact`).
- Tests: `scripts/pico/automation.test.mjs` (install and launch arguments and the process check
  against a mocked device; `artifact` against a generated APK).
- Evidence: [#60](https://github.com/mikevocalz/expo-pico/pull/60)
  [`3f9cf17f`](https://github.com/mikevocalz/expo-pico/commit/3f9cf17f); jobs
  [example-android][android] and [example-android-pico][pico] build the APK, and the second runs
  `yarn pico:artifact --json` on it.
- Missing: `pico:install`, `pico:launch` and `pico:run` on a headset. The CI build uses an
  unregistered PICO app ID, and PICO OS closes an app without a registered one at launch
  ([PICO-ENTITLEMENT-BLOCKS-LAUNCH.md](./PICO-ENTITLEMENT-BLOCKS-LAUNCH.md)), so a device run needs
  a real ID.

## 5. Emulator workflows

YELLOW — implemented but awaiting external validation

- Exists: `scripts/pico/emulator.mjs` (`pico:emulator list`, `status`, `start`, `stop`, `config`,
  `input`, `screenshot`, `logs`); [EMULATOR-AND-ACCEPTANCE.md](./EMULATOR-AND-ACCEPTANCE.md).
- Tests: `scripts/pico/emulator.test.mjs` ("mocked emulator" cases and recorded CLI output from a
  Mac with no emulator installed); `scripts/pico/contract.test.mjs` checks each `emulator`
  subcommand and flag.
- Evidence: [#68](https://github.com/mikevocalz/expo-pico/pull/68)
  [`284c6c97`](https://github.com/mikevocalz/expo-pico/commit/284c6c97); jobs [verify][verify] and
  [pico-cli-contract][contract].
- Missing: an emulator. The PICO emulator runs on Apple Silicon macOS 14+ and Windows, not Linux,
  so there is no emulator CI job, and none has been installed locally. Start, boot wait, the Test
  Server commands (`config`, `input`) and stop are unverified.

## 6. Screenshot and capture

YELLOW — implemented but awaiting external validation

Split item. `pico:compare` needs no device and is fully tested; `pico:screenshot` and
`pico:capture` need one.

- Exists: `scripts/pico/image.mjs` (`pico:screenshot`, `pico:compare`, the PNG decoder),
  `scripts/pico-cli.mjs` (`pico:capture`).
- Tests: `scripts/pico/automation.test.mjs` (PNG decode, changed-pixel ratio, blank-frame
  rejection against a mocked device), `scripts/pico-cli.test.mjs` (`capture` arguments and the
  no-evidence-file-on-failure rule).
- Evidence: [#60](https://github.com/mikevocalz/expo-pico/pull/60)
  [`3f9cf17f`](https://github.com/mikevocalz/expo-pico/commit/3f9cf17f); job [verify][verify].
- Missing: a capture from a headset or emulator. The file format per target (PNG on an emulator,
  JPEG on a headset without `--spatial`) is read from the CLI, not observed. `--camera-text` is
  untested.

## 7. Logs and debugging

YELLOW — implemented but awaiting external validation

Split item. Scanning a saved log needs no device and is tested; collecting from a device is not.

- Exists: `scripts/pico/logs.mjs` (`pico:logs`, five crash categories),
  `scripts/pico/fixtures/logcat-crash.txt`.
- Tests: `scripts/pico/automation.test.mjs` (category counts, `--from-file`, the package log plus
  crash buffer against a mocked device).
- Evidence: [#60](https://github.com/mikevocalz/expo-pico/pull/60)
  [`3f9cf17f`](https://github.com/mikevocalz/expo-pico/commit/3f9cf17f); job [verify][verify].
- Missing: a log collected from a device. The fixture is hand-written, so the patterns have not
  been matched against a real PICO crash.

## 8. Performance tooling

YELLOW — implemented but awaiting external validation

- Exists: `scripts/pico/perf.mjs` (`pico:perf`: record, analyse, save a baseline, detect a
  regression).
- Tests: `scripts/pico/extended.test.mjs` (metric flattening, regression direction, comparison of
  saved metrics, the missing-tool exit 3).
- Evidence: [#65](https://github.com/mikevocalz/expo-pico/pull/65)
  [`ee0c3934`](https://github.com/mikevocalz/expo-pico/commit/ee0c3934); jobs [verify][verify] and
  [pico-cli-contract][contract].
- Missing: a recorded trace. The direction rule keys on metric names, and the names the CLI's
  `frame.appOverview` analysis returns have never been seen. The first baseline has to be read by
  hand. The paired agent skill measures on a physical headset only.

## 9. Accessibility

RED — incomplete or failing

Split item. Tree mode on its own would be YELLOW. Contract mode cannot be implemented for this app,
and nothing audits the Viro scene, so the item is incomplete and takes RED.

- Exists: `scripts/pico/interact.mjs`. `pico:accessibility` (tree mode) runs `interact query` and
  flags `unlabeled-interactive`, `no-accessible-controls` and `partial-tree`. `--mode contract`
  returns `unsupported-for-expo-viro`, exit 6.
- Tests: `scripts/pico/extended.test.mjs` (the audit against a mocked device; the exit 6 refusal).
- Evidence: [#65](https://github.com/mikevocalz/expo-pico/pull/65)
  [`ee0c3934`](https://github.com/mikevocalz/expo-pico/commit/ee0c3934); job [verify][verify].
- Missing: `pico-cli accessibility contract|inventory|project-audit|runtime-audit` verifies a
  Contract for PICO Spatial SDK Entities, which an Expo/Viro app does not have. Tree mode reads
  the React Native panel only: objects in Viro's GL scene publish no accessibility nodes. Tree mode
  has also not been run on a ROM.

## 10. App Function

YELLOW — implemented but awaiting external validation

- Exists: the `appFunctions` plugin option
  (`packages/expo-pico-core/plugin/src/withPicoAppFunctions.ts`), `addAppFunctionHandlers` and
  `PicoAppFunctions` (`packages/expo-pico-core/src/appFunctionHandlers.ts`,
  `PicoAppFunctions.nitro.ts`), the Kotlin service
  (`packages/expo-pico-core/android/src/appfunctions/`), `yarn pico:app-function`
  (`scripts/pico/appfunction.mjs`), the example's `getRuntimeInfo`
  (`example/src/appFunctions.ts`); [APP-FUNCTIONS.md](./APP-FUNCTIONS.md).
- Tests: `packages/expo-pico-core/__tests__/withPicoAppFunctions.test.ts`,
  `packages/expo-pico-core/src/__tests__/app-function-handlers.test.ts`,
  `scripts/pico/app-function.test.mjs`, `scripts/pico/contract.test.mjs`.
- Evidence: [#69](https://github.com/mikevocalz/expo-pico/pull/69)
  [`e3f0b30f`](https://github.com/mikevocalz/expo-pico/commit/e3f0b30f); jobs [verify][verify],
  [pico-cli-contract][contract], and [example-android][android] and [example-android-pico][pico],
  which compile the Kotlin.
- Missing: App Functions need Android 16 (API 36), so PICO OS 6. No function has been registered
  or invoked on a ROM. The Kotlin has no JVM test. PICO OS 5 hardware cannot run them at all.

## 11. Scene Inspector

RED — incomplete or failing

There is no implementation to validate, so YELLOW does not apply: the only code is a refusal.

- Exists: `scripts/pico/interact.mjs`. `yarn pico:accessibility --mode scene` returns
  `unsupported-for-expo-viro`, exit 6, with the reason.
- Tests: `scripts/pico/extended.test.mjs` ("Spatial-only accessibility modes return
  unsupported-for-expo-viro").
- Evidence: [#65](https://github.com/mikevocalz/expo-pico/pull/65)
  [`ee0c3934`](https://github.com/mikevocalz/expo-pico/commit/ee0c3934); job [verify][verify].
- Missing: `pico-cli scene-inspector` attaches to a debuggable Spatial SDK app and reads its Entity
  and Component data. This app renders through Viro/OpenXR and has neither. Nothing in this
  repository inspects Viro's scene graph on a device.

## 12. Expo SDK 59 compatibility

GREEN — implemented and verified

GREEN covers install, prebuild, typecheck and the native build. Running on a headset is items 14
and 18.

- Exists: `expo@~59.0.7`, `react-native@0.89.1` and `react@19.3.0` in `example/package.json`, with
  every workspace that names one of them held to the same version by the pin check in
  `scripts/pico/env.mjs`; `expo-horizon-core@59.0.0`.
- Tests: `scripts/pico/automation.test.mjs` ("framework pins in this checkout are consistent"),
  `scripts/android-patches.test.mjs`, the jest suites under `packages/*/`.
- Also tested: `scripts/dependency-invariants.test.mjs` (in `yarn test:scripts`) fails when workspaces
  sit on different Expo SDK majors or the example breaks a peer range of an `@expo-pico` package it
  installs.
- Evidence: [#55](https://github.com/mikevocalz/expo-pico/pull/55)
  [`a260ed8c`](https://github.com/mikevocalz/expo-pico/commit/a260ed8c); jobs [verify][verify],
  [example-android][android], [example-android-pico][pico],
  [release-consumer (npm)][rc-npm] and [release-consumer (pnpm)][rc-pnpm].
- Missing: the app has not been launched on any device or emulator at this SDK version in this
  work.

## 13. Nitro v1

GREEN — implemented and verified

GREEN covers code generation, peer ranges and the native compile and link. The pin is a nightly
(`1.0.0-nightly.145.g8bde43445887`), not a stable 1.0.0 release.

- Exists: ten packages with a `nitro.json`; `react-native-nitro-modules`, `nitro-core` and
  `nitrogen` pinned to the same nightly; `scripts/audit-native-bridge.mjs`.
- Tests: `scripts/nitro-peers.test.mjs`,
  `packages/expo-pico-core/__tests__/withPicoNitroModules.test.ts`,
  `yarn audit:native-bridge:strict`.
- Also tested: `scripts/dependency-invariants.test.mjs` fails when `yarn.lock` resolves more than one
  version of a package that must be single, or workspaces disagree on an external dependency.
- Evidence: [#53](https://github.com/mikevocalz/expo-pico/pull/53)
  [`28ed3063`](https://github.com/mikevocalz/expo-pico/commit/28ed3063); jobs [verify][verify],
  [example-android][android] and [example-android-pico][pico].
- Missing: no Nitro call has executed on a device or emulator in this work. The jest suites run
  against mocked native objects.

## 14. Viro/OpenXR integration

YELLOW — implemented but awaiting external validation

- Exists: `@reactvision/react-viro@3.6.0` in `example/package.json`; the bridge to Viro's OpenXR
  view in `packages/expo-pico-core/android/src/nitro/` (`ViroXrSession.kt`, `ViroXrMethod.kt`,
  `ViroHapticPulse.kt`, `ViroFoveation.kt`); [VIRO-PICO-INTEGRATION.md](./VIRO-PICO-INTEGRATION.md).
- Tests: `packages/expo-pico-core/android/src/test/ViroXrMethodTest.kt` and
  `ViroHapticPulseTest.kt` (JVM), `packages/expo-pico-core/__tests__/picoViroIntegration.test.ts`,
  `packages/expo-pico-core/src/__tests__/capabilities.test.ts`.
- Evidence: [#57](https://github.com/mikevocalz/expo-pico/pull/57)
  [`9ced4cea`](https://github.com/mikevocalz/expo-pico/commit/9ced4cea),
  [#67](https://github.com/mikevocalz/expo-pico/pull/67)
  [`1ba478aa`](https://github.com/mikevocalz/expo-pico/commit/1ba478aa); job
  [example-android-pico][pico] ("Viro view bridge unit tests" and the APK build).
- Missing: a headset run at react-viro 3.6.0. The hardware evidence in the repository is for older
  builds: [HANDOFF.md](./HANDOFF.md) records a PICO 4 Ultra session on 2026-09-18 at expo-pico
  `827ba108`, with one open defect (the panel loses its controls after exiting XR), and
  [VIRO-PICO-RELEASE-EVIDENCE.md](./VIRO-PICO-RELEASE-EVIDENCE.md) records on-device validation
  (gate G5) as BLOCKED at `a3500263`. Passthrough, haptics, hand tracking and foveation at this
  version are unverified on hardware.

## 15. Native Android configuration

GREEN — implemented and verified

- Exists: the config plugin, `packages/expo-pico-core/plugin/src/` (manifest, Gradle, flavors,
  permissions, window positions, launcher tile).
- Tests: the `withPico*.test.ts` suites in `packages/expo-pico-core/__tests__/`, the Gradle guard
  tests (`packages/expo-pico-core/scripts/test-gradle-guards.sh`), the `aapt2` manifest checks in
  `.github/workflows/ci.yml`, and `pico:artifact` (`scripts/pico/artifact.mjs`).
- Also tested: `scripts/dependency-invariants.test.mjs` holds the Gradle fallbacks to the React Native
  version catalog, the CI NDK to the catalog's NDK, `compileSdk` to what the App Function service
  needs, and each `compileOnly` SDK version to the one the config plugin adds.
- Evidence: [#64](https://github.com/mikevocalz/expo-pico/pull/64)
  [`56dda824`](https://github.com/mikevocalz/expo-pico/commit/56dda824),
  [#66](https://github.com/mikevocalz/expo-pico/pull/66)
  [`37d32f6c`](https://github.com/mikevocalz/expo-pico/commit/37d32f6c); jobs [verify][verify],
  [example-android][android] and [example-android-pico][pico].
- Missing: nothing that a build can show. One PICO loader library,
  `libpxrplatformloader4j.so`, is 4 KB aligned and allowlisted in the 16 KB alignment check; see [PPS-16KB-BLOCKER.md](./PPS-16KB-BLOCKER.md). CI builds the `pico-os5` XR mode only;
  no job sets `PICO_XR_MODE=pico-swan`.

## 16. Automated tests

GREEN — implemented and verified

- Exists: the jest suites under `packages/` (`yarn test`); 14 Node test files
  behind `yarn test:scripts`; the Gradle guard tests; two JVM test classes; the CLI contract test;
  the pack-contents check.
- Tests: these are the tests. `scripts/pico/skills.install.test.mjs` and
  `scripts/pico/contract.test.mjs` skip under `yarn test:scripts` and run for real in their own CI
  jobs.
- Evidence: jobs [verify][verify], [pico-cli-contract][contract], [pico-agent-skills][skills],
  [example-android-pico][pico] and [eskiu][eskiu].
- Missing: no automated test runs on a device or emulator. Every device-facing test uses the
  recorded payloads in `scripts/pico/fixtures/mocked-device.json`, whose device content is
  invented.

## 17. CI workflows

RED — incomplete or failing

One of the three workflows that run on a merge to `main` fails every time.

- Exists: `.github/workflows/ci.yml`, `release-branches.yml`, `version-pr.yml`, plus `release.yml`,
  `prerelease.yml` and the lockfile refresh workflows.
- Evidence, from the last 30 runs on `main`:
  - `CI`: 8 of 10 runs succeeded, the latest on `e3f0b30f`
    ([51510521883](https://github.com/mikevocalz/expo-pico/actions/runs/51510521883)). It failed
    on `1ba478aa`
    ([51502891781](https://github.com/mikevocalz/expo-pico/actions/runs/51502891781)) and
    `37d32f6c` ([51499305162](https://github.com/mikevocalz/expo-pico/actions/runs/51499305162)):
    in both, the Gradle guard tests in `verify` could not download from Maven Central, which
    answered `429 Too Many Requests`.
  - `Release branches`: success on `e3f0b30f`
    ([51510521838](https://github.com/mikevocalz/expo-pico/actions/runs/51510521838)).
  - `Version Packages`: 7 failures, 3 runs cancelled by a newer push, no success. The latest is
    [51510521836](https://github.com/mikevocalz/expo-pico/actions/runs/51510521836) on `e3f0b30f`:
    `GitHub Actions is not permitted to create or approve pull requests.`
- Missing: the repository setting "Allow GitHub Actions to create and approve pull requests" is
  off, so `changesets/action` cannot open the Version Packages pull request. The Gradle guard
  tests have no dependency cache, so a Maven Central rate limit turns `CI` red.

## 18. OS 5 hardware acceptance

YELLOW — implemented but awaiting external validation

- Exists: `yarn pico:acceptance:device` (`scripts/pico/acceptance.mjs`,
  `scripts/pico/acceptance-interact.json`);
  [EMULATOR-AND-ACCEPTANCE.md](./EMULATOR-AND-ACCEPTANCE.md).
- Tests: `scripts/pico/emulator.test.mjs` ("mocked device: acceptance on a headset reports
  hardware evidence and refuses an emulator serial").
- Evidence: [#68](https://github.com/mikevocalz/expo-pico/pull/68)
  [`284c6c97`](https://github.com/mikevocalz/expo-pico/commit/284c6c97); job [verify][verify].
- Missing: the run itself. No report with `"evidenceClass": "hardware"` exists. An emulator result
  cannot fill this item.

## 19. OS 6 emulator acceptance

YELLOW — implemented but awaiting external validation

- Exists: `yarn pico:acceptance:emulator` (`scripts/pico/acceptance.mjs`,
  `scripts/pico/emulator.mjs`).
- Tests: `scripts/pico/emulator.test.mjs` ("mocked emulator: acceptance runs every step, stops the
  emulator it started and writes the report"; "acceptance: no emulator installed is exit 3 with
  one report that says why").
- Evidence: [#68](https://github.com/mikevocalz/expo-pico/pull/68)
  [`284c6c97`](https://github.com/mikevocalz/expo-pico/commit/284c6c97); jobs [verify][verify] and
  [pico-cli-contract][contract].
- Missing: the run itself, on an Apple Silicon Mac or a Windows machine with the emulator
  installed. The `pico-swan` build of the example that the emulator needs is not built in CI
  either. A pass here is emulator evidence and says nothing about OS 6 hardware.

## 20. Documentation

YELLOW — implemented but awaiting external validation

The README, the docs and the docs site are checked and built in CI. GitHub Pages is not enabled on the
repository, so the site is not deployed.

- Exists: the root `README.md`, the pages under `docs/`, the package READMEs and `docs-site/`.
- Tests: `scripts/pico/skills.test.mjs` and `scripts/pico-cli.test.mjs` hold
  [PICO-AGENT-SKILLS.md](./PICO-AGENT-SKILLS.md), `AGENTS.md` and
  [VIRO-PICO-INTEGRATION.md](./VIRO-PICO-INTEGRATION.md) to the skills manifest and the CLI pin;
  `yarn prettier:check` covers the Markdown under `docs/`. The `docs-site` workflow runs
  `npm run sync:check` (every page mapped, every relative link and anchor resolves), builds the
  static export and checks its internal URLs.
- Missing: GitHub Pages is not enabled (`gh api repos/mikevocalz/expo-pico/pages` returns 404), so
  there is no deployed site to check. The `Documentation site (GitHub Pages)` workflow fails with that message until
  Settings > Pages > Source is set to GitHub Actions.

## How to move an item to GREEN

`artifacts/` is git-ignored, so evidence has to be copied into the repository. Use one directory
per run, `docs/evidence/<YYYY-MM-DD>-<os5-hardware|os6-hardware|emulator>/`, written `EVIDENCE`
below, and link it from the item. Record the commit the APK was built from. A result moves only the
item for its own class of target.

| #   | Run                                                                                                                                                                                                                       | Commit as evidence                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 3   | `yarn pico:devices --device SERIAL --json > EVIDENCE/target.json` on a headset; check `data.selected.profile` and `rom` by eye                                                                                            | `EVIDENCE/target.json`                                                                |
| 4   | `PICO_APP_ID=<id> yarn pico:build --prebuild`, then `yarn pico:run --device SERIAL --skip-build --json > EVIDENCE/run.json`                                                                                               | `EVIDENCE/run.json` with every step `ok`                                              |
| 5   | On a supported host: `yarn pico:emulator list --json`, `start --avd NAME --json`, `status --device SERIAL --json`, `stop --avd NAME --json`, each redirected to a file                                                    | `EVIDENCE/emulator-list.json`, `-start.json`, `-status.json`, `-stop.json`            |
| 6   | `yarn pico:screenshot --device SERIAL --out EVIDENCE/home.png --json > EVIDENCE/screenshot.json`                                                                                                                          | the image and `EVIDENCE/screenshot.json`                                              |
| 7   | `yarn pico:logs --device SERIAL --fail-on-error --out EVIDENCE/logcat.txt --json > EVIDENCE/logs.json`                                                                                                                    | `EVIDENCE/logcat.txt`, `EVIDENCE/logs.json`                                           |
| 8   | `yarn pico:cli perf doctor install --tool tps`, then `yarn pico:perf --device SERIAL --duration 30 --save-baseline EVIDENCE/perf-baseline.json`; read the metric names by hand                                            | `EVIDENCE/perf-baseline.json` and a note of which names the direction rule matched    |
| 9   | `yarn pico:accessibility --device SERIAL --json > EVIDENCE/accessibility.json` covers tree mode. The item stays RED until the owner rescopes it to the 2D panel or strikes contract mode                                  | `EVIDENCE/accessibility.json` and the rescoped wording here                           |
| 10  | On a PICO OS 6 target: `yarn pico:app-function validate --device SERIAL --json > EVIDENCE/app-function-validate.json`, then `invoke --device SERIAL --function getRuntimeInfo --json > EVIDENCE/app-function-invoke.json` | both JSON files                                                                       |
| 11  | No command moves it. Either build an inspector for Viro's scene graph, or strike the item as not applicable to an Expo/Viro app                                                                                           | the owner's decision, recorded here                                                   |
| 14  | A passing item 18 run, plus a headset pass of the device runbook for passthrough, haptics, hand tracking and foveation at react-viro 3.6.0                                                                                | the item 18 files and the runbook results                                             |
| 17  | Turn on Settings > Actions > General > "Allow GitHub Actions to create and approve pull requests", then `gh run rerun 51510521836 -R mikevocalz/expo-pico`                                                                | the URL of a green `Version Packages` run on `main`, in item 17                       |
| 18  | `PICO_APP_ID=<id> yarn pico:build --prebuild`, then `yarn pico:acceptance:device --device SERIAL --skip-build --json` on a PICO OS 5 headset                                                                              | `EVIDENCE/device-report.json`, `device-launch.png`, `interact/after-enter-xr.png`     |
| 19  | `PICO_XR_MODE=pico-swan yarn pico:build --prebuild`, then `yarn pico:acceptance:emulator --avd NAME --skip-build --json`                                                                                                  | `EVIDENCE/emulator-report.json`, `emulator-launch.png`, `interact/after-enter-xr.png` |
| 20  | Settings > Pages > Source: GitHub Actions, then run the `docs-pages.yml` workflow                                                                                                                                         | the deployed URL and the green run, in item 20                                        |

Items 18 and 19 write their files to `artifacts/pico-acceptance/`; copy them into `EVIDENCE`. The
step-by-step for both is in [EMULATOR-AND-ACCEPTANCE.md](./EMULATOR-AND-ACCEPTANCE.md).
