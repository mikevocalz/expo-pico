# Repository agent instructions

## Platform architecture

- This repository is an Expo / React Native Android platform integration for PICO.
- Viro is the renderer; OpenXR is the immersive runtime path. Expo config plugins and Nitro Modules own the platform integration.
- Keep PICO OS 5 / PICO 4 Ultra and PICO OS 6 / Project Swan profiles distinct. Do not claim feature parity from shared package names.
- This is not a native PICO Spatial SDK or Unity project. Never run `pico-cli project configure --platform spatial` here, scaffold a Spatial app over this repository, or replace Viro/OpenXR with Spatial SDK APIs.
- Read `docs/VIRO-PICO-INTEGRATION.md` before changing CLI, Viro, OpenXR, device or runtime integration.

## PICO CLI

- The repository wrapper pins `@picoxr/pico-cli@1.0.0` in `scripts/pico-cli.mjs`. Keep the pin, usage text, tests and documentation aligned.
- `yarn pico:<command>` (`scripts/pico/`) runs that pinned CLI with input validation, JSON output and CI exit codes; see [docs/PICO-CLI-AUTOMATION.md](docs/PICO-CLI-AUTOMATION.md).
- The wrapper's device operations require an explicit serial. Preserve argument validation, no-shell process execution, bounded output paths and failure propagation.
- `pico-cli setup` writes to the user's home. Run it against a real home only when the developer asks, through `yarn pico:skills:install`. Never run it from postinstall, prebuild or repository setup. CI runs it only inside a throwaway `HOME` (the `pico-agent-skills` job).
- Official skill names and current commands are documented at https://developer.picoxr.com/document/pico-cli/skill-ref/ and https://developer.picoxr.com/document/pico-cli/command-reference/.

## PICO agent skills

The official PICO skills are installed per user by the PICO CLI and are not copied into this repository. `scripts/pico/skills-manifest.json` is the source of truth for which skills apply here; a test fails when this section or `docs/PICO-AGENT-SKILLS.md` drifts from it.

Before PICO device, emulator or CLI work:

1. Run `yarn pico:skills:verify --host <claude-code|codex|cursor>` for the agent you are running in. Exit 0 means every skill below is installed.
2. On exit 2, run `yarn pico:skills:install --host <host> --region <row|us|cn>` once, then reload the agent session. This changes the developer's home directory, so ask first.
3. Claude Code also picks the plugin up from `.claude/settings.json` after the developer trusts this folder.

A skill name is not a CLI subcommand. The `yarn pico:<command>` automation layer ([docs/PICO-CLI-AUTOMATION.md](docs/PICO-CLI-AUTOMATION.md)) is what the skills pair with: load a skill through the agent (for example `Use pico-cli-device-target. Identify the connected target.`), then run the paired command, which validates input and returns JSON and CI exit codes.

### Which skill for which task

<!-- pico-skills:expo-viro:begin -->

