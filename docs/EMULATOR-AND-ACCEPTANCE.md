# Emulator and acceptance runs

Start the PICO OS 6 emulator with `yarn pico:emulator`, then run the end-to-end acceptance script on it or on a headset and record the report as evidence.

Neither acceptance script has been run on a target. Nothing in this repository has been run on the
PICO emulator, and CI has no emulator job. The scripts are unit-tested against a mocked device and
a mocked emulator (`scripts/pico/emulator.test.mjs`), and the PICO CLI subcommands they call are
checked against the real pinned CLI in CI (`scripts/pico/contract.test.mjs`). Treat the first real
run as a test of the scripts as well as of the app.

Flags, JSON fields and exit codes for every command are in
[PICO-CLI-AUTOMATION.md](./PICO-CLI-AUTOMATION.md). This page is the order to do things in.

## The three commands

| Command                         | Target                    | Evidence class |
| ------------------------------- | ------------------------- | -------------- |
| `yarn pico:emulator <action>`   | the PICO OS 6 emulator    | `emulator`     |
| `yarn pico:acceptance:emulator` | an emulator AVD it starts | `emulator`     |
| `yarn pico:acceptance:device`   | a connected PICO headset  | `hardware`     |

## Host requirements

For any run:

- Node 22.18.0 or later, Java 17 or later, `ANDROID_HOME` (or `ANDROID_SDK_ROOT`) set, and `adb` on
  `PATH`. `yarn pico:env --allow-doctor-failure` checks all four.
- A prebuilt `example/android`. `yarn pico:build --prebuild` generates it and builds the APK.

For the emulator:

- Apple Silicon macOS, or 64-bit Windows. PICO lists macOS 14 and Windows 10 or 11. Linux and Intel
  Macs are refused with exit 6 `unsupported-host` before the PICO CLI starts. This is why there is
  no emulator job in CI: the runners are `ubuntu-latest`.
- At least 32 GB of free disk. The CLI stores the emulator under `~/.pico`.
- An installed emulator bundle and an AVD. The automation never downloads either. Install them
  yourself, once:

  ```sh
  npx --yes @picoxr/pico-cli@1.0.1 emulator install
  npx --yes @picoxr/pico-cli@1.0.1 emulator create --avd <name> -y
  ```

For a headset:

- A PICO headset online in `adb devices`, with the debugging prompt accepted in the headset.
- A build with a PICO app ID that is registered for the package. Without one, PICO OS closes the
  app at launch; [PICO-ENTITLEMENT-BLOCKS-LAUNCH.md](./PICO-ENTITLEMENT-BLOCKS-LAUNCH.md) records
  that on a PICO 4 Ultra on 2026-09-18. Export `PICO_APP_ID` before the prebuild.

## Emulator walkthrough

1. Check the workstation.

   ```sh
   yarn pico:env --allow-doctor-failure
   ```

2. See what is installed.

   ```sh
   yarn pico:emulator list --json
   ```

   Exit 3 `emulator-not-installed` means no bundle; run the `emulator install` command above.
   Otherwise `data.avds` lists the AVD names.

3. Build the example in `pico-swan` mode. The XR mode is fixed at prebuild by `PICO_XR_MODE`
   (`example/app.config.ts`), and it defaults to `pico-os5`.

   ```sh
   PICO_XR_MODE=pico-swan yarn pico:build --prebuild
   ```

   CI builds both modes: the `example-android-pico` job is a matrix over `pico-os5` and
   `pico-swan`, and each entry checks that the APK's manifest names its mode. That shows the
   `pico-swan` example compiles and links. It has not been installed on an emulator or a headset.

4. Run the acceptance script against the AVD.

   ```sh
   yarn pico:acceptance:emulator --avd <name> --skip-build --json
   ```

   Drop `--skip-build` to rebuild the APK from the existing `example/android` first.

To drive the emulator by hand instead, start it and pass the serial it prints to the other
commands:

```sh
yarn pico:emulator start --avd <name> --json        # data.serial, for example emulator-5554
yarn pico:run --device emulator-5554 --xr-mode pico-swan --skip-build
yarn pico:emulator screenshot --device emulator-5554 --out artifacts/emulator.png
yarn pico:emulator logs --device emulator-5554 --fail-on-error
yarn pico:emulator stop --avd <name>
```

`pico:run` reads the `com.pico.xrMode` meta-data from the APK with `aapt2` before it installs.
If you skip step 3 and the APK in `example/android` was built for `pico-os5`, the `run` step
fails with `apk-xr-mode-mismatch` (exit 1) and nothing is installed. The check needs `aapt2`
under `$ANDROID_HOME/build-tools`.

