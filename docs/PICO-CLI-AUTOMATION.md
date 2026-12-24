# PICO CLI automation

`scripts/pico/` wraps the PICO CLI in commands that validate their input, run the pinned
`@picoxr/pico-cli@1.0.0`, check what came back and exit with a code CI can act on. The entry point
is `node scripts/pico/main.mjs <command>`; each command also has a root script, `yarn pico:<command>`.

This repository is an Expo + React Native + Viro/OpenXR app. It is not a native PICO Spatial SDK or
Unity project, and several PICO CLI families only work on those. [What the CLI does not support
here](#what-the-cli-does-not-support-here) lists them with the CLI's own help text.

## What has been run, and what has not

- The pinned CLI itself: `--help` for every subcommand and flag this layer passes, plus `device list`,
  `doctor`, `project detect` and `project compat` with no device attached. `yarn test:pico-contract`
  repeats this, and CI runs it on every pull request.
- The CLI's payload shapes for a connected target were recorded by pointing the real CLI at a scripted
  fake `adb`. Those recordings are in `scripts/pico/fixtures/mocked-device.json`, and every test that
  uses them has "mocked device" in its title. The device content in them is invented.
- Nothing in this layer has been run against a PICO headset or the PICO emulator. Device
  classification, `interact`, `capture screenshot` on hardware, and `perf` metric names are unverified
  until someone runs them on a device. A passing mocked-device test is not device acceptance.

## Every command

All commands take `--json` (one JSON document on stdout instead of the text summary), `--dry-run`
(print the commands that would run and start nothing) and `--help`. Commands that touch a device
require `--device SERIAL`; none of them picks a device for you.

| Command              | What it runs                                                                                                                              | Needs a device                 |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `pico:env`           | `java -version`, `adb version`, `pico-cli --version`, `pico-cli doctor --format json`, `node --test scripts/nitro-peers.test.mjs`         | no                             |
| `pico:devices`       | `device list`, then `device info` and `device props --filter ro.build.display.id` per target                                              | no (lists nothing without one) |
| `pico:project`       | `project detect`, `project compat`                                                                                                        | no                             |
| `pico:build`         | `yarn example:assemble:pico` (`--prebuild` adds `yarn example:prebuild:android`)                                                          | no                             |
| `pico:install`       | `app install <apk> --device S --replace`                                                                                                  | yes                            |
| `pico:launch`        | `app launch`, then `app info` to confirm a pid                                                                                            | yes                            |
| `pico:run`           | target check, build, install, launch, log scan                                                                                            | yes                            |
| `pico:logs`          | `app logcat --package`, `log --buffer crash`                                                                                              | yes, or `--from-file`          |
| `pico:screenshot`    | `capture screenshot`                                                                                                                      | yes                            |
| `pico:compare`       | none; decodes two PNG files                                                                                                               | no                             |
| `pico:artifact`      | `aapt2 dump xmltree`, `scripts/verify-16kb-alignment.py`                                                                                  | no                             |
| `pico:perf`          | `perf doctor check`, `perf trace record`, `perf daemon`, `perf trace load`, `perf trace analysis frame.appOverview`, `perf session close` | yes, or `--metrics`            |
| `pico:accessibility` | `interact query`                                                                                                                          | yes                            |
| `pico:interact`      | `interact act`, `interact query`, `capture screenshot`                                                                                    | yes                            |

`pico:doctor` and `pico:capture` still go through the older wrapper, `scripts/pico-cli.mjs`.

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
`"error": { "code", "message", "details" }`, and `status` carries the same code.

### env

```
$ yarn pico:env
pico:env: env-not-ready (exit 3)
  pass node: Node 26.13.0; repo needs >=22.18.0
  pass java: Java 17; the Android build needs 17 or later
  pass android-sdk: ANDROID_HOME=/Users/dev/Library/Android/sdk
  pass adb: Android Debug Bridge version 1.0.41
  pass pico-cli-pin: @picoxr/pico-cli@1.0.0 resolves to pico-cli/1.0.0
  fail pico-cli-doctor: pico-cli doctor exited 3: pico-cli user-level environment has blocking issues.; PICO_HOME is not configured.; Android SDK is installed, but Platform 35 or Sources for Android 35 is missing (often from an interrupted download).
  pass framework-pins: expo@~59.0.3, react-native@0.89.1, react@19.3.0
  pass nitro-pins: scripts/nitro-peers.test.mjs passed
```

That output is from a workstation where `pico-cli setup` has never run, which is why doctor fails.
`--allow-doctor-failure` reports the same finding as `warn` and exits 0; use it in CI, where setup
never runs. A wrong Expo, React Native or Nitro pin exits 1 with `repo-pins-inconsistent`.

### devices

`yarn pico:devices` lists targets. `--select` picks the only online one and exits 4 when there are
none or several. `--device SERIAL` picks that one. A selected target is then checked against the app:
OS profile for the XR mode (`--xr-mode pico-os5` or `pico-swan`, default from `$PICO_XR_MODE`), ABI
`arm64-v8a`, and API level when `--min-sdk N` is given.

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
yarn pico:run --device SERIAL        # all of the above plus the target check and a log scan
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
camera without capturing. Neither has been tried on this app.

The CLI picks the format by target: an emulator writes PNG through `adb screencap`, a headset writes
JPEG through App Function unless `--spatial` is set. `pico:compare` reads PNG only, so capture
baselines to `.png` paths.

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
`--strict`. The CLI's column names were not observable without a real trace, so check the first
baseline by hand before trusting the direction rule.

```
$ yarn pico:perf --device absent-1
pico:perf: perf-tools-missing (exit 3)
  trace_processor_shell is not installed (Doctor check failed). Install it once with: npx --yes @picoxr/pico-cli@1.0.0 perf doctor install --tool tps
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

## Targets

| Target                    | XR mode     | What it can show                                                   |
| ------------------------- | ----------- | ------------------------------------------------------------------ |
| PICO OS 5 headset         | `pico-os5`  | the shipping OpenXR path: install, launch, logs, screenshots, perf |
| PICO OS 6 (Swan) emulator | `pico-swan` | the Swan build starts and its panel UI works                       |
| PICO OS 6 headset         | `pico-swan` | the Swan build on hardware                                         |

An emulator run says nothing about a headset. Tracking, controller input, passthrough, the PICO
OpenXR runtime's real frame timing, thermal behaviour and the entitlement check
(`docs/PICO-ENTITLEMENT-BLOCKS-LAUNCH.md`) need a physical headset. `pico:devices` refuses to pair an
OS 5 headset with `pico-swan` or an emulator with `pico-os5`, so one cannot stand in for the other.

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
- `example-android-pico` runs `yarn pico:artifact` on the APK it builds.

No CI job has a device. To gate a device run yourself:

```sh
yarn pico:env --allow-doctor-failure --json
yarn pico:run --device "$SERIAL" --json > run.json
yarn pico:logs --device "$SERIAL" --fail-on-error --out artifacts/logcat.txt
```

Run the contract test locally with `yarn test:pico-contract`. It downloads the CLI through `npx` and
keeps the CLI's home directory in a temporary folder.

## Troubleshooting

| Symptom                                  | Cause and fix                                                                                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `pico:env` exits 3 on `pico-cli-doctor`  | `pico-cli setup` has not run for this user. Run it yourself once, or pass `--allow-doctor-failure`. The layer never runs setup. |
| exit 4 `ambiguous-device`                | several targets are online; pass `--device SERIAL`                                                                              |
| exit 4 `device-not-found`                | the serial is not in `adb devices`; check the cable, developer mode and the authorization prompt in the headset                 |
| `pico:launch` exits 1 `not-running`      | the app died at start; run `yarn pico:logs --device SERIAL --fail-on-error`                                                     |
| `pico:screenshot` exits 1 `blank-frame`  | the display is asleep or the scene has not rendered; wake the headset and retry                                                 |
| `pico:compare` says the file is a JPEG   | a headset capture without `--spatial`; capture to a `.png` path with `--spatial --size WxH` or convert it                       |
| `pico:artifact` exits 3 `tool-missing`   | no `aapt2` under `$ANDROID_HOME/build-tools`                                                                                    |
| `pico:perf` exits 3 `perf-tools-missing` | install `trace_processor_shell` with the command in the message                                                                 |
| exit 6 `unsupported-on-this-rom`         | the ROM has no `uiautomator spatial` service; `interact` cannot run on it                                                       |
| exit 5 `cli-failed`                      | the PICO CLI's own message is in the summary; rerun with `--json` for its error code                                            |