| Task in this repository                                                     | Load this skill              | Then run                                                                                                                                                                                                  |
| --------------------------------------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment check, or a skill is missing                                    | `pico-env-doctor`            | `yarn pico:skills:verify`, `yarn pico:env`, `yarn pico:doctor`                                                                                                                                            |
| Find a CLI command or flag the wrapper lacks                                | `pico-cli`                   | `yarn pico:cli <family> --help`, `yarn pico:workflow:list`                                                                                                                                                |
| Pick the device and learn whether it is a headset or an emulator            | `pico-cli-device-target`     | `yarn pico:devices --select`                                                                                                                                                                              |
| Build, install and launch the PICO flavor, read logs, run the emulator      | `pico-emulator-usage`        | `yarn pico:build`, `yarn pico:install`, `yarn pico:launch`, `yarn pico:run`, `yarn pico:logs`, `yarn pico:artifact`, `yarn pico:emulator`, `yarn pico:acceptance:emulator`, `yarn pico:acceptance:device` |
| Screenshot evidence and image comparison                                    | `pico-cli-screenshot`        | `yarn pico:screenshot`, `yarn pico:compare`                                                                                                                                                               |
| Camera moves, orbits and video                                              | `capture-camera`             | `yarn pico:screenshot --camera-text`, `yarn pico:cli camera --help`                                                                                                                                       |
| Frame rate on a physical headset                                            | `pico-app-performance-check` | `yarn pico:perf`, `yarn pico:run`                                                                                                                                                                         |
| This app's App Functions (Android 16); headset battery, recenter, clipboard | `pico-app-function`          | `yarn pico:app-function`, `yarn pico:cli app-function --help`                                                                                                                                             |
| Operate the 2D panel through accessibility nodes (optional skill)           | `pico-app-interaction`       | `yarn pico:interact`, `yarn pico:accessibility`                                                                                                                                                           |
| PICO OS, runtime or SDK questions                                           | `knowledge-query`            | `yarn pico:knowledge:list`, `yarn pico:project`                                                                                                                                                           |
| Launcher icon resources                                                     | `pico-project-icon`          | `yarn pico:cli project icon --help`, then `yarn pico:build --prebuild`                                                                                                                                    |
| Dimensioned GLB or USD meshes for Viro                                      | `pico-openusd-mesh`          | `yarn pico:skills:verify`                                                                                                                                                                                 |

<!-- pico-skills:expo-viro:end -->

Rules for these skills here:

- Pass the serial from `yarn pico:devices` to every device command with `--device`. The automation layer refuses to guess a target and refuses `project configure`.
- `pico-project-icon` and `pico-openusd-mesh` write files. Send their output to a scratch directory, then move assets into the app through the Expo config plugin or the Viro asset path. `example/android` is regenerated by prebuild.
- `pico-app-interaction` reaches the Android panel activity only. Viro's scene graph publishes no accessibility nodes; report that instead of sending guessed coordinates.
- `pico-app-performance-check` needs a physical headset, and so do the headset's own App Functions (battery, display, recenter, clipboard). Say so when only an emulator is connected. `yarn pico:app-function` needs Android 16, which PICO OS 5 hardware does not run.
- Do not claim a skill was exercised on a headset or emulator unless the command ran and you read its output.

### Native Spatial SDK profile: never for this repository

<!-- pico-skills:native-spatial-sdk:begin -->

Do not run here. These skills belong to a native Kotlin PICO Spatial SDK project. They arrive only through `pico-cli project configure --platform spatial`, which must never run against this repository, and they do not configure or validate Viro's React scene graph:

`pico-project-setup`, `spatial-app-dev-workflow`, `spatial-app-onboarding`, `spatial-quality-review`, `spatial-sdk-guideline`, `spatial-sdk-scene-builder`, `spatial-sdk-update`, `spatial-design-to-app`, `pico-spatial-app-designer`, `spatial-accessibility`, `scene-inspector`, `spatial-editor`, `spatial-bundle-scene-reader`, `spatial-app-performance-workflow`, `spatial-app-performance-analysis`, `spatial-app-performance-analysis-ext`, `spatialml`, `spatialml-debugging`, `porting-android-app`, `threejs-to-spatial`, `pico-workflow-integrator`.

<!-- pico-skills:native-spatial-sdk:end -->

`pico-project-setup` ships inside the general plugin, so it is installed for every host. If an agent loads it for this repository, the only valid route is its "use PICO capabilities without configuring a project" route. Unity skills (`pico-cli project configure --platform unity`) do not apply either. `yarn pico:skills:verify` fails when it finds `.pico-env.json` or a Spatial or Unity skill directory in the repository.

## Application implementation rules

- Use Zustand for application state. Do not introduce React `useState`.
- Keep native module work within the existing Nitro V1 / New Architecture conventions and workspace package boundaries.
- Preserve Android flavor isolation and 16KB ELF alignment checks.
- Do not claim a device, emulator, build or performance test passed unless the corresponding command ran and its evidence was inspected.