## Headset walkthrough

```sh
yarn pico:devices                                   # find the serial and its profile
PICO_APP_ID=<your id> yarn pico:build --prebuild    # pico-os5 is the default XR mode
yarn pico:acceptance:device --device SERIAL --skip-build --json
```

The device script accepts a target that classifies as `os5-hardware` or `os6-hardware`, and it
defaults to `--xr-mode pico-os5`. On a PICO OS 6 headset pass `--xr-mode pico-swan` and prebuild
with `PICO_XR_MODE=pico-swan`; with the default, the `run` step fails with `incompatible-target`.
An APK prebuilt for the other mode fails the same step with `apk-xr-mode-mismatch`.

## What the acceptance run does, in order

Both scripts are `node scripts/pico/main.mjs acceptance --target emulator|device`. These are the
steps as they appear in the report:

| #   | Step             | What it runs                                                                                                                                                                                                       | Fails when                                                                                                                    |
| --- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| 1   | `env`            | the `pico:env` checks: Node, Java, Android SDK, `adb`, the CLI pin, `pico-cli doctor`, framework and Nitro pins. A failing doctor is a warning here.                                                               | a tool is missing (exit 3) or a pin is wrong (exit 1)                                                                         |
| 2   | `emulator-start` | emulator only: `emulator list`, `emulator start --avd`, then polls `sys.boot_completed` every 3 seconds for up to `--boot-timeout-s` (default 240)                                                                 | no bundle or AVD (exit 3), no ADB device returned or no boot in time (exit 5)                                                 |
| 3   | `target`         | `device list`, `device info`, `device props`: the serial must be online and classify as `os6-emulator`, or as `os5-hardware` or `os6-hardware` for the device script                                               | the serial is offline (exit 4 `device-not-found`) or of the wrong class (exit 4 `wrong-target-class`)                         |
| 4   | `run`            | `pico:run`: the target check against the XR mode, `yarn example:assemble:pico` unless `--skip-build`, the APK's `com.pico.xrMode` against the XR mode, `app install --replace`, `app launch`, `app info`, log scan | the target or the APK does not fit the XR mode, the build fails, no pid after 3 seconds, or the log has a crash line (exit 1) |
| 5   | `screenshot`     | `capture screenshot` to `emulator-launch.png` or `device-launch.jpg`                                                                                                                                               | no file, or a PNG with mean luminance under 10 of 255 (exit 1 `blank-frame`)                                                  |
| 6   | `interact`       | `scripts/pico/acceptance-interact.json`: assert "Enter the XR scene" is on screen, tap it, wait 3 seconds, save `interact/after-enter-xr.png`; then `app info`                                                     | the text is not found (exit 1 `assertion-failed`) or the app has no process afterwards (exit 1 `not-running`)                 |
| 7   | `emulator-stop`  | emulator only: `emulator stop --avd --yes`                                                                                                                                                                         | the CLI fails; this does not change the run's exit code                                                                       |

Details that change how to read a result:

- The first failing step ends the run. Its exit code is the script's exit code and its name is the
  report's `failedStep`.
- A failed build, install, launch or log scan is reported as `run`. The sub-step is in that entry's
  `data.steps`.
- `emulator-stop` runs after a failure too. It stops only an emulator this run started: one that
  was already up stays up, and so does a started one with `--keep-running`.
- A ROM without the `uiautomator spatial` accessibility service cannot run `interact`. The step is
  recorded as `skipped` with the reason and the run continues. `--skip-interact` leaves the step
  out of the report.
- The `interact` step reads Android accessibility nodes, so it sees the React Native home panel and
  not Viro's GL scene. After the tap it proves that the app process survived. It does not prove
  that the XR scene rendered.
- On a JPEG capture, which is what a headset writes without `--spatial`, the blank-frame check is
  skipped: the file is saved and not decoded.

Run either script with `--dry-run` to print every command it would start, in order, without
starting any of them.

## Artifacts

Everything goes under `artifacts/pico-acceptance/`, which is git-ignored. `--out DIR` changes the
directory; it must stay inside the working directory.

| File                                       | Written by     | Contents                                              |
| ------------------------------------------ | -------------- | ----------------------------------------------------- |
| `<target>-report.json`                     | the run itself | the report below; written on pass and on failure      |
| `emulator-launch.png`, `device-launch.jpg` | `screenshot`   | the frame after launch (a headset captures JPEG only) |
| `interact/after-enter-xr.png`              | `interact`     | the frame 3 seconds after the tap                     |

