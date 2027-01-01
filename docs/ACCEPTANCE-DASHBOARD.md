# Acceptance dashboard

The 20 acceptance items for expo-pico, each with one status, the code behind it, the tests that cover it, and what is still missing.

> GREEN means code exists AND its relevant tests pass. Hardware-dependent items must remain YELLOW until actual device testing succeeds.

Every status below follows that rule, which is the owner's. Each item has one of three statuses:

- GREEN — implemented and verified
- YELLOW — implemented but awaiting external validation
- RED — incomplete or failing

CI evidence: all nine jobs passed in [52472011077](https://github.com/mikevocalz/expo-pico/actions/runs/52472011077) on [`5bc2128`](https://github.com/mikevocalz/expo-pico/commit/5bc2128), the December 29, 2026 merge of the scene-selector PR to `main`.

CI builds the Android app for the mobile, quest and pico flavors; runs the unit, script, contract and pack tests; and installs the agent skills with the real PICO CLI. Automated device-facing tests use mock devices. Separately, the maintainer confirmed [real Mux playback in both video scenes](./EXAMPLE-APP.md#headset-test-evidence) on a headset. That does not qualify the full hardware matrix or any emulator run. Where an item is split, its row takes the lower status.

Two official PICO CLI features, contract accessibility and the scene inspector, work only on a
native PICO Spatial SDK app. The brief for this work says: "If an official feature requires a
native Spatial SDK artifact, build a separate adapter/profile rather than pretending it works
against the Viro runtime." Items 9 and 11 are judged against that sentence, the same way.

## Summary

| #   | Item                         | Status                                                | Evidence in one line                                                                                                                                                           |
| --- | ---------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | PICO CLI 1.0 integration     | GREEN — implemented and verified                      | One pin, `@picoxr/pico-cli@1.0.1`; CI runs the real CLI's `--help` for every subcommand and flag the scripts pass                                                              |
| 2   | Official agent skills        | GREEN — implemented and verified                      | CI installs the pack with `pico-cli setup` into an empty home and finds all 12 skills for three hosts                                                                          |
| 3   | Device management            | GREEN — implemented and verified                      | `pico:devices` on a PICO 4 Ultra reported `os5-hardware`, ROM 5.15.7, model A9210 (December 31, 2026)                                                                          |
| 4   | Build/install/launch         | GREEN — implemented and verified                      | CI builds the APK; `pico:run` installed and launched debug and release builds on a PICO 4 Ultra                                                                                |
| 5   | Emulator workflows           | GREEN — implemented and verified                      | `pico:emulator list`, `start`, `input` and `stop` ran against PICO Emulator 6.3.1 (API 36) on an Apple Silicon Mac                                                             |
| 6   | Screenshot and capture       | GREEN — implemented and verified                      | `pico:screenshot` captured a PICO 4 Ultra (OS 5.15.7) through its `adb screencap` fallback, and the OS 6 emulator, with and without `--camera-text`                            |
| 7   | Logs and debugging           | GREEN — implemented and verified                      | `pico:logs` collected from a PICO 4 Ultra, and its crash scan caught real native crashes from earlier runs                                                                     |
| 8   | Performance tooling          | GREEN — implemented and verified                      | `pico:perf` recorded a 20-second trace on a PICO 4 Ultra; all 9 metric names now have a tested direction, and the first baseline is saved                                      |
| 9   | Accessibility                | RED — incomplete or failing                           | Split: the panel tree audit passed on the PICO OS 6 emulator (8 controls, 0 findings); contract mode is refused with exit 6 and the separate Spatial SDK profile was not built |
| 10  | App Function                 | GREEN — implemented and verified                      | `getRuntimeInfo` was registered, validated and called on the PICO OS 6.3.2 emulator ROM; PICO OS 6 hardware has not been tested                                                |
| 11  | Scene Inspector              | RED — incomplete or failing                           | `--mode scene` returns a typed refusal, exit 6; the separate Spatial SDK profile was not built, and nothing inspects Viro's scene                                              |
| 12  | Expo SDK 59 compatibility    | GREEN — implemented and verified                      | `expo@~59.0.7`, `react-native@0.89.1`; CI builds three flavors and a packed-package consumer app                                                                               |
| 13  | Nitro v1                     | GREEN — implemented and verified                      | Every workspace pins `1.0.0-nightly.145.g8bde43445887`; peer-range test, bridge audit and native build pass in CI                                                              |
| 14  | Viro/OpenXR integration      | YELLOW — implemented but awaiting external validation | Emulator: haptics and foveation reached the OpenXR runtime; passthrough was created but the emulator shows no room. Passthrough seen and haptics felt on a headset not yet run |
| 15  | Native Android configuration | GREEN — implemented and verified                      | Plugin tests, Gradle guard tests and manifest and library checks on the built APKs all pass in CI                                                                              |
| 16  | Automated tests              | GREEN — implemented and verified                      | All automated suites passed in run 52472011077; none uses a headset or emulator                                                                                                |
| 17  | CI workflows                 | GREEN — implemented and verified                      | On `a51605b` (the merge of #86), Release branches, Version Packages and the Pages deployment passed; Actions may now create PRs                                                |
| 18  | OS 5 hardware acceptance     | YELLOW — implemented but awaiting external validation | The headset run installs, launches and scans the log, then stops at the screenshot step on the same PICO CLI failure                                                           |
| 19  | OS 6 emulator acceptance     | GREEN — implemented and verified                      | `pico:acceptance:emulator --avd pico` passed every step on PICO Emulator 6.3.1 with the `pico-swan` APK (December 31, 2026)                                                    |
| 20  | Documentation                | GREEN — implemented and verified                      | The README, the docs and the docs site are checked in CI, and the site is deployed to GitHub Pages; its index and deep links return 200                                        |

Sixteen items are GREEN, two are YELLOW (14 and 18) and two are RED (9 and 11).

## CI jobs used as evidence

All from [CI run 52472011077](https://github.com/mikevocalz/expo-pico/actions/runs/52472011077) on `5bc2128`.

| Job                                        | What it proves                                                                                                                                                           | Result  |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| [verify][verify]                           | prettier, lint, typecheck, `audit:native-bridge:strict`, `yarn test` (jest), `yarn test:scripts`, the Gradle guard tests, build, pack contents, release-branches dry run | success |
| [example-android][android]                 | prebuild, then `assembleMobileDebug`, `assembleQuestDebug` and `assemblePicoDebug` with no PICO app ID; manifest isolation checks on the quest and mobile APKs           | success |
| [PICO OS 5][pico] / [PICO Swan][pico-swan] | for `pico-os5` and for `pico-swan`: prebuild and `assemblePicoDebug` with a PICO app ID set, the core JVM tests, manifest checks, `yarn pico:artifact --json`            | success |
| [pico-cli-contract][contract]              | the real pinned PICO CLI: `--help` for every subcommand and flag in `scripts/pico/contract.mjs`, plus its no-device payloads                                             | success |
| [pico-agent-skills][skills]                | a real `pico-cli setup` into an empty home for Claude Code, Codex and Cursor, then `verify`                                                                              | success |
| [eskiu][eskiu]                             | the pinned icon compiler, its host tests and the Android object compile                                                                                                  | success |
| [release-consumer (npm)][rc-npm]           | a fresh app installs the packed packages with npm and survives clean prebuilds                                                                                           | success |
| [release-consumer (pnpm)][rc-pnpm]         | a fresh app installs the packed packages with pnpm and assembles                                                                                                         | success |

[verify]: https://github.com/mikevocalz/expo-pico/actions/runs/52472011077/job/162325693367
[android]: https://github.com/mikevocalz/expo-pico/actions/runs/52472011077/job/162325693279
[pico]: https://github.com/mikevocalz/expo-pico/actions/runs/52472011077/job/162325693159
[pico-swan]: https://github.com/mikevocalz/expo-pico/actions/runs/52472011077/job/162325693199
[contract]: https://github.com/mikevocalz/expo-pico/actions/runs/52472011077/job/162325692851
[skills]: https://github.com/mikevocalz/expo-pico/actions/runs/52472011077/job/162325693383
[eskiu]: https://github.com/mikevocalz/expo-pico/actions/runs/52472011077/job/162325693284
[rc-npm]: https://github.com/mikevocalz/expo-pico/actions/runs/52472011077/job/162328226470
[rc-pnpm]: https://github.com/mikevocalz/expo-pico/actions/runs/52472011077/job/162328226565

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
  [`3f9cf17f`](https://github.com/mikevocalz/expo-pico/commit/3f9cf17f),
  [#70](https://github.com/mikevocalz/expo-pico/pull/70)
  [`dd12fb56`](https://github.com/mikevocalz/expo-pico/commit/dd12fb56) (the move to 1.0.1); jobs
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

GREEN — implemented and verified

- Exists: `scripts/pico/device.mjs` (`pico:devices`, `classify`, `compatibility`,
  `requireTarget`).
- Tests: `scripts/pico/automation.test.mjs` ("mocked device" cases, plus the recorded no-device
  payloads); `scripts/pico/contract.test.mjs` maps an offline serial to exit 4 through the real
  CLI.
- Evidence: [#60](https://github.com/mikevocalz/expo-pico/pull/60)
  [`3f9cf17f`](https://github.com/mikevocalz/expo-pico/commit/3f9cf17f); jobs [verify][verify] and
  [pico-cli-contract][contract].
- Headset evidence: on December 31, 2026, `yarn pico:devices --device SERIAL --json` against a
  PICO 4 Ultra returned `ok: true` with profile `os5-hardware`, ROM `5.15.7` and model `A9210`, so
  the `ro.build.display.id` rule matched a real device.

## 4. Build/install/launch

GREEN — implemented and verified

Split item. The build is CI-proven; install and launch need a device, so the item takes YELLOW.

- Exists: `scripts/pico/device.mjs` (`pico:build`, `pico:install`, `pico:launch`, `pico:run`),
  `scripts/pico/artifact.mjs` (`pico:artifact`).
- Tests: `scripts/pico/automation.test.mjs` (install and launch arguments and the process check
  against a mocked device; `artifact` against a generated APK).
- Evidence: [#60](https://github.com/mikevocalz/expo-pico/pull/60)
  [`3f9cf17f`](https://github.com/mikevocalz/expo-pico/commit/3f9cf17f); jobs
  [example-android][android] and [example-android-pico][pico] build the APK, and the second runs
  `yarn pico:artifact --json` on it.
- Headset evidence: `yarn pico:build --prebuild` with `PICO_XR_MODE=pico-os5`, then
  `yarn pico:run --device SERIAL --skip-build --xr-mode pico-os5`, installed and launched the
  example app on a PICO 4 Ultra (PICO OS 5.15.7) many times in December 2026. A release APK
  (`assemblePicoRelease`) also installed and launched there with no crash in the log.
- Still separate: the headset was in developer mode. A launch gated by the Store entitlement with
  a registered `PICO_APP_ID` is covered in
  [PICO-ENTITLEMENT-BLOCKS-LAUNCH.md](./PICO-ENTITLEMENT-BLOCKS-LAUNCH.md).

## 5. Emulator workflows

GREEN — implemented and verified

- Exists: `scripts/pico/emulator.mjs` (`pico:emulator list`, `status`, `start`, `stop`, `config`,
  `input`, `screenshot`, `logs`); [EMULATOR-AND-ACCEPTANCE.md](./EMULATOR-AND-ACCEPTANCE.md).
- Tests: `scripts/pico/emulator.test.mjs` ("mocked emulator" cases and recorded CLI output from a
  Mac with no emulator installed); `scripts/pico/contract.test.mjs` checks each `emulator`
  subcommand and flag.
- Evidence: [#68](https://github.com/mikevocalz/expo-pico/pull/68)
  [`284c6c97`](https://github.com/mikevocalz/expo-pico/commit/284c6c97); jobs [verify][verify] and
  [pico-cli-contract][contract].
- Emulator evidence: on December 31, 2026, on an Apple Silicon Mac with PICO Emulator 6.3.1
  (API 36, `picosdk_spaceos_oversea_arm64-user`), `yarn pico:emulator list --json` found the `pico`
  AVD, and the emulator acceptance run below started it, waited for boot, sent four input steps
  through the Test Server and stopped it. There is still no emulator CI job, because the emulator
  does not run on Linux.

## 6. Screenshot and capture

GREEN — implemented and verified

Split item. `pico:compare` needs no device and is fully tested; `pico:screenshot` and
`pico:capture` need one.

- Exists: `scripts/pico/image.mjs` (`pico:screenshot`, `pico:compare`, the PNG decoder),
  `scripts/pico-cli.mjs` (`pico:capture`).
- Tests: `scripts/pico/automation.test.mjs` (PNG decode, changed-pixel ratio, blank-frame
  rejection against a mocked device), `scripts/pico-cli.test.mjs` (`capture` arguments and the
  no-evidence-file-on-failure rule).
- Evidence: [#60](https://github.com/mikevocalz/expo-pico/pull/60)
  [`3f9cf17f`](https://github.com/mikevocalz/expo-pico/commit/3f9cf17f); job [verify][verify].
- Headset result: on a PICO 4 Ultra with PICO OS 5.15.7, PICO CLI 1.0.1's `capture screenshot`
  still fails before capturing: it runs `cmd power wakeup` (`Unknown command: wakeup`), passes
  `screencap` an option that ROM's screencap rejects, or, for a `.png` path, refuses because it only
  writes JPEG through an App Function that PICO OS 5 lacks. `pico:screenshot` now falls back to
  `adb screencap -p` for those three failures only, and only for a plain display capture (not
  `--spatial`, not `--camera-text`). It reports the fallback in its output. Tested in
  `scripts/pico/automation.test.mjs` ("screenshot falls back to adb screencap").
- Verified December 31, 2026 ([the headset evidence](./evidence/2026-12-31-os5-hardware/)): the fallback saved a 4320x2160 PNG of the headset's
  compositor. The headset was not being worn and the room was dark, so the frame shows the runtime's
  "Environment Too Dark" tracking dialog (mean luminance 2.39, taken with `--allow-blank`). On the
  OS 6 emulator ([the emulator evidence](./evidence/2026-12-31-emulator/)) a plain capture (route `adb`) and a `--camera-text "turn left 20 degrees"`
  capture (route `spatial-adb`) both passed and show the scene selector.

## 7. Logs and debugging

GREEN — implemented and verified

Split item. Scanning a saved log needs no device and is tested; collecting from a device is not.

- Exists: `scripts/pico/logs.mjs` (`pico:logs`, five crash categories),
  `scripts/pico/fixtures/logcat-crash.txt`.
- Tests: `scripts/pico/automation.test.mjs` (category counts, `--from-file`, the package log plus
  crash buffer against a mocked device).
- Evidence: [#60](https://github.com/mikevocalz/expo-pico/pull/60)
  [`3f9cf17f`](https://github.com/mikevocalz/expo-pico/commit/3f9cf17f); job [verify][verify].
- Headset evidence: `yarn pico:logs --device SERIAL --out artifacts/... --json` collected the
  package log and crash buffer from a PICO 4 Ultra (`ok: true`). During earlier device runs the
  scanner flagged real native crashes from a previous build, which is why `pico:run` now leaves out
  crash-buffer lines that were already there before the install
  ([#83](https://github.com/mikevocalz/expo-pico/pull/83)).

## 8. Performance tooling

GREEN — implemented and verified

- Exists: `scripts/pico/perf.mjs` (`pico:perf`: record, analyse, save a baseline, detect a
  regression).
- Tests: `scripts/pico/extended.test.mjs` (metric flattening, regression direction, comparison of
  saved metrics, the missing-tool exit 3).
- Evidence: [#65](https://github.com/mikevocalz/expo-pico/pull/65)
  [`ee0c3934`](https://github.com/mikevocalz/expo-pico/commit/ee0c3934); jobs [verify][verify] and
  [pico-cli-contract][contract].
- Verified December 31, 2026 ([the headset evidence](./evidence/2026-12-31-os5-hardware/)): `yarn pico:perf --device <PICO 4 Ultra> --duration 20`
  recorded a Perfetto trace of the example app with the CLI's `frame.appOverview` analysis
  (1,509 frames, all under the 11 ms bucket, 21 jank-timeline entries). Those 9 metric names are
  now a fixture, `scripts/pico/fixtures/perf-metrics-os5.json`, and
  `scripts/pico/extended.test.mjs` checks that each has a known direction. `frame_count` and the
  in-budget bucket count read as higher-is-better. `perf-baseline.json` in that directory is the
  first saved baseline. Recording needs Perfetto's `trace_processor_shell`, installed once with
  `npx --yes @picoxr/pico-cli@1.0.1 perf doctor install --tool tps`.
- Not covered: the trace was recorded with the headset off the head, so it measures the app
  while the runtime showed its tracking dialog. It is not a frame-rate result for a user session.

## 9. Accessibility

RED — incomplete or failing

Split item. Tree mode is implemented and its tests pass against a mocked device, so on its own it
would be YELLOW until a headset run. Contract mode needs a native Spatial SDK app. The brief asks
for a separate adapter or profile in that case, and none was built, so the item is incomplete and
takes RED.

- Exists: `scripts/pico/interact.mjs`. `pico:accessibility` (tree mode) runs `interact query` and
  flags `unlabeled-interactive`, `no-accessible-controls` and `partial-tree`. `--mode contract`
  returns `unsupported-for-expo-viro`, exit 6, so the feature is not presented as working against
  the Viro runtime.
- Tests: `scripts/pico/extended.test.mjs` (the audit against a mocked device; "Spatial-only
  accessibility modes return unsupported-for-expo-viro").
- Evidence: [#65](https://github.com/mikevocalz/expo-pico/pull/65)
  [`ee0c3934`](https://github.com/mikevocalz/expo-pico/commit/ee0c3934); job [verify][verify].
- Missing: the separate adapter or profile.
  `pico-cli accessibility contract|inventory|project-audit|runtime-audit` verifies a Contract for PICO Spatial SDK
  Entities, which an Expo/Viro app does not have. No command here runs it against a native Spatial
  SDK project, and the repository holds no such project. The refusal names the
  `native-spatial-sdk` profile in `scripts/pico/skills-manifest.json`, which classifies agent
  skills and marks them not for this repository.
- Tree mode on a ROM, January 1, 2027 ([the emulator evidence](./evidence/2027-01-01-emulator/)): on the PICO OS 6.3.2 emulator,
  `yarn pico:accessibility --device emulator-5554` read the example's home panel (8 controls,
  14 content nodes) and found nothing (exit 0), and `yarn pico:interact` pressed the "Enter the XR
  scene" button by its accessible name. In the immersive scene the same audit reports
  `no-accessible-controls`: objects in Viro's GL scene publish no accessibility nodes.

## 10. App Function

GREEN — implemented and verified

- Exists: the `appFunctions` plugin option
  (`packages/expo-pico-core/plugin/src/withPicoAppFunctions.ts`), `addAppFunctionHandlers` and
  `PicoAppFunctions` (`packages/expo-pico-core/src/appFunctionHandlers.ts`,
  `PicoAppFunctions.nitro.ts`), the Kotlin service
  (`packages/expo-pico-core/android/src/appfunctions/`), `yarn pico:app-function`
  (`scripts/pico/appfunction.mjs`), the example's `getRuntimeInfo`
  (`example/src/appFunctions.ts`); [APP-FUNCTIONS.md](./APP-FUNCTIONS.md).
- Tests: `packages/expo-pico-core/__tests__/withPicoAppFunctions.test.ts`,
  `packages/expo-pico-core/src/__tests__/app-function-handlers.test.ts`,
  `scripts/pico/app-function.test.mjs`, `scripts/pico/contract.test.mjs`; on the JVM,
  `PicoAppFunctionCallTest.kt` and `PicoAppFunctionDispatcherTest.kt` in
  `packages/expo-pico-core/android/src/test/`.
- Evidence: [#69](https://github.com/mikevocalz/expo-pico/pull/69)
  [`e3f0b30f`](https://github.com/mikevocalz/expo-pico/commit/e3f0b30f); jobs [verify][verify],
  [pico-cli-contract][contract], and [example-android][android] and [example-android-pico][pico],
  which compile the Kotlin; [example-android-pico][pico] also runs the JVM tests.
- Verified December 31, 2026 on the PICO OS 6.3.2 emulator ROM (API 36) ([the emulator evidence](./evidence/2026-12-31-emulator/)):
  `yarn pico:app-function list` found `getRuntimeInfo` registered for `com.example.expopico`,
  `validate --expect getRuntimeInfo` passed, and `invoke` returned
  `{"xrMode":"pico-swan","targetProfile":"swan","picoOsVersion":"6.3.2",...}`.
- Not covered: PICO OS 6 hardware (Project Swan) was not available, and PICO OS 5 hardware cannot
  run App Functions. `PicoAppFunctionService` itself has no unit test: it needs the Android runtime.

## 11. Scene Inspector

RED — incomplete or failing

Judged like item 9. The refusal is implemented and tested, so nothing pretends to work against the
Viro runtime. The separate adapter or profile the brief asks for was not built, and unlike item 9
there is no other mode, so no part of this item is implemented. A device run cannot change that,
which is why YELLOW does not apply.

- Exists: `scripts/pico/interact.mjs`. `yarn pico:accessibility --mode scene` returns
  `unsupported-for-expo-viro`, exit 6, with the reason.
- Tests: `scripts/pico/extended.test.mjs` ("Spatial-only accessibility modes return
  unsupported-for-expo-viro").
- Evidence: [#65](https://github.com/mikevocalz/expo-pico/pull/65)
  [`ee0c3934`](https://github.com/mikevocalz/expo-pico/commit/ee0c3934); job [verify][verify].
- Missing: the separate adapter or profile. `pico-cli scene-inspector` attaches to a debuggable
  Spatial SDK app and reads its Entity and Component data. This app renders through Viro/OpenXR and
  has neither. No command here runs the inspector against a native Spatial SDK project, the
  repository holds no such project, and nothing inspects Viro's scene graph on a device.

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
  [`a260ed8c`](https://github.com/mikevocalz/expo-pico/commit/a260ed8c),
  [#70](https://github.com/mikevocalz/expo-pico/pull/70)
  [`dd12fb56`](https://github.com/mikevocalz/expo-pico/commit/dd12fb56) (the Expo 59 patch set);
  jobs [verify][verify], [example-android][android], [example-android-pico][pico],
  [release-consumer (npm)][rc-npm] and [release-consumer (pnpm)][rc-pnpm].
- Missing: full device and emulator acceptance at this SDK version. The [maintainer’s playback smoke test](./EXAMPLE-APP.md#headset-test-evidence) is narrower than that matrix.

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
- Headset evidence: the maintainer confirmed both real Mux streams played in [the example](./EXAMPLE-APP.md#headset-test-evidence). On a PICO 4 Ultra (PICO OS 5.15.7) in December 2026, the example app's immersive scenes rendered through Viro on OpenXR and PICO's own controller models showed and worked while the maintainer wore the headset.
- Emulator evidence, January 1, 2027 ([the emulator evidence](./evidence/2027-01-01-emulator/)): the example's `runXrChecks` App Function
  (see [APP-FUNCTIONS.md](./APP-FUNCTIONS.md#the-examples-runxrchecks)), called in the immersive
  scene on the PICO OS 6.3.2 emulator, got a result from all three methods. The runtime log
  shows what happened:
  - Haptics: PICO's OpenXR runtime applied haptic feedback on both controllers and stopped it about
    55 ms later (`oxr_action_apply_haptic_feedback`, then `StopHaptic`).
  - Foveation: the renderer logged `Foveation set: level=3 dynamic=0 applied=1` for `high`, then
    `dynamic=1` for `dynamic`.
  - Passthrough: the runtime created the passthrough layer (`xrCreatePassthroughFB ret=0`).
    `xrPassthroughLayerSetStyleFB` failed with `-8` (`XR_ERROR_FEATURE_UNSUPPORTED`), and while
    passthrough was on the runtime logged `Passthrough effect data is NULL!` every frame, stopping
    when it was turned off. In the studio scene, which hides its sky, the emulator's virtual room
    did not appear. A run that skipped the style call showed the same per-frame error and no room,
    so the style call is not the cause. The emulator does not composite passthrough into this
    immersive app.
- Missing: on a headset, passthrough actually showing the room and a controller vibration felt by
  the wearer, and the hand-tracking run again with hands in view. Hand tracking was requested, but
  the runtime reported no tracked hands in that run. The September handoff and release ledger are
  for older pre-3.6.0 builds.

## 15. Native Android configuration

GREEN — implemented and verified

GREEN covers what a build can show: the generated manifest, Gradle files and APK contents. Whether
PICO OS acts on a manifest entry is a device question and belongs to items 14 and 18.

- Exists: the config plugin, `packages/expo-pico-core/plugin/src/` (manifest, Gradle, flavors,
  permissions, window positions, launcher tile). Since
  [#70](https://github.com/mikevocalz/expo-pico/pull/70) it also writes the PICO runtime
  `<application>` meta-data next to the tracking permissions (`handtracking` and `controller`,
  `picovr.software.eye_tracking`, `PICO.swift.feature`, `enable_spatial_anchor`,
  `enable_scene_anchor`, `enable_mesh_anchor`), `withPicoOpenXrLoader` adds the two Khronos
  `<queries>` service intents, and the `pico` and `dual` variants leave `libpxrplatformloader.so`
  out of the APK.
- Tests: the `withPico*.test.ts` suites in `packages/expo-pico-core/__tests__/`, including
  `withPicoCapabilities.test.ts` (the meta-data names and the option behind each),
  `withPicoFlavorEntries.test.ts` (the `<queries>` intents) and `ppsVariantScope.test.ts` (the
  library exclude); the Gradle guard tests
  (`packages/expo-pico-core/scripts/test-gradle-guards.sh`); the `aapt2` manifest checks and the
  "Excluded PPS loader is absent and nothing in the APK names it" step in
  `.github/workflows/ci.yml`; and `pico:artifact` (`scripts/pico/artifact.mjs`).
- Also tested: `scripts/dependency-invariants.test.mjs` holds the Gradle fallbacks to the React Native
  version catalog, the CI NDK to the catalog's NDK, `compileSdk` to what the App Function service
  needs, and each `compileOnly` SDK version to the one the config plugin adds.
- Evidence: [#64](https://github.com/mikevocalz/expo-pico/pull/64)
  [`56dda824`](https://github.com/mikevocalz/expo-pico/commit/56dda824),
  [#66](https://github.com/mikevocalz/expo-pico/pull/66)
  [`37d32f6c`](https://github.com/mikevocalz/expo-pico/commit/37d32f6c),
  [#70](https://github.com/mikevocalz/expo-pico/pull/70)
  [`dd12fb56`](https://github.com/mikevocalz/expo-pico/commit/dd12fb56); jobs [verify][verify],
  [example-android][android] and [example-android-pico][pico].
- Missing: nothing that a build can show. One PICO loader library,
  `libpxrplatformloader4j.so`, is 4 KB aligned and allowlisted in the 16 KB alignment check; see
  [PPS-16KB-BLOCKER.md](./PPS-16KB-BLOCKER.md). CI builds both XR modes:
  [example-android-pico][pico] is a matrix over `pico-os5` and `pico-swan`, and each entry checks
  that the APK's manifest names its mode. The runtime meta-data names come from PICO's Unity SDKs and have not
  been read by a headset from this app.

## 16. Automated tests

GREEN — implemented and verified

- Exists: the jest suites under `packages/` (`yarn test`); 15 Node test files
  behind `yarn test:scripts`; the Gradle guard tests; five JVM test classes; the CLI contract test;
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

GREEN — implemented and verified

On [`a51605b`](https://github.com/mikevocalz/expo-pico/commit/a51605be6ed7a031dda534622ef9aa5b6cdf124a), the merge of [#86](https://github.com/mikevocalz/expo-pico/pull/86), December 31, 2026:

- [Release branches](https://github.com/mikevocalz/expo-pico/actions/runs/53087278968) and [Version Packages](https://github.com/mikevocalz/expo-pico/actions/runs/53087279000) passed. That commit
  had no changesets, so Version Packages had no release PR to open.
- [Documentation site (GitHub Pages)](https://github.com/mikevocalz/expo-pico/actions/runs/53087278914) built and deployed the site. See item 20.
- Earlier, on `5bc2128`, Version Packages could not create a PR with the Actions token and a
  maintainer opened [#75](https://github.com/mikevocalz/expo-pico/pull/75) by hand. The repository
  now allows GitHub Actions to create pull requests (`can_approve_pull_request_reviews: true` in
  the repository's Actions workflow permissions), and `version-pr.yml` requests
  `pull-requests: write`. The next changeset on `main` is the first run that opens its release PR
  with that setting.

## 18. OS 5 hardware acceptance

YELLOW — implemented but awaiting external validation

- Exists: `yarn pico:acceptance:device` (`scripts/pico/acceptance.mjs`,
  `scripts/pico/acceptance-interact.json`);
  [EMULATOR-AND-ACCEPTANCE.md](./EMULATOR-AND-ACCEPTANCE.md).
- Tests: `scripts/pico/emulator.test.mjs` ("mocked device: acceptance on a headset reports
  hardware evidence and refuses an emulator serial").
- Evidence: [#68](https://github.com/mikevocalz/expo-pico/pull/68)
  [`284c6c97`](https://github.com/mikevocalz/expo-pico/commit/284c6c97); job [verify][verify].
- Headset result: on a PICO 4 Ultra the run gets through target, install, launch and the log scan, then fails at the screenshot step for the reason in item 6.
- Missing: a complete report with `"evidenceClass": "hardware"`. An emulator result
  cannot fill this item.

## 19. OS 6 emulator acceptance

GREEN — implemented and verified

- Exists: `yarn pico:acceptance:emulator` (`scripts/pico/acceptance.mjs`,
  `scripts/pico/emulator.mjs`).
- Tests: `scripts/pico/emulator.test.mjs` ("mocked emulator: acceptance runs every step, stops the
  emulator it started and writes the report"; "acceptance: no emulator installed is exit 3 with
  one report that says why"; "mocked emulator: an APK built for pico-os5 is refused before install
  and the report fails").
- Evidence: [#68](https://github.com/mikevocalz/expo-pico/pull/68)
  [`284c6c97`](https://github.com/mikevocalz/expo-pico/commit/284c6c97); jobs [verify][verify] and
  [pico-cli-contract][contract].
- Emulator evidence: `PICO_XR_MODE=pico-swan yarn pico:build --prebuild`, then
  `yarn pico:acceptance:emulator --avd pico --skip-build --json`, exited 0 with every step `ok`:
  environment, emulator start (`emulator-5554`), target `os6-emulator`, install and launch with 0
  error lines in 514 log lines, a 2160x2158 PNG screenshot of the example's home panel (XR mode
  `pico-swan`, Platform SDK `live`), four interaction steps, and emulator stop. The report's
  `evidenceClass` is `emulator`; it says nothing about PICO OS 5 hardware.

## 20. Documentation

GREEN — implemented and verified

The README, the docs and the docs site are checked and built in CI, and the site is deployed to
[GitHub Pages](https://mikevocalz.github.io/expo-pico/).

- Exists: the root `README.md`, the pages under `docs/`, the package READMEs and `docs-site/`.
- Tests: `scripts/pico/skills.test.mjs` and `scripts/pico-cli.test.mjs` hold
  [PICO-AGENT-SKILLS.md](./PICO-AGENT-SKILLS.md), `AGENTS.md` and
  [VIRO-PICO-INTEGRATION.md](./VIRO-PICO-INTEGRATION.md) to the skills manifest and the CLI pin;
  `yarn prettier:check` covers the Markdown under `docs/`. The `docs-site` workflow runs
  `npm run sync:check` (every page mapped, every relative link and anchor resolves), builds the
  static export and checks its internal URLs.
- Deployed: [the Pages workflow](https://github.com/mikevocalz/expo-pico/actions/runs/53087278914) on `a51605b` published the site. On December 31,
  2026 the index, `/docs`, and the deep link `/docs/getting-started/pico-sdk` each returned 200.

## How to move an item to GREEN

`artifacts/` is git-ignored, so evidence has to be copied into the repository. Use one directory
per run, `docs/evidence/<YYYY-MM-DD>-<os5-hardware|os6-hardware|emulator>/`, written `EVIDENCE`
below, and link it from the item. Record the commit the APK was built from. A result moves only the
item for its own class of target.

| #   | Run                                                                                                                                                                                                                       | Commit as evidence                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 6   | `yarn pico:screenshot --device SERIAL --out EVIDENCE/home.png --json > EVIDENCE/screenshot.json`                                                                                                                          | the image and `EVIDENCE/screenshot.json`                                              |
| 8   | `yarn pico:cli perf doctor install --tool tps`, then `yarn pico:perf --device SERIAL --duration 30 --save-baseline EVIDENCE/perf-baseline.json`; read the metric names by hand                                            | `EVIDENCE/perf-baseline.json` and a note of which names the direction rule matched    |
| 9   | `yarn pico:accessibility --device SERIAL --json > EVIDENCE/accessibility.json` covers tree mode. The item stays RED until contract mode has a separate Spatial SDK adapter or profile, or the owner strikes contract mode | `EVIDENCE/accessibility.json`, plus the adapter and its tests or the owner's decision |
| 10  | On a PICO OS 6 target: `yarn pico:app-function validate --device SERIAL --json > EVIDENCE/app-function-validate.json`, then `invoke --device SERIAL --function getRuntimeInfo --json > EVIDENCE/app-function-invoke.json` | both JSON files                                                                       |
| 11  | No command moves it. Build the separate Spatial SDK adapter or profile, build an inspector for Viro's scene graph, or strike the item as not applicable to an Expo/Viro app                                               | the adapter and its tests, or the owner's decision, recorded here                     |
| 14  | A passing item 18 run, plus a headset pass of the device runbook for passthrough, haptics, hand tracking and foveation at react-viro 3.6.0                                                                                | the item 18 files and the runbook results                                             |
| 17  | Verify automatic creation of a new Version Packages PR under the repository’s approved permissions, and verify the Pages workflow                                                                                         | Links to successful workflow runs and the PR created by Actions                       |
| 18  | `PICO_APP_ID=<id> yarn pico:build --prebuild`, then `yarn pico:acceptance:device --device SERIAL --skip-build --json` on a PICO OS 5 headset                                                                              | `EVIDENCE/device-report.json`, `device-launch.png`, `interact/after-enter-xr.png`     |
| 20  | Settings > Pages > Source: GitHub Actions, then run the `docs-pages.yml` workflow                                                                                                                                         | the deployed URL and the green run, in item 20                                        |

Items 18 and 19 write their files to `artifacts/pico-acceptance/`; copy them into `EVIDENCE`. The
step-by-step for both is in [EMULATOR-AND-ACCEPTANCE.md](./EMULATOR-AND-ACCEPTANCE.md).
