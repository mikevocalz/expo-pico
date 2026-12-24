#!/usr/bin/env node
// Installs, lists and verifies the official PICO agent skills for a coding agent host.
// The skills are never copied into this repository: `install` runs the pinned CLI's own
// user-level setup, and `verify` reads what that setup wrote.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PICO_CLI_PACKAGE } from '../pico-cli.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(here, '..', '..');
export const MANIFEST_PATH = path.join(here, 'skills-manifest.json');
export const PLUGIN = 'pico-general-agentic-tools';
export const MARKETPLACE = 'pico-xr';
export const REPO_PROFILE = 'expo-viro';
export const REGIONS = ['row', 'us', 'cn'];
export const EXIT = { ok: 0, usage: 1, verifyFailed: 2, cliFailed: 3 };

// Where PICO CLI 1.0.0 setup puts the general plugin for each host, relative to the user's
// home. Recorded from a setup run into an empty HOME; docs/PICO-AGENT-SKILLS.md has the listing.
export const HOSTS = {
  'claude-code': {
    label: 'Claude Code',
    needsHostCli: 'claude',
    versioned: path.join('.claude', 'plugins', 'cache', MARKETPLACE, PLUGIN),
  },
  codex: {
    label: 'Codex',
    needsHostCli: 'codex',
    versioned: path.join('.codex', 'plugins', 'cache', MARKETPLACE, PLUGIN),
  },
  cursor: {
    label: 'Cursor',
    needsHostCli: null,
    fixed: path.join('.cursor', 'plugins', 'local', PLUGIN),
  },
};

// Project-level skill directories that `pico-cli project configure` fills. Any Spatial or
// Unity skill found there means the forbidden configure ran against this repository.
const PROJECT_SKILL_DIRS = ['.claude/skills', '.agents/skills', '.cursor/skills'];

const usage = `Usage: node scripts/pico/skills.mjs <install|list|verify> [options]

  install   Run the pinned PICO CLI user-level setup for one host, then verify.
  list      Show every official skill, its profile and the repo command it pairs with.
  verify    Check that each skill of the ${REPO_PROFILE} profile is installed for one host.

Options:
  --host HOST      claude-code, codex or cursor. Required for install and verify.
  --region REGION  row, us or cn. install needs it when no earlier setup saved one.
  --home DIR       User home to read or install into. Defaults to the current user's home.
  --project DIR    Project root for the Spatial-configuration guard. Defaults to this repository.
  --profile NAME   list only: ${REPO_PROFILE} or native-spatial-sdk.
  --skill NAME     verify only: check this skill instead of the whole profile. Repeatable.
  --markdown       list only: print the skill tables used in docs/PICO-AGENT-SKILLS.md.
  --json           Print one JSON document on stdout.
  --dry-run        install only: print the setup command without running it.
  --help           Show this text.

Exit codes: 0 ok, 1 invalid input, 2 skills missing or repository misconfigured,
3 the PICO CLI setup failed.

install uses ${PICO_CLI_PACKAGE} through npx. It writes only under --home. It never runs
\`pico-cli project configure\`, which must not run against this repository.`;

export class UsageError extends Error {}

export function loadManifest(file = MANIFEST_PATH) {
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  const names = new Set();
  for (const skill of manifest.skills) {
    if (names.has(skill.name)) throw new Error(`Manifest lists ${skill.name} twice`);
    names.add(skill.name);
    if (!manifest.profiles[skill.profile])
      throw new Error(`Manifest skill ${skill.name} has unknown profile ${skill.profile}`);
  }
  return manifest;
}