`<target>` is `emulator` or `device`. A second run overwrites the first.

The report:

```json
{
  "schema": "expo-pico/pico-acceptance@1",
  "evidenceClass": "emulator",
  "target": "emulator",
  "serial": "emulator-5554",
  "avd": "<name>",
  "package": "com.example.expopico",
  "passed": true,
  "failedStep": null,
  "steps": [{ "step": "env", "status": "ok", "exitCode": 0, "summary": [], "data": {} }]
}
```

`evidenceClass` is `emulator` or `hardware`. With `--json` the same object is in the command's
`data`, with the report's path in `data.report`. A usage error (exit 2), an unsupported host
(exit 6) and `--dry-run` write no report.

## Exit codes

The script exits with the failing step's code, from the table in
[PICO-CLI-AUTOMATION.md](./PICO-CLI-AUTOMATION.md#exit-codes):

| Exit | Typical cause in an acceptance run                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------ |
| 0    | every step passed, or `interact` was skipped on a ROM without the accessibility service                                  |
| 1    | incompatible target for the XR mode, build failed, app not running, crash line in the log, blank frame, failed assertion |
| 2    | `--target emulator` without `--avd`, `--target device` without `--device`, a malformed flag                              |
| 3    | a host tool is missing, or the emulator bundle or AVD is not installed                                                   |
| 4    | the serial is not online, or it is the wrong class of target                                                             |
| 5    | the PICO CLI failed, or the emulator did not boot in time                                                                |
| 6    | emulator run on a host that is not Apple Silicon macOS or Windows                                                        |

## Why emulator and hardware results are kept apart

PICO OS 5 hardware and the PICO OS 6 emulator are different targets with different XR modes
(`pico-os5` and `pico-swan`), and the emulator cannot show what a headset does: tracking,
controller input, passthrough, the PICO OpenXR runtime's frame timing, thermal behaviour and the
entitlement check. An emulator pass is never hardware evidence.

The scripts enforce this in four places:

- Each target gets one profile, `os5-hardware`, `os6-hardware`, `os6-emulator` or `unknown`, from
  the CLI's device type and `ro.build.display.id`. `unknown` is refused.
- `pico-os5` accepts only `os5-hardware`. `pico-swan` accepts `os6-emulator` and `os6-hardware`.
- `pico:emulator` and `pico:acceptance:emulator` refuse a headset serial, and
  `pico:acceptance:device` refuses an emulator serial, with exit 4 `wrong-target-class`.
- Every result from `pico:emulator` and both acceptance scripts carries `evidenceClass`, on
  success, failure and dry run.

The profile rule reads the ROM version from `ro.build.display.id`. That rule comes from reading the
CLI's source and has not been checked against a headset or an emulator image.

## Record a result

`artifacts/` is not tracked, so a run leaves nothing in the repository until you copy it in.

1. Copy the report and both screenshots to
   `docs/evidence/<YYYY-MM-DD>-<emulator|os5-hardware|os6-hardware>/`.
2. Add `yarn pico:devices --device SERIAL --xr-mode <mode> --json` output as `target.json` in the
   same directory. It records the model, ROM version, API level and profile. For an emulator, take
   it before the run stops the emulator: pass `--keep-running`.
3. Update the matching item in [ACCEPTANCE-DASHBOARD.md](./ACCEPTANCE-DASHBOARD.md): link the
   directory, give the commit the APK was built from, and change the status only for the class the
   report names. A report with `"evidenceClass": "emulator"` moves the emulator item and no
   hardware item.
4. Commit a failed report the same way. A failure with its `failedStep` is still a result.

## Tests

| Test file                          | What it covers                                                                                                                                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/pico/emulator.test.mjs`   | unsupported host, missing bundle, missing AVD, usage errors, boot wait and timeout, headset serials refused, `stop`/`status`/`logs` arguments, the Test Server cases, and three acceptance runs against mocks |
| `scripts/pico/automation.test.mjs` | every command, `acceptance` included, plans in `--dry-run` without starting a process and stays inside the CLI contract                                                                                       |
| `scripts/pico/contract.test.mjs`   | the pinned CLI still has each `emulator` subcommand and flag; on the Linux runner `pico:emulator list` exits 6                                                                                                |

All three run in CI: the first two in `verify` through `yarn test:scripts`, the third in
`pico-cli-contract`.
