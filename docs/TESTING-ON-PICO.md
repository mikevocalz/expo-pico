# Testing on PICO

This is the order to test a change: unit tests on your computer, then the PICO OS 6 emulator, then a headset. Every command here is a real script in this repository. Flags, JSON output and exit codes are in PICO CLI automation; this page is the walkthrough.

Reference pages:

- [PICO CLI automation](PICO-CLI-AUTOMATION.md): every `yarn pico:*` command, its flags, JSON and exit codes
- [Emulator and acceptance runs](EMULATOR-AND-ACCEPTANCE.md): what the acceptance scripts do step by step, and how to record a result
- [Acceptance dashboard](ACCEPTANCE-DASHBOARD.md): what has and has not been proven on each target

## Emulator evidence is not headset evidence

Keep the two apart in what you test and in what you report.

| Question                                                         | Emulator (PICO OS 6, `pico-swan`) | Headset                |
| ---------------------------------------------------------------- | --------------------------------- | ---------------------- |
| Does the APK install, launch and keep a process?                 | yes                               | yes                    |
| Does the 2D panel render, and does "Enter the XR scene" respond? | yes                               | yes                    |
| Does the log show a crash, a missing `.so` or an OpenXR error?   | yes, for this ROM                 | yes                    |
| Does a `pico-os5` build work on PICO OS 5?                       | no: the emulator is OS 6 only     | yes, on OS 5 hardware  |
| Head, hand and eye tracking, controllers, passthrough            | no                                | yes                    |
| Frame rate, thermal behaviour, the PICO OpenXR runtime's timing  | no                                | yes (`yarn pico:perf`) |
| The entitlement check for the PICO app ID                        | no                                | yes                    |
| Spatial audio as heard in the headset                            | no                                | yes                    |

