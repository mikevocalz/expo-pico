# Viro + Expo-PICO integration

How Viro's renderer, Viro's React API and expo-pico fit together to put an Expo app on a PICO headset, and what has been verified.

Status as of 2026-12-29: CI builds the example with published `@reactvision/react-viro` 3.6.0 on Expo 59 and React Native 0.89.1 for the `mobile`, `quest` and `pico` flavors. The maintainer confirmed that both the 360° video and floating screen played real Mux streams on a headset in [PR #72](https://github.com/mikevocalz/expo-pico/pull/72#device--hardware-evidence). See the [example app guide](./EXAMPLE-APP.md#headset-test-evidence) for the scope of that check. The [release evidence ledger](./VIRO-PICO-RELEASE-EVIDENCE.md) and [handoff](./HANDOFF.md) describe the older paired fork and Expo 57.

In the `mikevocalz` forks, PICO is a native Viro platform, alongside Quest and visionOS. Published `@reactvision/react-viro` 3.6.0 has no PICO mode. The repositories have distinct responsibilities:

| Layer            | Repository                                                                                             | Responsibility                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Renderer         | [mikevocalz/virocore](https://github.com/mikevocalz/virocore)                                          | OpenXR sessions, PICO controller profiles, rendering, passthrough, initialized native capabilities    |
| React API        | [mikevocalz/viro](https://github.com/mikevocalz/viro)                                                  | `ViroXRSceneNavigator`, shared immersive activity, scene navigation, Studio, native bridge            |
| Expo platform    | [mikevocalz/expo-pico](https://github.com/mikevocalz/expo-pico)                                        | `pico` flavor, PICO activity metadata, native package registration, platform services and diagnostics |
| Quest comparison | [expo-horizon-core](https://github.com/software-mansion-labs/expo-horizon/tree/main/expo-horizon-core) | `quest` flavor and Horizon platform configuration                                                     |

`PICO` and `QUEST` use Viro's existing OpenXR renderer and shared `VRActivity` / `VRQuestScene` entry. Viro keeps that component name for compatibility. visionOS retains its native immersive-space path and a plain `ViroScene` root. PICO CLI operates around this stack; it does not replace Viro with a Spatial SDK or Unity project.

## SDK 59 integration

The example uses Expo 59.0.7, React Native 0.89.1, React 19.3, published ViroReact 3.6.0 and expo-horizon-core 59.0.0. Both example overlays are off. The optional legacy renderer supports only public 3.0.2. Disable it before upgrading and run prebuild again to clean up previous overrides.

Set `PICO_APP_ID` to the PICO Developer Console ID registered for the app package to launch on hardware. The PICO, mobile and Quest flavors can all build without it. See [PICO launch requirements](PICO-ENTITLEMENT-BLOCKS-LAUNCH.md).

The public plugin recognizes Quest and filters out the PICO mode. Use a verified paired package from the 3.5.0-moyo.1 forks for native PICO support. Android XR uses its own `ANDROID_XR` mode in that plugin and has a separate Viro sample. Confirm APK library and ZIP alignment before device tests.

The React bridge, native renderer, OpenXR loader, controller profile and world-mesh/VPS capabilities must come from a compatible artifact set. Do not mix a new Java/JNI bridge with an older `libviro_renderer.so` or let an overlay silently replace the renderer under test.

### Viro on Expo 59

`@reactvision/react-viro` 3.6.0 declares these peers:

```json
"peerDependencies": {
  "expo": ">=58.0.0 <59.0.0",
  "react-native": ">=0.88.0 <0.89.0"
},
"engines": { "react-native": ">=0.88.0 <0.89.0" }
```

The example runs Expo 59.0.7 and React Native 0.89.1, which is outside both ranges. ReactVision has not published a release that declares Expo 59, so this pairing is unsupported upstream and is held together by what this repository checks:

- Yarn 1, the package manager this repository pins, installs it and prints `has incorrect peer dependency "react-native@>=0.88.0 <0.89.0"` and `The engine "react-native" appears to be invalid`. Neither stops the install. Other package managers were not tried here; one that enforces peer ranges will need its own override.
- No patch under `scripts/patches` touches Viro, and no `resolutions` entry overrides it. The one source difference this repository corrects is in the `VRActivity.kt` that Viro's config plugin generates: it still passes `fabricEnabled` to `DefaultReactActivityDelegate`. `withPicoMainApplication` rewrites that call to the two-argument form during prebuild (`updateViroDelegate`).
- The evidence that it compiles and links is CI: the `example-android` and `example-android-pico` jobs prebuild the example and assemble the `mobile`, `quest` and `pico` flavors against the 3.6.0 AARs on every pull request. Those jobs build. They do not run a scene.

The headset playback smoke test covers the example’s two Mux scenes, not every Viro bridge method. Qualify the functions your app uses on each target and check the installed Viro version’s declared peer ranges.

## Install a complete renderer package

An application installs one Viro package containing both native AARs. Gradle
uses those packaged libraries on every build, including after a clean Expo
prebuild. Application developers do not build ViroCore or copy individual AARs.
Install a verified package tarball, or pin the commit of a release branch that
contains the same verified package contents. Keep that dependency in the app's
lockfile. A source commit or version label alone does not prove which native
binaries were shipped.

The fork's unqualified GitHub URL follows its default branch, which can differ
from `main`. Use an explicit verified release commit. Doctor and Pico prebuild
check that the installed `@reactvision/react-viro` contains both Android AARs;
when `android/native-artifacts.json` is present, they also check the recorded
hashes. Reinstall the complete pinned package if those checks fail.

## Configure the coordinated fork build

Use a package built from the matching Viro and ViroCore changes. The public package currently pinned in `example/package.json` is not evidence that these native changes are included. Keep the canonical package name `@reactvision/react-viro` when packaging this fork: the Android plugin resolves its native projects under that name.

```ts
plugins: [
  ['@reactvision/react-viro', { android: { xRMode: ['PICO'] } }],
  [
    '@expo-pico/core',
    {
      buildVariant: 'pico',
      xrMode: 'pico-os5',
      appType: 'mr',
      passthrough: true,
      // For the rebuilt, verified ViroCore AAR:
      openXrLoaderOverlay: false,
      viroRendererOverlay: false,
    },
  ],
];
```

If shipping Quest too, keep the Horizon plugin and use Viro `xRMode: ['QUEST', 'PICO']`. Expo-PICO and Horizon share the `device` flavor dimension. PICO falls back to Horizon's `mobile` library variant, Quest falls back to Expo-PICO's `mobile` variant, and `dual` tries `pico` then `mobile` for dependencies. This uses [Gradle matchingFallbacks](https://developer.android.com/build/build-variants#resolve_matching_errors); `missingDimensionStrategy` is for an absent dimension.

Let Viro register `VRQuestScene`. Mount `ViroXRSceneNavigator` from the panel to set the scene intent and launch the immersive activity. Do not replace its registration with `registerImmersiveScene` when using this navigator. That helper remains available for custom roots. Launching `.VRActivity` directly from a cold app bypasses intent setup.

On PICO OS 6 the shared space keeps the 2D panel's window container on the spatial desktop while `.VRActivity` runs — both tasks stay `visible` under multi-resume, so no pause or stop ever reaches `MainActivity`. (OS 5 handed a `pvr.app.type=vr` activity the whole display, so the runtime hid the panel itself.) `ImmersiveActivityTracker`, installed from `Application.onCreate`, sends every non-immersive activity's task to the back when the marked immersive activity resumes, and pushes back any panel that starts while the scene is front. The reorder leaves the panel tasks behind Home, so when the immersive activity stops or is destroyed while finishing, the tracker moves them back to the front — falling back to a `NEW_TASK | REORDER_TO_FRONT` relaunch when `moveTaskToFront` is denied — and exiting the scene lands in the 2D app instead of the launcher. Only the `pico-swan` profile manages panels this way; OS 5's runtime handles it and the other flavors keep the platform's own task handling.

PICO-only configuration now generates `VRActivity.kt` without Quest metadata or Quest SDK/ABI overrides. Expo-PICO supplies the PICO contract in `app/src/pico/AndroidManifest.xml` (also `src/dual` when selected). An existing manually edited `VRActivity.kt` is preserved; inspect it when adopting a newer template.

Legacy loader overrides remain enabled by default for compatibility. Renderer overrides remain opt-in. The loader override is confined to `src/pico` / `src/dual`. The renderer override and its controller asset also go to `src/quest`, since the floor origin and controller mesh are Viro/OpenXR behaviour; `src/main` and `src/mobile` get neither. Variant packaging rules follow the same split. Prebuild tracks file hashes, updates same-size content, and removes known obsolete overrides. It stops with the affected path if a custom override cannot be attributed to the plugin. Disable both overrides when validating the new paired native build, so a staged older `.so` cannot mask it. `openXrLoaderDeclaration` is a separate manifest setting.

## Build and verify a release package

This step belongs to the Viro release maintainer. From clean Viro and ViroCore
checkouts with their build tools installed, use Viro's paired-package command:

```sh
python3 scripts/build-pico-package.py build \
  --virocore ../virocore \
  --virocore-commit 8a5bdc47aa0f47d9c6249461ef5f07fe77fe60ac \
  --out /absolute/artifacts
```

The command invokes the pinned ViroCore builder, verifies its source and
alignment metadata, compiles the bridge against that renderer while preserving
the full compatibility classes JAR, and verifies the actual npm tarball. The
package manifest records both source commits and hashes. Failed builds restore
the previous pair. See Viro's
[native release guide](https://github.com/mikevocalz/viro/blob/main/docs/PICO-NATIVE-RELEASE.md)
for prerequisites and the equivalent GitHub Actions workflow. Distribute the
verified complete package to applications.

The consuming application then runs normal Expo prebuild and builds
`:app:assemblePicoDebug` with `-PreactNativeArchitectures=arm64-v8a`. Check the
resulting APK as well as the input package:

```sh
python3 scripts/verify-16kb-alignment.py /absolute/app-pico-debug.apk
zipalign -v -c -P 16 4 /absolute/app-pico-debug.apk
```

The Python gate rejects missing arm64 libraries, malformed ELF headers and any under-aligned load segment. ZIP alignment is a separate check. [Android's 16KB guidance](https://developer.android.com/guide/practices/page-sizes) concerns devices using 16KB pages; Android/PICO OS version alone does not establish the page size.

## PICO CLI 1.0.1 and agent skills

The project wrapper pins the official npm CLI at `@picoxr/pico-cli@1.0.1`,
which needs Node 20 or later. The [PICO CLI documentation](https://developer.picoxr.com/document/pico-cli/)
and [command reference](https://developer.picoxr.com/document/pico-cli/command-reference/)
are authoritative; the [agent skill reference](https://developer.picoxr.com/document/pico-cli/skill-ref/)
lists current skill names and triggers. Those pages follow the newest CLI
release, so check a command against `--help` on the pinned version before
relying on it.

### Install and initialize on a developer workstation

Install the CLI globally, then run its user-level setup once. Setup prompts
for the Agent Host (coding agent) and region; `--agent-tool`, `--region` and
`--yes` answer those prompts for a non-interactive run:

```sh
npm install -g @picoxr/pico-cli@1.0.1
pico-cli --version
pico-cli setup
pico-cli doctor
pico-cli plugin update
pico-cli knowledge list
```

The root package also exposes the pinned CLI without requiring a global install:

```sh
yarn pico:cli --version
yarn pico:setup
yarn pico:plugins:update
yarn pico:knowledge:list
yarn pico:workflow:list
```

Setup installs the general plugin for each selected Agent Host and the shared
developer tools, and it can change `PATH` for the managed CLIs. Package
installation, CI, prebuild and the repository's doctor never run it, because
it changes the developer's machine. `plugin update --dry-run` reports the
update plan without applying it. `knowledge list` fails until setup has run.
The project wrapper runs the pinned CLI through `npx`, so its commands need
no global install.

### Expo-PICO project boundary

This repository is an Expo / React Native Android project using Viro and
OpenXR, not a native PICO Spatial SDK or Unity project. Do not run
`pico-cli project configure --platform spatial` or scaffold a second Spatial
project in this repository. That would install the wrong project plugin and
agent guidance, and would not configure Expo, Gradle flavors, Nitro bindings,
Viro, or the OpenXR loader.

Use the PICO CLI's general device, deployment, diagnostics, capture,
performance and knowledge tooling around the existing Expo build. Keep the
PICO OS 5 / OpenXR and OS 6 / Spatial runtime profiles separate. The CLI
installs emulator bundles from the 6.x series (`pico-cli emulator install 6.10`
is the example in its help), so an emulator run does not stand in for PICO OS 5
headset validation, and an emulator result is never hardware evidence. The
emulator runs on Apple Silicon macOS 14 or later and on Windows. It does not
run on Linux, so CI's Ubuntu runners cannot start one. See
[Emulator and acceptance runs](./EMULATOR-AND-ACCEPTANCE.md).

### Existing repository commands

These wrapper commands take an explicit device:

```sh
yarn pico:doctor
yarn pico:devices
yarn pico:install --device SERIAL --apk /absolute/app-pico-debug.apk
yarn pico:launch --device SERIAL
yarn pico:capture --device SERIAL --package com.example.expopico --out artifacts/pico-run
```

[PICO CLI automation](./PICO-CLI-AUTOMATION.md) lists every `yarn pico:*` command, its flags and
its exit codes. Append `--dry-run` to inspect the exact command. Install replaces the
selected package's APK. Capture writes device JSON, up to 1,000 package log
lines and a screenshot beneath the project; review logs and images before
sharing. A failed or timed-out capture does not leave a partial evidence file.

PICO CLI 1.0.1 `doctor --format json` exits 3 and reports
`tool_status: FAILED` when a blocking check fails. The wrapper fails on a
non-zero exit and on a `FAILED` payload that arrives with exit 0, and prints
the CLI's summary and error messages. Before `pico-cli setup` has run, doctor
reports `PICO_HOME is not configured` as a blocking error. Its project checks
target Spatial and Unity projects, so read the detailed findings before
treating one as a defect in this React Native project.

### PICO CLI 1.0 command families to use

- `pico-cli project detect --project <absolute-path> --format json`: inspect
  project recognition. Do not interpret a React Native project as Spatial.
- `pico-cli project compat --dir <gradle-root>`: check project, installed tool
  and PICO runtime version compatibility for a Gradle project.
- `pico-cli knowledge list` and `pico-cli knowledge use <version>`: inspect and
  select installed development knowledge versions.
- `pico-cli device`, `app`, `log`, `capture`, `perf`, `emulator`: device
  discovery, deployment, logs, screenshots and performance evidence.
- `pico-cli scene-inspector`: inspect live Entities and Components in a
  native Spatial app. It does not introspect Viro's React scene graph.
- `pico-cli app-function`: battery, display and clipboard state plus screen
  timeout, Do Not Disturb, power saving and auto update. App Functions need
  Android 16 (API 36), which means PICO OS 6; a PICO OS 5 headset does not
  have them. This repository has not invoked one on a headset or an emulator
  (see [App Functions](./APP-FUNCTIONS.md)). Treat settings changes as opt-in
  and restore prior values after tests.
- `pico-cli workflow list` and `pico-cli workflow describe <workflow-name>`:
  discover registered workflows before starting one. 1.0.0 lists
  `performance-workflow`, `spatial-3d-generation`, `spatial-app-dev-workflow`,
  `spatial-codegen-workflow` and `spatial-editor-workflow`. Do not run the
  Spatial workflows against this Expo project.

### Agent skills

`pico-cli setup` installs the general skills into the selected coding agent
at user level. Spatial and Unity skills arrive only after
`pico-cli project configure`, which this repository must not run.

[PICO-AGENT-SKILLS.md](./PICO-AGENT-SKILLS.md) covers installing the skills
per agent host (`yarn pico:skills:install`), checking them
(`yarn pico:skills:verify`), the skill for each task in this repository and
the native Spatial SDK skills that must not run here. The list lives in
`scripts/pico/skills-manifest.json`.

A skill is guidance the agent loads, and its name is not a CLI command.
The agent normally picks the matching skill from a plain description of the
goal. Put the skill name at the start of the request to select one explicitly:

```text
Use pico-cli-device-target. Confirm whether the connected target is a physical
PICO headset or an emulator before running device tests.

Use pico-app-performance-check. Measure the running Viro/OpenXR app on the
physical headset, report the sampling conditions and preserve the raw evidence.

Use knowledge-query. Check the API against the installed PICO OS/runtime
version; distinguish OS 5 OpenXR from OS 6 Spatial support.
```

### Evidence and acceptance gates

- OS 5 / PICO 4 Ultra: physical-device install, entitlement, Viro scene
  lifecycle, controller profile/input, recenter, passthrough, suspend/resume,
  logs and performance.
- OS 6 / Project Swan: use a supported OS 6 target for the Expo/OpenXR path;
  separately validate any native Spatial SDK work in its own project. Do not
  infer Viro/OpenXR parity from a Spatial Emulator launch.
- Keep CLI doctor output, device identity, CLI/knowledge versions, APK hash,
  logs and screenshots with each test run.
- CLI checks and emulator results do not prove physical headset behavior.
  Report unrun tests as unverified; do not mark a platform green on tooling
  presence alone. [Acceptance dashboard](./ACCEPTANCE-DASHBOARD.md) tracks
  which gates have a recorded run.

## Upstream integration and remaining release gates

| Requested change                                          | Included source work                                                                                                                                                    | Native / external follow-up                                                                                                                |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| [Viro #526](https://github.com/ReactVision/viro/pull/526) | Navigation proxy, error relay, scene boundary, in-scene HUD/alerts, AR scene root on OpenXR; extended to PICO with capability fallback                                  | Verify scene launch/exit/re-entry, controller placement, projection and recentering on Quest and PICO                                      |
| [Viro #527](https://github.com/ReactVision/viro/pull/527) | Web Studio and component parity; [ViroCore #376](https://github.com/ReactVision/virocore/pull/376) source changes                                                       | Requires the corresponding `@reactvision/viro-web-renderer` changes and a WASM rebuild; that repository was unavailable during integration |
| [Viro #528](https://github.com/ReactVision/viro/pull/528) | iOS deployment declaration, colocation module project registration and public header; [ViroCore #377](https://github.com/ReactVision/virocore/pull/377) Podfile changes | Rebuild custom Moyo native libraries with the upstream CCA dependency; do not overwrite them with upstream prebuilt archives               |

`getCapabilities().planeDetection` reports native source initialization: `null` while pending, `false` without a usable source, `true` after initialization. It does not guarantee that a scan contains planes or that an asynchronous permission request will succeed. Studio keeps content visible with manual placement when capability reporting is absent/unavailable. Confirm denied permissions and an empty room scan on-device.

Before a release, test a real PICO headset's controller profiles, trigger/joystick input, scene push/pop, back/exit, suspend/resume, recentering, passthrough and missing-plane behavior. Repeat Quest lifecycle tests and visionOS startup to protect the shared API. Reconcile iOS deployment targets against rebuilt binary load commands: the imported 15.1 podspec does not prove that an existing ViroKit binary built for 17.6 supports 15.1.

Source integration and tooling alone do not establish binary or hardware
compatibility. Use the release artifact's provenance to identify the Android
pair, and complete the device checks above before claiming hardware support.
