# Repository agent instructions

## Platform architecture

- This repository is an Expo / React Native Android platform integration for PICO.
- Viro is the renderer; OpenXR is the immersive runtime path. Expo config plugins and Nitro Modules own the platform integration.
- Keep PICO OS 5 / PICO 4 Ultra and PICO OS 6 / Project Swan profiles distinct. Do not claim feature parity from shared package names.
- This is not a native PICO Spatial SDK or Unity project. Never run `pico-cli project configure --platform spatial` here, scaffold a Spatial app over this repository, or replace Viro/OpenXR with Spatial SDK APIs.
- Read `docs/VIRO-PICO-INTEGRATION.md` before changing CLI, Viro, OpenXR, device or runtime integration.

## PICO CLI and skills

- The repository wrapper pins `@picoxr/pico-cli@1.0.0` in `scripts/pico-cli.mjs`. Keep the pin, usage text, tests and documentation aligned.
- `yarn pico:<command>` (`scripts/pico/`) runs that pinned CLI with input validation, JSON output and CI exit codes; see [docs/PICO-CLI-AUTOMATION.md](docs/PICO-CLI-AUTOMATION.md).
- The wrapper's device operations require an explicit serial. Preserve argument validation, no-shell process execution, bounded output paths and failure propagation.
- User-level `pico-cli setup` is an opt-in workstation operation. Never run it in CI, postinstall, prebuild or automated repository setup.
- Use general PICO skills where relevant: `pico-cli`, `pico-cli-device-target`, `pico-cli-screenshot`, `pico-emulator-usage`, `pico-env-doctor`, `knowledge-query`, `pico-app-performance-check`, `pico-app-function`, `capture-camera`, `pico-project-icon`, and `pico-openusd-mesh`.
- Spatial-only skills (including `spatial-app-dev-workflow`, `spatial-quality-review`, `scene-inspector`, `spatial-accessibility`, `spatial-sdk-update` and `threejs-to-spatial`) apply only to a separately scoped native Spatial SDK project or artifact. They do not configure or validate Viro's React scene graph.
- Invoke skills in the coding agent with natural language, for example: `Use pico-cli-device-target. Identify the connected target before running the PICO device matrix.` A skill name is not a CLI subcommand.
- Official skill names and current commands are documented at https://developer.picoxr.com/document/pico-cli/skill-ref/ and https://developer.picoxr.com/document/pico-cli/command-reference/.

## Application implementation rules

- Use Zustand for application state. Do not introduce React `useState`.
- Keep native module work within the existing Nitro V1 / New Architecture conventions and workspace package boundaries.
- Preserve Android flavor isolation and 16KB ELF alignment checks.
- Do not claim a device, emulator, build or performance test passed unless the corresponding command ran and its evidence was inspected.