export function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (!command || command === '--help' || command === '-h') return { help: true };
  if (!['install', 'list', 'verify'].includes(command))
    throw new UsageError(`Unknown command: ${command}`);
  const options = { command, skills: [] };
  const flags = { '--json': 'json', '--dry-run': 'dryRun', '--markdown': 'markdown' };
  const valued = {
    '--host': 'host',
    '--region': 'region',
    '--home': 'home',
    '--project': 'project',
    '--profile': 'profile',
    '--skill': 'skill',
  };
  for (let i = 0; i < rest.length; i++) {
    const key = rest[i];
    if (key === '--help' || key === '-h') return { help: true };
    if (flags[key]) {
      options[flags[key]] = true;
      continue;
    }
    const name = valued[key];
    const value = rest[i + 1];
    if (!name) throw new UsageError(`Unknown option: ${key}`);
    if (value === undefined || value.startsWith('-')) throw new UsageError(`${key} needs a value`);
    i++;
    if (name === 'skill') options.skills.push(value);
    else if (options[name] !== undefined) throw new UsageError(`Duplicate option: ${key}`);
    else options[name] = value;
  }
  const allowed = {
    install: ['host', 'region', 'home', 'project', 'json', 'dryRun'],
    list: ['host', 'home', 'profile', 'json', 'markdown'],
    verify: ['host', 'home', 'project', 'json', 'skill'],
  }[command];
  for (const name of Object.values({ ...flags, ...valued })) {
    const given = name === 'skill' ? options.skills.length > 0 : options[name] !== undefined;
    if (given && !allowed.includes(name))
      throw new UsageError(`${command} does not take --${name === 'dryRun' ? 'dry-run' : name}`);
  }
  if (options.host !== undefined && !HOSTS[options.host])
    throw new UsageError(
      `Unsupported --host ${options.host}. This script verifies ${Object.keys(HOSTS).join(', ')}. ` +
        `For another host run \`yarn pico:setup --agent-tool <host>\` and check it with \`yarn pico:doctor\`.`
    );
  if (command !== 'list' && !options.host)
    throw new UsageError(`${command} needs --host <${Object.keys(HOSTS).join('|')}>`);
  if (options.region !== undefined && !REGIONS.includes(options.region))
    throw new UsageError(`--region must be one of ${REGIONS.join(', ')}`);
  options.home = path.resolve(options.home ?? process.env.HOME ?? os.homedir());
  options.project = path.resolve(options.project ?? REPO_ROOT);
  return options;
}

const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

const compareVersions = (a, b) => {
  const [x, y] = [a, b].map((v) => v.split(/[.-]/).map((part) => Number.parseInt(part, 10) || 0));
  for (let i = 0; i < Math.max(x.length, y.length); i++)
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};

// The plugin root for a host, or null when setup has not installed it there.
export function locatePlugin(host, home) {
  const layout = HOSTS[host];
  let root = null;
  if (layout.fixed) root = path.join(home, layout.fixed);
  else {
    const base = path.join(home, layout.versioned);
    const versions = existsSync(base)
      ? readdirSync(base, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => entry.name)
          .sort(compareVersions)
      : [];
    if (versions.length) root = path.join(base, versions.at(-1));
  }
  if (!root || !existsSync(path.join(root, 'skills'))) return null;
  const version = readJson(path.join(root, 'plugin.json'))?.version ?? null;
  return { root, version };
}

