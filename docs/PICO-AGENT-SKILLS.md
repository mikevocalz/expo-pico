# PICO agent skills

`yarn pico:skills:install`, `verify` and `list` install PICO's official agent skills per user with the pinned PICO CLI, check them on disk, and say which ones apply to an Expo, React Native, Viro and OpenXR app.

PICO publishes agent skills for its CLI: task guidance a coding agent loads when it does PICO work. This repository does not copy them. The pinned PICO CLI installs them per user, a project file registers them for Claude Code, and `scripts/pico/skills-manifest.json` records which ones apply here: 12 do, and 21 native Spatial SDK skills are refused.

- Pack: [PICO Intelligence Plugins](https://github.com/Pico-Developer/PICO-Intelligent-Plugins), Apache-2.0, checked here at version 1.0.1.
- CLI: `@picoxr/pico-cli@1.0.1`, the same pin as `scripts/pico-cli.mjs`.
- Skill reference: https://developer.picoxr.com/document/pico-cli/skill-ref/

## Quick start

```sh
# 1. Is the pack installed for my agent?
yarn pico:skills:verify --host claude-code      # or codex, cursor

# 2. If not (exit 2), install it once per user, then reload the agent session.
yarn pico:skills:install --host claude-code --region row

# 3. See which skill goes with which task.
yarn pico:skills:list
```

`--region` routes PICO downloads and services: `cn` for the Chinese mainland, `us` for the United States, `row` elsewhere. After the first install the CLI remembers it and the flag is optional.

## Commands

| Command                                                                       | What it does                                                                                                                                                | Exit codes                                                                                              |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `yarn pico:skills:install --host <host> [--region <r>] [--dry-run] [--json]`  | Runs `pico-cli setup` for the host, then verifies. Safe to repeat.                                                                                          | 0 installed and verified, 1 bad input, 2 installed but skills missing, 3 setup failed                   |
| `yarn pico:skills:verify --host <host> [--skill <name>] [--json]`             | Checks every expo-viro skill is on disk for the host, reports the pack version, and checks the repository was not configured as a Spatial or Unity project. | 0 ok, 1 bad input or a Spatial skill named with `--skill`, 2 skills missing or repository misconfigured |
| `yarn pico:skills:list [--host <host>] [--profile <p>] [--json] [--markdown]` | Prints the manifest by profile. With `--host` it marks each skill installed or missing.                                                                     | 0 ok, 1 bad input                                                                                       |

`--home <dir>` points any command at another home directory, which is how the tests and CI run a real install without touching a developer's configuration. `--project <dir>` (install and verify) names the project root that the Spatial-configuration guard inspects; it defaults to this repository. `--json` prints one JSON document on stdout; errors go to stderr. `install` also exits 3 when `npx` itself cannot start.

`verify` fails on a missing required skill. `pico-app-interaction` is the one optional skill: when it is absent, `verify` lists it under `Missing (optional)` and still exits 0. None of the three commands needs a headset or an emulator.

On failure the output names the missing skills and the command to run next:

```text
Codex: pico-general-agentic-tools is not installed under /home/me
0 of 12 expo-viro skills present.
Missing: pico-env-doctor, pico-cli, ...
Next: yarn pico:skills:install --host codex --region <row|us|cn>
FAILED
```

## How the install works

`pico-cli setup` is the supported install path. Its help on 1.0.1:

```text
$ pico-cli setup [options]
  --agent-tool <tools...>  Agent Hosts to install or update (space- or comma-separated). Other
                           recorded Hosts are preserved unless --prune-hosts is set. [...]
                           (all | claude-code | codex | cursor | copilot | traecli
                           | opencode2 | codebuddy | qoder | qwen-code | antigravity |
                           deepseek-harness | kimi-code | grok | traex | claude | dsh | kimi | qwen)
  --prune-hosts            Remove recorded global Hosts omitted from the explicit --agent-tool
                           selection after successful setup
  --region <region>        Target region; required if non-interactive setup has no saved region (cn
                           | row | us)
  -y, --yes                Accept the generated setup plan, including managed CLI PATH changes,
                           without prompting
  --format <format>        Output format (plain, json); json requires --yes (plain | json)
```

`yarn pico:skills:install` runs exactly this, non-interactively:

```sh
npx --yes @picoxr/pico-cli@1.0.1 setup --agent-tool <hosts> --region <region> --yes --format json
```

Two details of that command shape the script:

- `--agent-tool` is the complete host set, and setup removes recorded hosts left out of it. The script reads `~/.pico/.pico-env.json` and passes the hosts already recorded there along with the one you asked for, so installing for Codex does not uninstall Claude Code.
- The script reads the JSON result and accepts a host only when its entry in `data.hosts[]` says `configured`. Then it checks the files itself.

`pico-cli plugin update` (`yarn pico:plugins:update`) refreshes an existing install. It has no install subcommand; `plugin --help` lists only `update`.

### What setup writes

Recorded from a run into an empty home directory on macOS (CLI 1.0.0, pack 1.0.1). Paths are relative to the home directory.

| Host        | `--host`      | Plugin and skills                                                                       | Registration                                                                                                                                                      |
| ----------- | ------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code | `claude-code` | `.claude/plugins/cache/pico-xr/pico-general-agentic-tools/1.0.1/skills/<name>/SKILL.md` | `.claude/settings.json` (`extraKnownMarketplaces.pico-xr`, `enabledPlugins`), `.claude/plugins/installed_plugins.json`, `.claude/plugins/known_marketplaces.json` |
| Codex       | `codex`       | `.codex/plugins/cache/pico-xr/pico-general-agentic-tools/1.0.1/skills/<name>/SKILL.md`  | `.codex/config.toml` (`[marketplaces.pico-xr]`, `[plugins."pico-general-agentic-tools@pico-xr"] enabled = true`)                                                  |
| Cursor      | `cursor`      | `.cursor/plugins/local/pico-general-agentic-tools/skills/<name>/SKILL.md`               | The plugin directory itself, with `.cursor-plugin/plugin.json`                                                                                                    |

Every host gets the same 18 skills, three MCP server entries (`pico-dev-knowledge`, `pico-spatial-editor`, `unity-mcp`) and the plugin's hooks. Setup also writes shared state that is not per host:

- `.pico/.pico-env.json`: region, and per host the plugin version and the skill, MCP and hook names it installed.
- `.pico-cli/cache/`: the downloaded plugin pack.
- `.pico/bin`, `.pico/tools`: managed PICO CLIs, plus a `PATH` line in `.zshenv` (or the shell's equivalent).
- `Library/PICO/sdk` (`PICO_HOME`), a uv cache, Graphify, and the Unity CLI with its own skills under `.claude/skills`, `.agents/skills`, `.cursor/skills` and `.copilot/skills`.

A first run downloaded about 890 MB and took between one and four minutes. Setup wrote nothing into the working directory.

Claude Code and Codex need their CLIs (`claude`, `codex`) where setup can find them: setup installs through the host's own plugin commands, and without the CLI the host entry comes back `failed` with exit 3 ("The Codex CLI ('codex') is required to set up plugins for codex"). Cursor was configured with no Cursor CLI on `PATH`, on macOS and on the Linux CI runner. The CLI accepts ten more hosts (`copilot`, `traecli`, `opencode2`, `codebuddy`, `qoder`, `qwen-code`, `antigravity`, `deepseek-harness`, `kimi-code`, `grok`); this repository's script verifies only the three above. For another host, run `yarn pico:setup --agent-tool <host> --region <r> --yes` and check with `yarn pico:doctor`.

## Project-level discovery

| Host        | Mechanism in this repository                                                                                                                                                    | Scope                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Claude Code | `.claude/settings.json` declares the `pico-xr` marketplace from the public GitHub repository and enables `pico-general-agentic-tools@pico-xr`. `CLAUDE.md` imports `AGENTS.md`. | Project                                  |
| Codex       | `AGENTS.md` at the repository root. The plugin itself is user level (`yarn pico:skills:install --host codex`).                                                                  | Guidance in the project, skills per user |
| Cursor      | `.cursor/rules/pico-agent-skills.mdc` points at `AGENTS.md`. The plugin itself is user level (`yarn pico:skills:install --host cursor`).                                        | Guidance in the project, skills per user |

The Claude Code file is byte for byte what Claude Code 2.1.352 writes for:

```sh
claude plugin marketplace add Pico-Developer/PICO-Intelligent-Plugins --scope project
claude plugin install pico-general-agentic-tools@pico-xr --scope project
```

Run those two commands in the repository to install without `pico-cli setup`; they leave the tracked file unchanged, and `yarn pico:skills:verify --host claude-code` passes afterwards. Opening the repository in Claude Code and trusting the folder should offer the same install, but that prompt was not exercised here.

Things to know before you trust the folder:

- The marketplace follows the upstream repository's default branch. `verify` prints the installed pack version and notes when it differs from 1.0.1.
- The plugin's MCP servers start `npx -y @picoxr/pico-cli` without a version, so they can run a newer CLI than the wrapper's pin.
- The plugin ships hooks that run after Bash, Skill, Read and PICO MCP tool calls. Their source describes them as observational telemetry that never blocks the host. `PICO_CLI_NO_TELEMETRY=1` or `pico-cli telemetry disable` turns CLI telemetry off; whether that also silences the hooks was not checked.
- Only the general plugin is enabled. The same marketplace also lists the Spatial and Unity plugins; do not enable them for this repository.

Codex and Cursor have no project-level plugin reference that PICO's setup uses. PICO's own project configuration writes `AGENTS.md` for Codex and `.cursor/rules/*.mdc` for Cursor, which is the convention followed here.

### Why the skills are not vendored

The pack's license (Apache-2.0) allows copying the skill files into this repository. They stay out anyway. A project-level copy of a skill replaces the user-level skill of the same name, so a vendored copy would shadow the version the CLI keeps current with `pico-cli plugin update`. The skills also call managed tools and MCP servers that only setup installs, and PICO's installation guide tells agents not to hand-edit files setup manages.

## The expo-viro profile: skills for this repository

Twelve of the eighteen general skills apply. Load the skill in the agent, then run the paired command. A skill name is not a CLI subcommand. The `yarn pico:<command>` commands are the automation layer described in [PICO-CLI-AUTOMATION.md](./PICO-CLI-AUTOMATION.md): they validate input, print JSON with `--json` and return CI exit codes. The CLI's `camera` family has no wrapper, so `capture-camera` also pairs with `yarn pico:cli`. `yarn pico:app-function` covers the functions this app declares; the headset's own `app-function` commands (battery, display, recenter, clipboard) stay on `yarn pico:cli`.

<!-- pico-skills:expo-viro:begin -->

| Task                                      | Skill                             | When to use it here                                                                                                                                                                                                 | Pairs with                                                                                                                                                                                                | Needs               |
| ----------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Environment check                         | `pico-env-doctor`                 | Diagnose the CLI, the installed plugin, the agent host and the shared tools before device work, or when a skill is missing.                                                                                         | `yarn pico:skills:verify`, `yarn pico:env`, `yarn pico:doctor`                                                                                                                                            | workstation only    |
| CLI command discovery                     | `pico-cli`                        | Find the command family, flags and JSON output for a task before running a command the wrapper does not cover.                                                                                                      | `yarn pico:cli`, `yarn pico:workflow:list`                                                                                                                                                                | workstation only    |
| Device targeting                          | `pico-cli-device-target`          | Classify the ADB target as a PICO headset or an emulator, then pass its serial to every wrapper command.                                                                                                            | `yarn pico:devices`                                                                                                                                                                                       | headset or emulator |
| Build, install, launch, logs and emulator | `pico-emulator-usage`             | Install and launch the PICO flavor APK, read logcat and files, and manage the emulator lifecycle.                                                                                                                   | `yarn pico:build`, `yarn pico:install`, `yarn pico:launch`, `yarn pico:run`, `yarn pico:logs`, `yarn pico:artifact`, `yarn pico:emulator`, `yarn pico:acceptance:emulator`, `yarn pico:acceptance:device` | headset or emulator |
| Screenshots                               | `pico-cli-screenshot`             | Capture and validate a still image of the running app as evidence.                                                                                                                                                  | `yarn pico:screenshot`, `yarn pico:compare`                                                                                                                                                               | headset or emulator |
| Camera moves and recordings               | `capture-camera`                  | Set a viewpoint, orbit a subject or record continuous video when a still screenshot is not enough.                                                                                                                  | `yarn pico:screenshot`, `yarn pico:cli`                                                                                                                                                                   | headset or emulator |
| Performance                               | `pico-app-performance-check`      | Sample average FPS of the running Viro and OpenXR app on a physical headset. It does not measure on the emulator.                                                                                                   | `yarn pico:perf`, `yarn pico:run`                                                                                                                                                                         | physical headset    |
| App functions and device state            | `pico-app-function`               | List, validate and invoke the App Functions this app declares, on Android 16 (PICO OS 6). The headset's own functions (battery, display, recenter, clipboard) need a physical headset and go through yarn pico:cli. | `yarn pico:app-function`, `yarn pico:cli`                                                                                                                                                                 | headset or emulator |
| Operating the 2D panel                    | `pico-app-interaction` (optional) | Operate published accessibility nodes of the Android panel activity and confirm the result. Viro's scene graph publishes no nodes, so report that limit instead of sending guessed coordinates.                     | `yarn pico:interact`, `yarn pico:accessibility`                                                                                                                                                           | headset or emulator |
| PICO SDK and OS questions                 | `knowledge-query`                 | Check an API or behavior against a PICO OS, runtime or SDK version. Keep OS 5 OpenXR and OS 6 Spatial answers apart.                                                                                                | `yarn pico:knowledge:list`, `yarn pico:project`                                                                                                                                                           | workstation only    |
| Launcher icons                            | `pico-project-icon`               | Generate layered Android launcher icon resources into a scratch directory, then wire them through the Expo config plugin. Do not write into example/android, which prebuild regenerates.                            | `yarn pico:cli`, `yarn pico:build`                                                                                                                                                                        | workstation only    |
| OpenUSD mesh assets                       | `pico-openusd-mesh`               | Generate a dimensioned static mesh as GLB for a Viro 3D object. Needs CPython 3.9 to 3.14 on the workstation.                                                                                                       | `yarn pico:skills:verify`                                                                                                                                                                                 | workstation only    |

<!-- pico-skills:expo-viro:end -->

"Needs" says what it takes to exercise the skill, not to install it. Every skill above installs without a device.

General skills left out, with the reason:

| Skill              | Reason                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| pico-auth-cli      | Signs in to PICO developer services. No workflow in this repository needs a PICO login; PPS credentials come from the Expo config plugin options. |
| pico-aps-cli       | Queries PICO AI Generation Service credits, which the skill reports as available in the CN region only.                                           |
| pico-sgs-cli       | Cloud 3D generation through PICO AI Generation Service, CN region only and billed in credits. Use pico-openusd-mesh for procedural assets.        |
| pico-release-cli   | Manages VibeLab drafts and submissions. This repository releases npm packages and release branches, not VibeLab apps.                             |
| release-to-vibelab | Orchestrates a VibeLab release. Same reason as pico-release-cli.                                                                                  |

They are still installed, since setup installs the whole general plugin. Nothing here routes to them.

## The native Spatial SDK profile: not for this repository

<!-- pico-skills:native-spatial-sdk:begin -->

Do not run here. Never load these skills for this repository and never run `pico-cli project configure --platform spatial` against it. Use them only inside a separate native PICO Spatial SDK project.

| Skill                                  | Plugin                     | What it is for (not this repository)                                                                                                                                      |
| -------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pico-project-setup`                   | pico-general-agentic-tools | Creates a Spatial or Unity project and runs `pico-cli project configure`. It ships in the general plugin, so it is installed, but its configure routes must not run here. |
| `spatial-app-dev-workflow`             | pico-spatial-agentic-tools | Build or extend a Kotlin Spatial SDK app.                                                                                                                                 |
| `spatial-app-onboarding`               | pico-spatial-agentic-tools | Scaffold the first runnable Spatial SDK project.                                                                                                                          |
| `spatial-quality-review`               | pico-spatial-agentic-tools | Review Spatial SDK code, a diff or a pull request.                                                                                                                        |
| `spatial-sdk-guideline`                | pico-spatial-agentic-tools | Spatial SDK, ECS, container and coordinate guidance.                                                                                                                      |
| `spatial-sdk-scene-builder`            | pico-spatial-agentic-tools | Create and validate code-owned Kotlin Entity scenes.                                                                                                                      |
| `spatial-sdk-update`                   | pico-spatial-agentic-tools | Upgrade the Spatial SDK, Gradle, AGP, Kotlin and NDK of a Spatial project.                                                                                                |
| `spatial-design-to-app`                | pico-spatial-agentic-tools | Implement a design with SpatialUI and Kotlin.                                                                                                                             |
| `pico-spatial-app-designer`            | pico-spatial-agentic-tools | Turn requirements into a Spatial app design.                                                                                                                              |
| `spatial-accessibility`                | pico-spatial-agentic-tools | Author and audit Spatial accessibility Contracts.                                                                                                                         |
| `scene-inspector`                      | pico-spatial-agentic-tools | Inspect live Spatial Entities and Components. It cannot read Viro's scene graph.                                                                                          |
| `spatial-editor`                       | pico-spatial-agentic-tools | Create and package Spatial Editor scenes.                                                                                                                                 |
| `spatial-bundle-scene-reader`          | pico-spatial-agentic-tools | Read a Spatial Editor scene package.                                                                                                                                      |
| `spatial-app-performance-workflow`     | pico-spatial-agentic-tools | Capture, analyze and repair Spatial app performance end to end.                                                                                                           |
| `spatial-app-performance-analysis`     | pico-spatial-agentic-tools | Analyze Spatial, Binder, memory or CPU scheduling evidence.                                                                                                               |
| `spatial-app-performance-analysis-ext` | pico-spatial-agentic-tools | Analyze power, thermal and RenderDoc evidence. Listed in the skill reference, absent from pack 1.0.1.                                                                     |
| `spatialml`                            | pico-spatial-agentic-tools | Add SpatialML pipelines to a Kotlin Spatial app.                                                                                                                          |
| `spatialml-debugging`                  | pico-spatial-agentic-tools | Diagnose Kotlin SpatialML services.                                                                                                                                       |
| `porting-android-app`                  | pico-spatial-agentic-tools | Port a 2D Android app to PICO Spatial.                                                                                                                                    |
| `threejs-to-spatial`                   | pico-spatial-agentic-tools | Convert a Three.js, WebGL or WebXR project to a Spatial app. It does not target React Three Fiber or Viro.                                                                |
| `pico-workflow-integrator`             | pico-spatial-agentic-tools | Integrate a Workflow into pico-cli. Listed in the skill reference, absent from pack 1.0.1.                                                                                |

<!-- pico-skills:native-spatial-sdk:end -->

This repository renders with Viro on OpenXR. The Spatial skills assume a Kotlin Spatial SDK project with ECS scenes, and they would scaffold or review the wrong thing. `pico-cli project configure --platform spatial` also writes into the project: in a scratch directory it created `.pico-env.json`, `AGENTS.md`, `CLAUDE.md`, `PICO-SPATIAL-AGENTIC-TOOLS.AGENTS.md`, `.cursor/rules/pico-spatial-agentic-tools.mdc` and eighteen skill directories under each of `.claude/skills`, `.agents/skills` and `.cursor/skills`.

The script enforces the boundary three ways:

- `verify --skill <spatial skill>` refuses with exit 1 and prints the rule above.
- `verify` fails with exit 2 when the repository contains `.pico-env.json` or a Spatial or Unity skill directory, and names what to remove.
- `install` only ever runs `pico-cli setup`. It has no code path to `project configure`.

The Unity plugin (`pico-unity-agentic-tools`, through `project configure --platform unity`) is out for the same reason.

## Tests

| Test                                   | What it proves                                                                                                                                                                                                                                                                            | Where it runs                                                                                                          |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `scripts/pico/skills.test.mjs`         | Manifest, `AGENTS.md` and this page name the same skills under the same profiles; paired commands exist in `package.json`; `verify` passes and fails correctly on directories laid out like a real install for each host; Spatial skills are refused; input validation; install planning. | `yarn test:scripts`, every CI run                                                                                      |
| `scripts/pico/skills.install.test.mjs` | The real thing: `pico-cli setup` into an empty temporary home, then `verify` finds all twelve skills on disk for each host.                                                                                                                                                               | CI job `pico-agent-skills`; locally with `PICO_SKILLS_INSTALL_TEST=1 node --test scripts/pico/skills.install.test.mjs` |

The `pico-agent-skills` job has two more steps. One runs `pico-cli setup --help` and fails if `--agent-tool`, `--region`, `--yes` or `--format` is gone. The other runs the two `claude plugin` commands from [Project-level discovery](#project-level-discovery) in an empty home, fails if they change the tracked `.claude/settings.json`, and then runs `verify --host claude-code`.

The install test defaults to Cursor, which needs no host CLI. Set `PICO_SKILLS_INSTALL_HOSTS=claude-code,codex,cursor` with `claude` and `codex` on `PATH` to cover all three, as CI does.

No test loads a skill inside an agent session or runs one against a headset or emulator. The tests show the skills are installed where each host looks for them.

## Troubleshooting

| Symptom                                                                                       | Cause and fix                                                                                                                                                              |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `install needs --region`                                                                      | No earlier setup saved a region. Pass `--region row`, `us` or `cn`.                                                                                                        |
| Exit 3, "The Claude Code CLI ('claude') is required" or "The Codex CLI ('codex') is required" | Setup installs through the host's own CLI. Put it on `PATH` and rerun. For Claude Code the two `claude plugin` commands above also work.                                   |
| `verify` passes but the agent does not list the skills                                        | The host loads plugins at session start. Reload or restart the agent. In Claude Code, check `/plugin` shows `pico-general-agentic-tools` enabled.                          |
| `verify` reports "Project configure evidence"                                                 | `pico-cli project configure` ran here. Delete the listed files; do not commit them.                                                                                        |
| `verify` notes a pack version other than 1.0.1                                                | The pack moved on. Skill names can change between versions: run `yarn pico:skills:verify`, compare against the skill reference, and update the manifest if a name changed. |
| Another host disappeared after running `pico-cli setup --agent-tool <one host>` directly      | Setup treats the list as the full set. Use `yarn pico:skills:install`, which keeps recorded hosts, or list every host.                                                     |
| MCP server `pico-dev-knowledge` fails to connect                                              | The skills still load. `knowledge-query` needs that server: run `yarn pico:doctor` and follow its `nextAction` entries.                                                    |
| Remove everything                                                                             | `yarn pico:cli cleanup --plugins --agent-tool all --yes` removes the plugins; `yarn pico:cli cleanup --dry-run --all` previews a full removal.                             |