[Emulator and acceptance runs](EMULATOR-AND-ACCEPTANCE.md#why-emulator-and-hardware-results-are-kept-apart) explains how the scripts enforce this: every result carries `"evidenceClass": "emulator"` or `"hardware"`, and an emulator serial is refused where a headset is required, and the other way round.

## 1. Check your workstation

```sh
yarn pico:env --allow-doctor-failure
yarn pico:skills:verify --host claude-code   # only if you use a coding agent; see AGENTS.md
```

`pico:env` checks Node 22.18 or later, Java 17 or later, `ANDROID_HOME`, `adb`, the pinned PICO CLI and the framework pins. `--allow-doctor-failure` turns a failing `pico-cli doctor` into a warning, which is what you want until you have run `pico-cli setup`.

## 2. Run the unit tests

```sh
cd example && yarn test src/persona-call   # the persona call
cd example && yarn test                    # the whole example
yarn test:scripts                          # the yarn pico:* automation, from the repository root
```

These run against fakes and fixtures, not a device. They are the only evidence for the two-person motion channel today (`example/src/persona-call/__tests__/motionCall.test.ts`).

## 3. Pick the target and the XR mode

```sh
yarn pico:devices
yarn pico:devices --select            # the only online target; exit 4 for none or several
yarn pico:devices --device SERIAL --xr-mode pico-swan
```

Each target is classified from the PICO CLI's device type and `ro.build.display.id`:

| Profile        | Target                 | XR mode that accepts it |
| -------------- | ---------------------- | ----------------------- |
| `os5-hardware` | PICO OS 5 headset      | `pico-os5`              |
| `os6-hardware` | PICO OS 6 headset      | `pico-swan`             |
| `os6-emulator` | the PICO OS 6 emulator | `pico-swan`             |
| `unknown`      | anything else          | none; refused           |

`pico-os5` and `pico-swan` are separate builds, not a runtime switch. The mode is written into the APK's manifest at prebuild from `PICO_XR_MODE` (`example/app.config.ts`), and it defaults to `pico-os5`. `yarn pico:run` reads `com.pico.xrMode` from the APK before installing and stops with `apk-xr-mode-mismatch` when it does not match `--xr-mode`. A pass in one mode says nothing about the other.

Pass the serial to every device command with `--device`. The scripts refuse to guess a target.

## 4. Build

Prebuild whenever you change `app.config.ts`, a config plugin, native dependencies, `PICO_XR_MODE` or `PICO_APP_ID`:

```sh
# PICO OS 6 emulator, or a PICO OS 6 headset
PICO_XR_MODE=pico-swan yarn pico:build --prebuild

# PICO OS 5 headset; the app needs a registered PICO app ID to launch
PICO_APP_ID=<your app id> yarn pico:build --prebuild
```

`--prebuild` runs `yarn example:prebuild:android`, which regenerates `example/android` with `expo prebuild --clean`. Without it, `yarn pico:build` runs only `yarn example:assemble:pico`: a `picoDebug` assemble for `arm64-v8a`, followed by the 16 KB alignment check. The APK lands at `example/android/app/build/outputs/apk/pico/debug/app-pico-debug.apk`.

Without a registered app ID, PICO OS 5 closes the immersive app at launch. [An unregistered app ID blocks launch](PICO-ENTITLEMENT-BLOCKS-LAUNCH.md) has the details.

`EXPO_PUBLIC_*` values, such as the persona call's settings, are read from `example/.env.local` when the JavaScript bundle is built, so rebuild after changing them.

## 5. Test on the emulator

The emulator runs on Apple Silicon macOS or 64-bit Windows, needs 32 GB of free disk, and must be installed once by hand. [Emulator and acceptance runs](EMULATOR-AND-ACCEPTANCE.md#host-requirements) has the install commands.

Start it and install the build:

```sh
yarn pico:emulator list --json                       # data.avds lists the AVD names
yarn pico:emulator start --avd <name> --json         # data.serial, for example emulator-5554
yarn pico:run --device emulator-5554 --xr-mode pico-swan --skip-build
```

`pico:run` checks the target and the APK's XR mode, installs, launches, waits 3 seconds, confirms a process, and scans the log for crash lines. Drop `--skip-build` to build first.

The emulator has no controller input for the scene selector. To open a scene directly, set `EXPO_PUBLIC_XR_START_SCENE` before building. For the persona call:

```sh
# example/.env.local
EXPO_PUBLIC_XR_START_SCENE=persona-call
EXPO_PUBLIC_PERSONA_AUTOSTART=1   # optional: start the call without pressing Start call
```

Then rebuild, install and launch again. `EXPO_PUBLIC_XR_START_SCENE` accepts `studio`, `panorama`, `screen` and `persona-call` (`example/src/showcase/showcase.store.ts`). Leave it unset for normal use.

Capture what you see and read the log:

```sh
yarn pico:emulator screenshot --device emulator-5554 --out artifacts/emulator.png
yarn pico:emulator logs --device emulator-5554 --fail-on-error
yarn pico:emulator stop --avd <name>
```

Or run the whole sequence as one scripted acceptance run:

```sh
yarn pico:acceptance:emulator --avd <name> --skip-build --json
```

It starts the AVD, checks the target, runs the `pico:run` steps, saves a launch screenshot, taps "Enter the XR scene" through accessibility nodes, checks the process survived, and stops the emulator it started. The report goes to `artifacts/pico-acceptance/emulator-report.json`. The tap proves the app process survived; it does not prove the XR scene rendered, because Viro's scene publishes no accessibility nodes.

## 6. Test on a headset

1. Turn on developer mode and USB debugging on the headset, connect it, and accept the debugging prompt inside the headset.
2. Find the serial and check the profile:

   ```sh
   yarn pico:devices
   ```

3. Build for its OS: `pico-os5` with `PICO_APP_ID` for PICO OS 5, `PICO_XR_MODE=pico-swan` for PICO OS 6 (step 4).
4. Install and launch:

   ```sh
   yarn pico:run --device SERIAL --skip-build                       # PICO OS 5
   yarn pico:run --device SERIAL --xr-mode pico-swan --skip-build   # PICO OS 6
   ```

   Or one step at a time:

   ```sh
   yarn pico:install --device SERIAL
   yarn pico:launch --device SERIAL
   ```

5. Put the headset on and test the change by hand. For the persona call, that means the steps in [Persona call setup](PERSONA-CALL-SETUP.md#before-any-call).
6. Run the scripted acceptance run for the record:

   ```sh
   yarn pico:acceptance:device --device SERIAL --skip-build --json
   yarn pico:acceptance:device --device SERIAL --xr-mode pico-swan --skip-build --json   # PICO OS 6
   ```

   The report goes to `artifacts/pico-acceptance/device-report.json`, with `"evidenceClass": "hardware"`.

7. Measure the frame rate, which only a headset can do:

   ```sh
   yarn pico:perf --device SERIAL --duration 30 --save-baseline perf/baseline.json
   yarn pico:perf --device SERIAL --duration 30 --baseline perf/baseline.json   # after a change
   ```

   With `--baseline`, a metric that moved more than 10% in the worse direction exits 1.

Before you say a build is ready on a headset, check that the install actually happened (the `pico:install` or `pico:run` output) and that you saw a frame from it, either in the headset or with `yarn pico:screenshot`.

## Read logs

```sh
yarn pico:logs --device SERIAL                       # this app's recent logcat lines and the crash buffer
yarn pico:logs --device SERIAL --fail-on-error       # exit 1 on a crash, a missing .so, an OpenXR error or an ANR
yarn pico:logs --device SERIAL --lines 5000 --out artifacts/logcat.txt
yarn pico:logs --from-file artifacts/logcat.txt --fail-on-error   # scan a saved log, no device
```

`--package` defaults to `com.example.expopico`, and `--all-packages` reads the device-wide log. The scan counts lines in five categories: `unsatisfied-link`, `openxr-loader`, `fatal-exception`, `native-crash` and `anr`.

JavaScript `console` output goes to logcat. The persona call prefixes its lines:

| Prefix      | From                                                                                     | Look for                                                                                                                    |
| ----------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `[gemini]`  | `geminiLive.ts`                                                                          | `setupComplete — starting mic`, `mic peak …`, `heard: …`, `said: …`, `join timed out`                                       |
| `[persona]` | `personaCall.store.ts`, `gaussianPersona.ts`, `PersonaCallScene.tsx`, `callTransport.ts` | `own hands: …`, `… is not animated by GaussianExpo: …`, `hands unavailable`, `motion channels unavailable`, `frame skipped` |
| `[deform]`  | `personaCall.store.ts`                                                                   | `pushed=true jaw=… blink=…` once a second while a deform basis is driven                                                    |

The splat pass logs native lines through Viro's logger, tagged `Viro` and prefixed `SplatPass:` (`example/modules/splat-pass/CLAUDE.md`).

## Screenshots

```sh
yarn pico:screenshot --device SERIAL --out shots/persona.png
yarn pico:compare --baseline shots/persona.png --current shots/persona-new.png --threshold 0.01
```

An emulator writes PNG. A headset writes JPEG unless you pass `--spatial`, and `pico:compare` reads PNG only, so capture baselines on the emulator or with `--spatial`. `pico:screenshot` rejects a nearly black PNG (`blank-frame`); it cannot check a JPEG.

On a PICO 4 Ultra with PICO OS 5.15.7, `pico:screenshot` currently exits 5: PICO CLI 1.0.1 runs `cmd power wakeup` before it captures, and that ROM answers `Unknown command: wakeup`. `pico:acceptance:device` stops at the same step. Until a PICO CLI release skips the wake command, look at the headset itself or use the emulator for screenshots. The emulator capture works: `pico:acceptance:emulator` saved a 2160x2158 PNG on PICO Emulator 6.3.1.

## Metro and port forwarding

None of the `yarn pico:*` commands start Metro or run `adb reverse` (`scripts/pico/`). They install and test the APK as built.

If you also develop with Metro, for example with `cd example && yarn android:pico` (`expo run:android --variant picoDebug`), that workflow forwards the device's port 8081 to your computer. A debug build looks for Metro on its port 8081, so while that forward is in place and Metro is running, the app can load JavaScript from Metro instead of the code you built into the APK. Whether `assemblePicoDebug` embeds a bundle is not recorded in this repository.

So, before you test an APK you built, or collect any evidence:

```sh
adb -s SERIAL reverse --list
adb -s SERIAL reverse --remove tcp:8081   # if it is listed
```

Forward only the ports you need, such as the media gateway's for [YouTube in the spatial screen](YOUTUBE-IN-THE-SPATIAL-SCREEN.md#reach-the-gateway-from-the-device). The persona call's relay is reached over the LAN by IP address, not through `adb reverse` ([Persona call setup](PERSONA-CALL-SETUP.md#you-and-an-ai-avatar-over-fishjam)).

## Record what you found

`artifacts/` is git-ignored. To keep a result, follow [Record a result](EMULATOR-AND-ACCEPTANCE.md#record-a-result): copy the report and screenshots into `docs/evidence/<date>-<emulator|os5-hardware|os6-hardware>/`, add the `yarn pico:devices --json` output, and update only the dashboard item for the class the report names. Record failures the same way.