// A skill counts as present when its SKILL.md exists and declares the same name.
export function skillInstalled(pluginRoot, name) {
  const file = path.join(pluginRoot, 'skills', name, 'SKILL.md');
  if (!existsSync(file)) return false;
  const front = readFileSync(file, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return Boolean(front && new RegExp(`^name:\\s*['"]?${name}['"]?\\s*$`, 'm').test(front[1]));
}

// Evidence that `pico-cli project configure` ran against the project: its env file, or a
// skill that only that command installs.
export function projectConfigureEvidence(project, manifest) {
  const evidence = [];
  if (existsSync(path.join(project, '.pico-env.json'))) evidence.push('.pico-env.json');
  const generalNames = new Set(
    manifest.skills.filter((skill) => skill.plugin === PLUGIN).map((skill) => skill.name)
  );
  const platformNames = new Set(
    manifest.skills.filter((skill) => skill.plugin !== PLUGIN).map((skill) => skill.name)
  );
  for (const dir of PROJECT_SKILL_DIRS) {
    const full = path.join(project, dir);
    if (!existsSync(full)) continue;
    for (const entry of readdirSync(full))
      if (
        !generalNames.has(entry) &&
        (platformNames.has(entry) || /^(spatial|pico-unity)/.test(entry))
      )
        evidence.push(`${dir}/${entry}`);
  }
  return evidence;
}

export function verify(options, manifest = loadManifest()) {
  const byName = new Map(manifest.skills.map((skill) => [skill.name, skill]));
  for (const name of options.skills ?? []) {
    const skill = byName.get(name);
    if (!skill)
      throw new UsageError(
        `Unknown skill: ${name}. Run \`yarn pico:skills:list\` for the names this repository uses.`
      );
    if (skill.profile !== REPO_PROFILE)
      throw new UsageError(
        `${name} belongs to the ${skill.profile} profile and does not apply to this repository. ` +
          manifest.profiles[skill.profile].rule
      );
  }
  const wanted = options.skills?.length
    ? options.skills.map((name) => byName.get(name))
    : manifest.skills.filter((skill) => skill.profile === REPO_PROFILE);
  const plugin = locatePlugin(options.host, options.home);
  const skills = wanted.map((skill) => ({
    name: skill.name,
    required: Boolean(skill.required),
    installed: Boolean(plugin && skillInstalled(plugin.root, skill.name)),
  }));
  const missing = skills
    .filter((skill) => skill.required && !skill.installed)
    .map((skill) => skill.name);
  const missingOptional = skills
    .filter((skill) => !skill.required && !skill.installed)
    .map((skill) => skill.name);
  const configureEvidence = projectConfigureEvidence(options.project, manifest);
  const ok = Boolean(plugin) && missing.length === 0 && configureEvidence.length === 0;
  const next = [];
  if (!plugin || missing.length)
    next.push(
      `yarn pico:skills:install --host ${options.host}` +
        (plugin ? '' : ' --region <row|us|cn>') +
        (plugin ? ' (reinstalls the plugin)' : '')
    );
  if (configureEvidence.length)
    next.push(
      `Remove ${configureEvidence.join(', ')} from ${options.project}: ` +
        '`pico-cli project configure` must not run against this repository.'
    );
  return {
    ok,
    host: options.host,
    home: options.home,
    profile: REPO_PROFILE,
    plugin: plugin
      ? {
          name: PLUGIN,
          version: plugin.version,
          path: plugin.root,
          testedVersion: manifest.source.testedPackVersion,
          versionMatchesTested: plugin.version === manifest.source.testedPackVersion,
        }
      : null,
    skills,
    missing,
    missingOptional,
    projectConfigureEvidence: configureEvidence,
    next,
  };
}

// `pico-cli setup --agent-tool` takes the complete host set and removes recorded hosts
// left out of it, so an install for one host has to name the already recorded ones too.
export function planInstall(options) {
  const env = readJson(path.join(options.home, '.pico', '.pico-env.json'));
  const recorded = Object.keys(env?.agentHosts ?? {});
  const hosts = [...new Set([...recorded, options.host])].sort();
  const region = options.region ?? env?.region;
  if (!region)
    throw new UsageError(
      'install needs --region <row|us|cn>: no earlier setup saved a region under ' +
        `${options.home}. Use cn for the Chinese mainland, us for the United States, row elsewhere.`
    );
  if (!REGIONS.includes(region)) throw new UsageError(`Saved region ${region} is not supported`);
  return {
    host: options.host,
    hosts,
    region,
    home: options.home,
    args: [
      '--yes',
      PICO_CLI_PACKAGE,
      'setup',
      '--agent-tool',
      ...hosts,
      '--region',
      region,
      '--yes',
      '--format',
      'json',
    ],
  };
}

function runNpx(args, home, run) {
  // Same no-shell npx resolution as scripts/pico-cli.mjs.
  const npmExec = process.env.npm_execpath;
  const npxEntry = npmExec?.endsWith('npm-cli.js')
    ? path.join(path.dirname(npmExec), 'npx-cli.js')
    : null;
  const viaNode = npxEntry && existsSync(npxEntry);
  if (process.platform === 'win32' && !viaNode)
    throw new Error('On Windows run this script through npm run pico:skills:install.');
  return run(viaNode ? process.execPath : 'npx', viaNode ? [npxEntry, ...args] : args, {
    encoding: 'utf8',
    shell: false,
    maxBuffer: 64 * 1024 * 1024,
    timeout: 20 * 60 * 1000,
    env: { ...process.env, HOME: home, USERPROFILE: home },
  });
}

export function install(options, { run = spawnSync, manifest = loadManifest() } = {}) {
  const plan = planInstall(options);
  if (options.dryRun) return { ok: true, dryRun: true, command: 'npx', ...plan };
  const result = runNpx(plan.args, options.home, run);
  if (result.error) throw result.error;
  let payload = null;
  try {
    payload = JSON.parse(result.stdout);
  } catch {
    // Reported below with the exit status.
  }
  const entry = payload?.data?.hosts?.find((host) => host.tool === options.host);
  if (entry?.status !== 'configured') {
    const layout = HOSTS[options.host];
    const reason =
      entry?.message ??
      payload?.summary ??
      (result.stderr || '').trim().split('\n').slice(-3).join('\n') ??
      '';
    return {
      ok: false,
      setupFailed: true,
      ...plan,
      exitStatus: result.status ?? result.signal,
      reason,
      next: [
        layout.needsHostCli
          ? `Put the ${layout.label} CLI (\`${layout.needsHostCli}\`) on PATH, then rerun ` +
            `yarn pico:skills:install --host ${options.host} --region ${plan.region}`
          : `Rerun yarn pico:skills:install --host ${options.host} --region ${plan.region}; ` +
            'if it fails again, run `yarn pico:doctor` and follow its nextAction entries',
      ],
    };
  }
  const verified = verify(options, manifest);
  return {
    ...verified,
    installed: true,
    hosts: plan.hosts,
    region: plan.region,
    setupWarnings: payload.warnings ?? [],
  };
}

export function list(options, manifest = loadManifest()) {
  if (options.profile !== undefined && !manifest.profiles[options.profile])
    throw new UsageError(
      `Unknown --profile ${options.profile}. Use ${Object.keys(manifest.profiles).join(' or ')}.`
    );
  const plugin = options.host ? locatePlugin(options.host, options.home) : null;
  const skills = manifest.skills
    .filter((skill) => !options.profile || skill.profile === options.profile)
    .map((skill) => ({
      ...skill,
      appliesToThisRepository: skill.profile === REPO_PROFILE,
      ...(options.host
        ? { installed: Boolean(plugin && skillInstalled(plugin.root, skill.name)) }
        : {}),
    }));
  return {
    source: manifest.source,
    profiles: manifest.profiles,
    host: options.host ?? null,
    plugin: plugin ? { version: plugin.version, path: plugin.root } : null,
    skills,
    notIncluded: manifest.notIncluded,
    notIncludedPlugins: manifest.notIncludedPlugins,
  };
}

const cell = (text) => String(text).replace(/\|/g, '\\|');
const code = (text) => `\`${text}\``;

export function markdownTables(manifest = loadManifest()) {
  const applicable = manifest.skills.filter((skill) => skill.profile === REPO_PROFILE);
  const spatial = manifest.skills.filter((skill) => skill.profile !== REPO_PROFILE);
  const needs = {
    host: 'workstation only',
    device: 'physical headset',
    'device-or-emulator': 'headset or emulator',
  };
  return [
    '| Task | Skill | When to use it here | Pairs with | Needs |',
    '| --- | --- | --- | --- | --- |',
    ...applicable.map(
      (skill) =>
        `| ${cell(skill.task)} | ${code(skill.name)}${skill.required ? '' : ' (optional)'} | ` +
        `${cell(skill.use)} | ${skill.pairsWith.map(code).join(', ')} | ${needs[skill.needs]} |`
    ),
    '',
    '| Skill | Plugin | What it is for (not this repository) |',
    '| --- | --- | --- |',
    ...spatial.map((skill) => `| ${code(skill.name)} | ${skill.plugin} | ${cell(skill.use)} |`),
  ].join('\n');
}

function human(command, result) {
  const lines = [];
  if (command === 'list') {
    for (const [profile, info] of Object.entries(result.profiles)) {
      const skills = result.skills.filter((skill) => skill.profile === profile);
      if (!skills.length) continue;
      lines.push(
        `${profile}: ${info.appliesToThisRepository ? 'applies to this repository' : 'DO NOT RUN HERE'}`
      );
      if (info.rule) lines.push(`  ${info.rule}`);
      for (const skill of skills) {
        const state =
          skill.installed === undefined ? '' : skill.installed ? ' [installed]' : ' [missing]';
        lines.push(`  ${skill.name}${state}${skill.task ? `: ${skill.task}` : ''}`);
        if (skill.pairsWith) lines.push(`    pairs with ${skill.pairsWith.join(', ')}`);
      }
    }
    if (result.host)
      lines.push(
        result.plugin
          ? `${HOSTS[result.host].label}: ${PLUGIN} ${result.plugin.version} at ${result.plugin.path}`
          : `${HOSTS[result.host].label}: ${PLUGIN} is not installed`
      );
    return lines.join('\n');
  }
  if (result.dryRun)
    return [
      `Would run in HOME=${result.home}:`,
      `  npx ${result.args.join(' ')}`,
      `Hosts kept or added: ${result.hosts.join(', ')}. Region: ${result.region}.`,
    ].join('\n');
  if (result.setupFailed)
    return [
      `PICO CLI setup did not configure ${result.host} (exit ${result.exitStatus}).`,
      result.reason,
      ...result.next.map((step) => `Next: ${step}`),
    ]
      .filter(Boolean)
      .join('\n');
  const label = HOSTS[result.host].label;
  lines.push(
    result.plugin
      ? `${label}: ${PLUGIN} ${result.plugin.version} at ${result.plugin.path}`
      : `${label}: ${PLUGIN} is not installed under ${result.home}`
  );
  if (result.plugin && !result.plugin.versionMatchesTested)
    lines.push(
      `Note: this repository was checked against pack ${result.plugin.testedVersion}; ` +
        `installed is ${result.plugin.version}.`
    );
  const present = result.skills.filter((skill) => skill.installed).length;
  lines.push(`${present} of ${result.skills.length} ${result.profile} skills present.`);
  if (result.missing.length) lines.push(`Missing: ${result.missing.join(', ')}`);
  if (result.missingOptional.length)
    lines.push(`Missing (optional): ${result.missingOptional.join(', ')}`);
  if (result.projectConfigureEvidence.length)
    lines.push(`Project configure evidence: ${result.projectConfigureEvidence.join(', ')}`);
  for (const step of result.next) lines.push(`Next: ${step}`);
  lines.push(result.ok ? 'OK' : 'FAILED');
  return lines.join('\n');
}

export function main(argv, { run = spawnSync, write = console.log } = {}) {
  const options = parseArgs(argv);
  if (options.help) {
    write(usage);
    return EXIT.ok;
  }
  if (options.command === 'list' && options.markdown) {
    write(markdownTables());
    return EXIT.ok;
  }
  const result =
    options.command === 'list'
      ? list(options)
      : options.command === 'verify'
        ? verify(options)
        : install(options, { run });
  write(options.json ? JSON.stringify(result, null, 2) : human(options.command, result));
  if (options.command === 'list' || result.dryRun) return EXIT.ok;
  if (result.setupFailed) return EXIT.cliFailed;
  return result.ok ? EXIT.ok : EXIT.verifyFailed;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    if (error instanceof UsageError) console.error('\nRun with --help for usage.');
    process.exitCode = error instanceof UsageError ? EXIT.usage : EXIT.cliFailed;
  }
}
