# PICO CLI automation

`scripts/pico/` wraps the pinned `@picoxr/pico-cli@1.0.1` in commands that validate their input, check what the CLI returned and exit with a code CI can act on.

The entry point is `node scripts/pico/main.mjs <command>`; each command also has a root script,
`yarn pico:<command>`. This page is the reference. Two guides walk through single tasks:
[App Functions](./APP-FUNCTIONS.md) and [Emulator and acceptance runs](./EMULATOR-AND-ACCEPTANCE.md).
[The acceptance dashboard](./ACCEPTANCE-DASHBOARD.md) records what is proven and what is not.

This repository is an Expo + React Native + Viro/OpenXR app. It is not a native PICO Spatial SDK or
Unity project, and several PICO CLI families only work on those. [What the CLI does not support
here](#what-the-cli-does-not-support-here) lists them with the CLI's own help text.

## What has been run, and what has not

- The pinned CLI itself: `--help` for every subcommand and flag this layer passes, plus `device list`,
  `doctor`, `project detect` and `project compat` with no device attached. The recorded output is in
  `scripts/pico/fixtures/recorded.json` (taken with CLI 1.0.0). `yarn test:pico-contract` repeats the
  `--help`, `device list` and `doctor` checks against the pinned release, and CI runs it on every
  pull request.
- The CLI's payload shapes for a connected target were recorded by pointing the real CLI at a scripted
  fake `adb`. Those recordings are in `scripts/pico/fixtures/mocked-device.json`, and every test that
  uses them has "mocked device" or "mocked emulator" in its title. The device content in them is
  invented.
- Nothing in this layer has been run against a PICO headset or the PICO emulator. Device
  classification, `interact`, `capture screenshot` on hardware, and `perf` metric names are unverified
  until someone runs them on a device. A passing mocked-device test is not device acceptance.
- The emulator commands were run against the real CLI on a host with no emulator installed, which is
  the exit 3 path (the `emulator*` entries in `scripts/pico/fixtures/recorded.json`). Starting an emulator, the Test Server commands (`config`, `input`), both acceptance
  scripts and every `app-function` call on a device are covered by mocked-device tests only. No App
  Function has been registered or invoked on a ROM.

## Every command

All commands take `--json` (one JSON document on stdout instead of the text summary), `--dry-run`
(print the commands that would run and start nothing) and `--help`. Commands that touch a device
require `--device SERIAL`. The one exception is `pico:devices --select`, which picks the only online
target and exits 4 when there are none or several.

| Command                    | What it runs                                                                                                                                                               | Needs a device                         |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `pico:env`                 | `java -version`, `adb version`, `pico-cli --version`, `pico-cli doctor --format json`, `node --test scripts/nitro-peers.test.mjs`                                          | no                                     |
| `pico:devices`             | `device list`, then `device info` and `device props --filter ro.build.display.id` per target                                                                               | no (lists nothing without one)         |
| `pico:project`             | `project detect`, `project compat`                                                                                                                                         | no                                     |
| `pico:build`               | `yarn example:assemble:pico` (`--prebuild` adds `yarn example:prebuild:android`)                                                                                           | no                                     |
| `pico:install`             | `app install <apk> --device S --replace`                                                                                                                                   | yes                                    |
| `pico:launch`              | `app launch`, then `app info` to confirm a pid                                                                                                                             | yes                                    |
| `pico:run`                 | target check, build, `aapt2` XR-mode check, install, launch, log scan                                                                                                      | yes                                    |
| `pico:logs`                | `app logcat --package`, `log --buffer crash`; `log` alone with `--all-packages`                                                                                            | yes, or `--from-file`                  |
| `pico:screenshot`          | `capture screenshot`                                                                                                                                                       | yes                                    |
| `pico:compare`             | none; decodes two PNG files                                                                                                                                                | no                                     |
| `pico:artifact`            | `aapt2 dump xmltree`, `scripts/verify-16kb-alignment.py`                                                                                                                   | no                                     |
| `pico:perf`                | `perf doctor check`, `perf trace record`, `perf daemon`, `perf trace load`, `perf trace analysis frame.appOverview`, `perf session close`                                  | yes, or `--metrics`                    |
| `pico:accessibility`       | `interact query`                                                                                                                                                           | yes                                    |
| `pico:interact`            | `interact act`, `interact query`, `capture screenshot`                                                                                                                     | yes                                    |
| `pico:emulator`            | `emulator list`, `status`, `start`, `stop`, `log`, `config get/set/reset`, `input status/mode/tap/drag`; `capture screenshot` and `app logcat` for `screenshot` and `logs` | an emulator, except `list` and `start` |
| `pico:app-function`        | `device info`, `app-function list`, `shell --command-file` running `cmd app_function execute-app-function`                                                                 | yes, Android 16                        |
| `pico:acceptance:emulator` | `pico:env`, `emulator list`, `emulator start`, the `pico:run` steps, `capture screenshot`, `interact`, `app info`, `emulator stop`                                         | starts one                             |
| `pico:acceptance:device`   | `pico:env`, `device list`, the `pico:run` steps, `capture screenshot`, `interact`, `app info`                                                                              | yes, a headset                         |

### Scripts outside the automation layer

These root scripts do not go through `scripts/pico/main.mjs`. They take no `--json` flag and do not
use the exit-code table below.

| Script                                                          | What it runs                                                                                                                                                                         | Needs a device |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- |
| `pico:doctor`                                                   | `scripts/pico-cli.mjs doctor`: `pico-cli doctor --format json`. Exits 1 when the CLI exits non-zero or reports `tool_status: FAILED`                                                 | no             |
| `pico:capture`                                                  | `scripts/pico-cli.mjs capture --device S --package ID --out DIR`: `device info`, `app logcat --lines 1000`, `capture screenshot` into `device.json`, `logcat.json`, `screenshot.png` | yes            |
| `pico:cli`                                                      | `npx --yes @picoxr/pico-cli@1.0.1` with the arguments you pass                                                                                                                       | depends        |
| `pico:setup`                                                    | `pico-cli setup`. Writes user-level configuration; see [PICO-AGENT-SKILLS.md](./PICO-AGENT-SKILLS.md#what-setup-writes)                                                              | no             |
| `pico:plugins:update`                                           | `pico-cli plugin update`                                                                                                                                                             | no             |
| `pico:knowledge:list`                                           | `pico-cli knowledge list`                                                                                                                                                            | no             |
| `pico:workflow:list`                                            | `pico-cli workflow list`                                                                                                                                                             | no             |
| `pico:skills:install`, `pico:skills:verify`, `pico:skills:list` | `scripts/pico/skills.mjs`; commands, flags and exit codes are in [PICO-AGENT-SKILLS.md](./PICO-AGENT-SKILLS.md#commands)                                                             | no             |

`scripts/pico-cli.mjs` is the older wrapper. It also accepts `devices`, `install` and `launch`, which
have no root script; use `pico:devices`, `pico:install` and `pico:launch` instead. `pico:doctor` and
`pico:capture` accept `--dry-run`, which prints each `npx` command as a JSON line.

### Exit codes

| Code | Meaning                                                                                         |
| ---- | ----------------------------------------------------------------------------------------------- |
| 0    | ok                                                                                              |
| 1    | a check failed: process not running, errors in the log, pixels changed, a regression, a bad APK |
| 2    | usage error: unknown flag, missing or malformed value                                           |
| 3    | environment not ready: a tool is missing, `pico-cli doctor` fails                               |
| 4    | no device, several devices without `--device`, or the serial is not online                      |
| 5    | the PICO CLI failed for another reason                                                          |
| 6    | unsupported for an Expo/Viro app, or the ROM lacks the backend                                  |
| 70   | internal error in the automation layer                                                          |

### JSON output

```json
{
  "schema": "expo-pico/pico-automation@1",
  "command": "devices",
  "ok": true,
  "status": "ok",
  "exitCode": 0,
  "dryRun": false,
  "summary": ["no devices are connected"],
  "data": { "targets": [] },
  "cli": [
    {
      "tool": "pico-cli",
      "args": ["device", "list", "--format", "json"],
      "exit": 0,
      "status": "SUCCESS"
    }
  ]
}
```

`cli` lists every process the command started, in order. A failure adds
`"error": { "code", "message", "details" }`, and `status` carries the same code. With `--dry-run`,
`status` is `dry-run`, each `cli` entry has `"planned": true`, and `summary` holds one
`would run: ...` line per command. `pico:emulator` and both acceptance scripts add a top-level
`"evidenceClass"` (`emulator` or `hardware`) on success, failure and dry run.

### env

```
$ yarn pico:env
pico:env: env-not-ready (exit 3)
  pass node: Node 26.13.0; repo needs >=22.18.0
  pass java: Java 17; the Android build needs 17 or later
  pass android-sdk: ANDROID_HOME=/Users/dev/Library/Android/sdk
  pass adb: Android Debug Bridge version 1.0.41
  pass pico-cli-pin: @picoxr/pico-cli@1.0.1 resolves to pico-cli/1.0.1
  fail pico-cli-doctor: pico-cli doctor exited 3: pico-cli user-level environment has blocking issues.; PICO_HOME is not configured.; Android SDK is installed, but Platform 35 or Sources for Android 35 is missing (often from an interrupted download).
  pass framework-pins: expo@~59.0.7, react-native@0.89.1, react@19.3.0
  pass nitro-pins: scripts/nitro-peers.test.mjs passed
```

That output is from a workstation where `pico-cli setup` has never run, which is why doctor fails.
`--allow-doctor-failure` reports the same finding as `warn` and exits 0; use it in CI, where setup
never runs. A wrong Expo, React Native or Nitro pin exits 1 with `repo-pins-inconsistent`.

### devices

`yarn pico:devices` lists targets. `--select` picks the only online one and exits 4 when there are
none or several. `--device SERIAL` picks that one. A selected target is then checked against the app:
OS profile for the XR mode (`--xr-mode pico-os5` or `pico-swan`; the default is `$PICO_XR_MODE`,
else `pico-os5`), ABI `arm64-v8a`, and API level when `--min-sdk N` is given. A target that fails a
check exits 1 with `incompatible-target`.

```
$ yarn pico:devices --select
pico:devices: no-device (exit 4)
  No device is online. Connect a headset or start the emulator, then rerun.
```

Each target gets one profile:

| Profile        | How it is decided                                                                                   |
| -------------- | --------------------------------------------------------------------------------------------------- |
| `os5-hardware` | the CLI reports `type: "real-device"` and `ro.build.display.id` starts with 5                       |
| `os6-hardware` | `real-device` and the ROM version starts with 6                                                     |
| `os6-emulator` | the CLI reports `emulator` and either the ROM version starts with 6 or the model names a PICO image |
| `unknown`      | anything else; refused as a target                                                                  |

`pico-os5` accepts only `os5-hardware`. `pico-swan` accepts `os6-emulator` and `os6-hardware`. The
ROM-version rule comes from reading the CLI's source and has not been checked against a headset.

### project

```
$ yarn pico:project
pico:project: ok (exit 0)
  pass not-a-spatial-project: project detect reports platform "unknown", configured platforms: none
  skip compat: example/android has no settings.gradle; run yarn example:prebuild:android
```

`project compat` compares a Gradle project's PICO Spatial SDK series with the installed tools. On
this app it answers `missing` ("A consistent Spatial SDK series could not be determined from project
declarations."), which the command reports as not applicable and does not count as a pass.

`yarn pico:project configure --platform spatial`, and any other `configure`, is refused:

```
pico:project: unsupported-for-expo-viro (exit 6)
  This repository is an Expo + React Native + Viro/OpenXR app, not a native PICO Spatial SDK or Unity project.
```

### build, install, launch, run

```sh
yarn pico:build                      # yarn example:assemble:pico
yarn pico:install --device SERIAL    # app install --replace, requires data.installed
yarn pico:launch --device SERIAL     # app launch, wait --settle-ms, then app info must show a pid
yarn pico:run --device SERIAL        # all of the above plus the target check, the APK XR-mode check and a log scan
```

The CLI's `app launch` says "Activity launch request completed; application readiness is not
verified." `pico:launch` therefore waits (3 seconds by default) and asks `app info` for a pid; no pid
exits 1 with `not-running`. `pico:run` stops at the first failing step and exits 1 when the log scan
finds a crash signature.

```
$ yarn pico:launch --device absent-1
pico:launch: device-not-found (exit 4)
  pico-cli app launch com.example.expopico --device absent-1 --format json failed (exit 3): --device absent-1 is not an online device. Available online devices: none.
```

### logs

Reads `app logcat --package` and the crash buffer (`log --buffer crash`), then counts lines per
category: `unsatisfied-link`, `openxr-loader`, `fatal-exception`, `native-crash` (signals, tombstones),
`anr`. `--fail-on-error` turns any match into exit 1, and also reports a package that is not running
as `process-not-running`. `--from-file` scans a saved logcat without a device:

```
$ yarn pico:logs --from-file scripts/pico/fixtures/logcat-crash.txt --fail-on-error
pico:logs: errors-found (exit 1)
  12 lines from scripts/pico/fixtures/logcat-crash.txt; 9 error lines in 5 categories
  fatal-exception x1: 12-23 10:00:02.000  4321  4321 E AndroidRuntime: FATAL EXCEPTION: main
  unsatisfied-link x2: 12-23 10:00:02.002  4321  4321 E AndroidRuntime: java.lang.UnsatisfiedLinkError: dlopen failed: library "libopenxr_loader.so" not found
  openxr-loader x2: 12-23 10:00:03.100  4400  4455 E OpenXR  : xrCreateInstance failed: XR_ERROR_RUNTIME_UNAVAILABLE
  native-crash x3: 12-23 10:00:04.000  4400  4455 F libc    : Fatal signal 11 (SIGSEGV), code 1 (SEGV_MAPERR), fault addr 0x0 in tid 4455 (GLThread)
  anr x1: 12-23 10:00:20.000  1200  1300 E ActivityManager: ANR in com.example.expopico (com.example.expopico/expo.modules.pico.PicoPanelActivity)
```

That fixture is hand-written to exercise the rules. It is not a log from a device.

### screenshot and compare

`yarn pico:screenshot --device SERIAL --out shots/home.png` runs `capture screenshot`, then checks
that the file exists and, for PNG, decodes it and rejects a frame with mean luminance under 10 of 255
(`blank-frame`; `--allow-blank` accepts it). `--spatial --size 1920x1080` asks for the raw spatial
capture. `--camera-text "look left 30 degrees"` passes the CLI's `--text`, which moves the camera
before the capture; the CLI's `capture camera` family moves the
camera without capturing. `--camera-text` was verified on the PICO OS 6 emulator on December 31, 2026.

The CLI picks the format by target: an emulator writes PNG through `adb screencap`, a headset writes
JPEG through App Function unless `--spatial` is set. `pico:compare` reads PNG only, so capture
baselines to `.png` paths.

On PICO OS 5 the CLI's headset capture fails before it captures anything: the ROM rejects
`cmd power wakeup`, its `screencap` rejects the option the CLI passes, and it has no screenshot App
Function. For those three failures, and only for a plain display capture (no `--spatial`, no
`--camera-text`), `pico:screenshot` captures with `adb screencap -p` and `adb pull` instead. The
output says so, and `data.route` is `adb-screencap`. adb writes PNG, so a `.jpg` path is saved with a
`.png` extension. Any other CLI failure is still reported as `cli-failed`.

```sh
yarn pico:compare --baseline shots/home.png --current shots/home-new.png --threshold 0.01
```

`compare` decodes both files with Node's zlib (8-bit RGB or RGBA, non-interlaced; anything else is a
usage error that names the format), counts pixels where any channel differs by more than
`--tolerance`, and exits 1 when the changed ratio is above `--threshold` or the sizes differ.

### artifact

```
$ yarn pico:artifact
pico:artifact: apk-missing (exit 1)
  example/android/app/build/outputs/apk/pico/debug/app-pico-debug.apk does not exist. Build it with: yarn pico:build
```

With an APK present it checks:

- `abi-arm64-v8a`: the APK contains `lib/arm64-v8a/*.so`.
- `manifest-required`: for `--flavor pico`, `pvr.app.type`, `expo.modules.pico.IMMERSIVE_ACTIVITY` and
  `expo.modules.pico.PicoPanelActivity`; `--require NAME` adds more, such as a permission.
- `manifest-flavor-isolation`: no Meta entries in a pico APK, no PICO entries in a quest APK.
- `openxr-loader`: `libopenxr_loader.so` is packaged, or declared with `<uses-native-library>`.
- `16kb-alignment`: `scripts/verify-16kb-alignment.py`, with the same allowlist as `yarn verify:apk:pico`.

CI runs it on the APK the `example-android-pico` job builds.

### perf

```sh
yarn pico:perf --device SERIAL --duration 30 --save-baseline perf/baseline.json
yarn pico:perf --device SERIAL --duration 30 --baseline perf/baseline.json
yarn pico:perf --metrics artifacts/pico-perf/perf-metrics.json --baseline perf/baseline.json
```

A recording runs `perf doctor check --tool tps`, `perf trace record` (standard Perfetto), starts the
perf daemon if it is not running, `perf trace load --spatial-diagnose false`, `perf trace analysis
frame.appOverview`, then closes the session and stops the daemon if this run started it. The numbers
in the CLI's analysis tables become `name: value` metrics in `perf-metrics.json`.

With `--baseline`, a metric that moved more than `--max-regression-pct` (default 10) in the worse
direction exits 1. Direction comes from the metric name (`fps` up is good; durations, jank and counts
up is bad). A metric whose direction the layer cannot tell is listed as `changed` and fails only with
`--strict`. The names a PICO 4 Ultra trace returned (PICO CLI 1.0.1, December 31, 2026) are in
`scripts/pico/fixtures/perf-metrics-os5.json`, and a test checks each has a known direction:
`frame_count` and the in-budget bucket (`frameBucketDistribution[<11ms].cnt`) count up as good.
A new metric name from another ROM or CLI release still needs a look by hand.

```
$ yarn pico:perf --device absent-1
pico:perf: perf-tools-missing (exit 3)
  trace_processor_shell is not installed (Doctor check failed). Install it once with: npx --yes @picoxr/pico-cli@1.0.1 perf doctor install --tool tps
```

### accessibility

`yarn pico:accessibility --device SERIAL` runs `interact query` on the foreground app and exits 1 on:

- `unlabeled-interactive`: a control with actions and no name.
- `no-accessible-controls`: the tree is empty.
- `partial-tree`: the CLI says the snapshot is partial.

`interact query` reads Android accessibility nodes through the ROM's `uiautomator spatial` service.
It sees React Native views in the app's 2D panel. It does not see objects inside Viro's GL scene,
which have no accessibility nodes. A ROM without that service answers `ROM_BACKEND_UNAVAILABLE`, which
this layer reports as `unsupported-on-this-rom` with exit 6.

`--mode contract` and `--mode scene` return `unsupported-for-expo-viro` with exit 6; see below.

### interact

```json
{
  "steps": [
    { "tap": { "text": "Enter scene", "role": "Button" } },
    { "type": { "text": "Room code", "value": "abc" } },
    { "wait": 500 },
    { "assertText": "Lobby" },
    { "screenshot": "lobby.png" }
  ]
}
```

`yarn pico:interact --device SERIAL --script flow.json` validates the whole file first, then runs the
steps in order: `tap` and `type` through `interact act` (`click`, `set_text`), `assertText` through
`interact query --text`, `screenshot` through `capture screenshot` into `--out`. It stops at the
first failing step; a failed `assertText` exits 1 with `assertion-failed`. Targets are matched by
visible text and role, never by coordinates.

### emulator

```sh
yarn pico:emulator list --json
yarn pico:emulator start --avd Pico_Emulator_6_0 --json     # prints the adb serial
yarn pico:emulator status --device emulator-5554
yarn pico:emulator config set quality low --device emulator-5554 --avd Pico_Emulator_6_0
yarn pico:emulator input tap --device emulator-5554 --source controller --hand right --x 0.5 --y 0.5
yarn pico:emulator screenshot --device emulator-5554 --out artifacts/emulator.png
yarn pico:emulator logs --device emulator-5554 --fail-on-error
yarn pico:emulator stop --avd Pico_Emulator_6_0
```

Each action maps to one CLI call: `emulator list`, `emulator start --avd`, `emulator status
--adb-device`, `emulator stop --avd|--adb-device --yes`, `emulator log <avd> --last`
(`logs --launch-log`), `emulator config get|set|reset` and `emulator input status|mode|tap|drag`.
`screenshot` and `logs` are `pico:screenshot` and `pico:logs` with the target checked first, so their
options and exit codes are the same.

- The target is always named: `--avd` to start, `--device` for a running emulator. `--device` must be
  an online target that classifies as `os6-emulator`; a headset serial exits 4 `wrong-target-class`.
- `start` waits for `sys.boot_completed` (240 s by default, `--boot-timeout-s` from 30 to 900), then
  prints the serial. A timeout exits 5 `emulator-boot-timeout`; a start that returns no ADB device
  exits 5 `emulator-start-incomplete`.
- `status` exits 1 `emulator-offline` when the CLI reports the emulator's ADB connection as offline.
- The CLI's `config` and `input` commands take no device flag. They talk to the emulator's Host Test
  Server on `127.0.0.1`, so with two emulators running the layer cannot say which one answers and
  exits 4 `ambiguous-device`. When the Test Server does not answer the exit is 6
  `emulator-test-server-unavailable`.
- `config set quality` can restart the emulator. The CLI asks for confirmation and the layer passes
  `--yes`, so run it only when a restart is acceptable.
- Nothing is downloaded. With no bundle installed, `list` and `start` exit 3 `emulator-not-installed`
  and print `npx --yes @picoxr/pico-cli@1.0.1 emulator install`; `start` with a missing AVD exits 3
  `avd-not-found` with `emulator create --avd <name> -y`. Run those two commands yourself. PICO asks
  for 32 GB of free disk for the emulator, and the CLI stores it under `~/.pico`.
- An action that takes `--device` exits 4 when that serial is not online.
- The CLI's emulator module supports Apple Silicon macOS and Windows. Any other host, Linux and
  Intel Macs included, exits 6 `unsupported-host` before the CLI is started.

Every result carries `"evidenceClass": "emulator"` at the top level; successful results repeat it
inside `data`. [Emulator and acceptance runs](./EMULATOR-AND-ACCEPTANCE.md) is the walkthrough.

### app-function

App Functions are an Android 16 platform feature (`android.app.appfunctions`): an app declares an
`AppFunctionService` and a metadata asset, the platform indexes the functions, and a caller with the
right permission runs them. The PICO CLI reaches them over ADB through `cmd app_function`. A plain
Android app can declare them, so the Expo/Viro app does, with no Spatial SDK involved.

Declare functions in app config and answer them in JS:

```ts
// app.config.ts
['@expo-pico/core', { appFunctions: [{ id: 'getRuntimeInfo' }] }];

// index.js, at module scope
import { addAppFunctionHandlers, getXrMode } from '@expo-pico/core';
addAppFunctionHandlers({ getRuntimeInfo: () => ({ xrMode: getXrMode() }) });
```

The plugin writes `assets/pico_app_functions.xml` into the pico (and dual) source set and adds one
`<service>` for `expo.modules.pico.appfunctions.PicoAppFunctionService` to that flavor's manifest,
bound by `android.permission.BIND_APP_FUNCTION_SERVICE`. An id must start with a letter and use
letters, digits, `_`, `.`, `#` or `-`; prebuild fails on anything else. The service hands each call
to JS through the `PicoAppFunctions` Nitro object. A handler returns a JSON-serialisable value. An
error whose message starts with `INVALID_ARGUMENT:` reaches the caller as code 1001, an id with no
handler as 1003, any other error as 3000, and a call nobody answers within 30 seconds as 3000.

```sh
yarn pico:app-function list --device SERIAL --json
yarn pico:app-function validate --device SERIAL            # ids from the generated asset
yarn pico:app-function invoke --device SERIAL --function getRuntimeInfo --params '{}' --json
```

- `list` runs `app-function list <package> --device S`.
- `validate` compares that list with `--expect` ids, or with the ids in the asset prebuild wrote
  (`example/android/app/src/pico/assets/pico_app_functions.xml`, or `--declared FILE`). A declared
  function the platform has not registered exits 1 `not-registered`; an asset with no ids exits 1
  `nothing-declared`.
- `invoke` checks the id is registered (exit 1 `function-not-registered` when it is not), then runs
  `cmd app_function execute-app-function` with `--package`, `--function`, `--parameters` and
  `--timeout-duration` on the device through `shell --command-file`, with the package, id and
  parameters single-quoted. `--timeout-s` sets the duration (1 to 600, default 30). The pinned CLI has no
  subcommand that invokes an arbitrary function. The function's own failure exits 1
  `app-function-error`, a timeout exits 1 `app-function-timeout`.
- A target below API 36 exits 6 `unsupported-on-this-rom` before anything is listed or invoked. That includes
  every PICO OS 5 headset. A ROM at API 36 without the `app_function` shell service exits 6 the same
  way.
- `agent` and `system` exit 6 `unsupported-for-expo-viro`. Calling other apps' functions as an agent,
  and the headset functions served by `com.pico.assistant` (battery, display, recenter, clipboard),
  are not functions of this app. Use `yarn pico:cli app-function --help` for those; they need a
  physical headset.

[App Functions](./APP-FUNCTIONS.md) covers the config plugin option, the JS API and the tests.

### Acceptance scripts

```sh
yarn pico:acceptance:emulator --avd Pico_Emulator_6_0 --json
yarn pico:acceptance:device --device SERIAL --json
```

Both run the same steps and write one report, `artifacts/pico-acceptance/<target>-report.json`
(`artifacts/` is git-ignored; `--out DIR` changes the directory), next to the launch screenshot
`<target>-launch.png`. `<target>` is `emulator` or `device`. The step names below are the ones in the
report's `steps` array:

1. `env`: the `pico:env` checks, with a failing `pico-cli doctor` tolerated.
2. `emulator-start` (emulator only): the `pico:emulator start` path, including the exit 3 cases.
3. `target`: the serial must classify as `os6-emulator`, or as `os5-hardware` or `os6-hardware` for
   the device script.
4. `run`: `pico:run`, with `pico-swan` on the emulator and `pico-os5` on a device unless `--xr-mode`
   says otherwise. Its own steps (`target`, `build`, `apk-xr-mode`, `install`, `launch`, `logs`)
   are in the entry's `data.steps`. The app process must be alive and the log clean.
   `--skip-build` installs the existing APK. `apk-xr-mode` reads the `com.pico.xrMode` meta-data
   from that APK with `aapt2` and fails with `apk-xr-mode-mismatch` when it is not the XR mode of
   the run, so an APK built for the other mode is never installed.
5. `screenshot`: `capture screenshot`, rejected when blank.
6. `interact`: `scripts/pico/acceptance-interact.json` asserts that "Enter the XR scene" is on the
   home panel, taps it, waits 3 seconds and saves `interact/after-enter-xr.png`. Then `app info`
   must still report the app running. A ROM without the accessibility backend records the step as
   `skipped` with the reason. `--skip-interact` leaves it out; `--script FILE` runs another script.
7. `emulator-stop` (emulator only): stops the emulator this run started, also after a failure. An
   emulator that was already running stays up, and `--keep-running` leaves a started one up.

The first failing step ends the run and its exit code is the script's exit code. The report names it
in `failedStep` (a failed build, install, launch or log scan is reported as `run`) and carries
`evidenceClass`: `emulator` for the first script, `hardware` for the second. A report is evidence
for its own class only. Neither script has been run on a target yet;
[Emulator and acceptance runs](./EMULATOR-AND-ACCEPTANCE.md) has the walkthrough and says how to
record a result.

## Targets

| Target                    | XR mode     | What it can show                                                   |
| ------------------------- | ----------- | ------------------------------------------------------------------ |
| PICO OS 5 headset         | `pico-os5`  | the shipping OpenXR path: install, launch, logs, screenshots, perf |
| PICO OS 6 (Swan) emulator | `pico-swan` | the Swan build starts and its panel UI works                       |
| PICO OS 6 headset         | `pico-swan` | the Swan build on hardware                                         |

What each class of evidence can show:

| Evidence                        | Script                     | Shows                                                                                                                  |
| ------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| PICO OS 5 hardware (`hardware`) | `pico:acceptance:device`   | the shipping OpenXR build installs, starts, stays up, renders a frame, has a usable panel                              |
| PICO OS 6 emulator (`emulator`) | `pico:acceptance:emulator` | the Swan build does the same on the PICO OS 6 image                                                                    |
| Physical headset only           | none of the above          | tracking, controllers, passthrough, real frame timing, thermals, the entitlement check, `com.pico.assistant` functions |

An emulator run says nothing about a headset. Tracking, controller input, passthrough, the PICO
OpenXR runtime's real frame timing, thermal behaviour and the entitlement check
(`docs/PICO-ENTITLEMENT-BLOCKS-LAUNCH.md`) need a physical headset. `pico:devices` refuses to pair a
PICO OS 5 headset with `pico-swan` or an emulator with `pico-os5`, so one cannot stand in for the other.

## What the CLI does not support here

| CLI family                                                        | Its own help text                                                                                                 | Here                                                             |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `project configure --platform <spatial\|unity>`                   | "Install the platform plugin and Knowledge selection into the project"                                            | refused, exit 6                                                  |
| `accessibility contract\|inventory\|project-audit\|runtime-audit` | "Author and verify Contract-driven accessibility for Spatial apps"                                                | `pico:accessibility --mode contract` exits 6                     |
| `scene-inspector`                                                 | "Inspect live EC data, follow changes, and export Spatial scenes"; attaches to "a debuggable Spatial app"         | `pico:accessibility --mode scene` exits 6                        |
| `project compat`                                                  | "Check project, installed tool, and PICO runtime version compatibility"; its checks look for a Spatial SDK series | runs, reported as not applicable                                 |
| `capture camera`                                                  | "Move, observe, track, inspect, or reset the camera independently of capture"                                     | reachable only through `pico:screenshot --camera-text`; untested |

To use those families, work in a separate checkout of a native Spatial SDK project.

## CI

- `verify` runs the unit tests through `yarn test:scripts`. They start no PICO CLI process.
- `pico-cli-contract` fetches the pinned CLI in one step and runs `scripts/pico/contract.test.mjs` in
  the next. A red fetch step is the npm registry; a red test step means a subcommand or flag this
  layer uses is gone from the pinned release.
- `example-android-pico` is a matrix over `pico-os5` and `pico-swan`. Each entry builds the APK,
  checks that its manifest names that XR mode, and runs `yarn pico:artifact --json` on it.
- The App Function Kotlin sits in the core module's `main` source set
  (`packages/expo-pico-core/android/src/appfunctions`), so `example-android` compiles it for the
  mobile, quest and pico flavors and `example-android-pico` compiles it again for pico. The same
  job runs its JVM tests, `PicoAppFunctionCallTest` and `PicoAppFunctionDispatcherTest`, with
  `:expo-pico_core:testPicoDebugUnitTest`.
- `pico-agent-skills` installs the agent skills with the pinned CLI and verifies them; see
  [PICO-AGENT-SKILLS.md](./PICO-AGENT-SKILLS.md#tests).
- There is no emulator job. The pinned CLI's emulator module reports `unsupported` on Linux and PICO
  lists Apple Silicon macOS and Windows as the only hosts, so a job on `ubuntu-latest` could only
  ever skip. `pico-cli-contract` checks the emulator and `app-function` subcommands and flags instead,
  and runs `pico:emulator list` through the real CLI to hold the exit 6 path on Linux.

No CI job has a device. To gate a device run yourself:

```sh
yarn pico:env --allow-doctor-failure --json
yarn pico:run --device "$SERIAL" --json > run.json
yarn pico:logs --device "$SERIAL" --fail-on-error --out artifacts/logcat.txt
```

Run the contract test locally with `yarn test:pico-contract`. It downloads the CLI through `npx` and
keeps the CLI's home directory in a temporary folder.

## Troubleshooting

| Symptom                                  | Cause and fix                                                                                                                                                                 |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pico:env` exits 3 on `pico-cli-doctor`  | `pico-cli setup` has not run for this user. Run it yourself once, or pass `--allow-doctor-failure`. The layer never runs setup.                                               |
| exit 4 `ambiguous-device`                | several targets are online; pass `--device SERIAL`                                                                                                                            |
| exit 4 `device-not-found`                | the serial is not in `adb devices`; check the cable, developer mode and the authorization prompt in the headset                                                               |
| `pico:launch` exits 1 `not-running`      | the app died at start; run `yarn pico:logs --device SERIAL --fail-on-error`                                                                                                   |
| `pico:screenshot` exits 1 `blank-frame`  | the display is asleep or the scene has not rendered; wake the headset and retry                                                                                               |
| `pico:compare` says the file is a JPEG   | a headset capture without `--spatial`; capture to a `.png` path with `--spatial --size WxH` or convert it                                                                     |
| `pico:artifact` exits 3 `tool-missing`   | no `aapt2` under `$ANDROID_HOME/build-tools`                                                                                                                                  |
| `pico:perf` exits 3 `perf-tools-missing` | install `trace_processor_shell` with the command in the message                                                                                                               |
| exit 6 `unsupported-on-this-rom`         | the ROM has no `uiautomator spatial` service; `interact` cannot run on it. From `pico:app-function`: the ROM is older than Android 16, or has no `app_function` shell service |
| exit 3 `emulator-not-installed`          | no emulator bundle under `~/.pico`; run the `emulator install` command in the message (32 GB free disk)                                                                       |
| exit 3 `avd-not-found`                   | the bundle is installed but the AVD is not; run the `emulator create --avd` command in the message                                                                            |
| `pico:app-function validate` exits 1     | the platform has not indexed the function: rebuild after prebuild, reinstall, and give the indexer a few seconds after install                                                |
| exit 5 `cli-failed`                      | the PICO CLI's own message is in the summary; rerun with `--json` for its error code                                                                                          |
