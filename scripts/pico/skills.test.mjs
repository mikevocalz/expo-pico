import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  EXIT,
  HOSTS,
  PLUGIN,
  REPO_PROFILE,
  REPO_ROOT,
  UsageError,
  install,
  list,
  loadManifest,
  main,
  markdownTables,
  parseArgs,
  planInstall,
  verify,
} from './skills.mjs';
import { PICO_CLI_PACKAGE } from '../pico-cli.mjs';

const manifest = loadManifest();
const applicable = manifest.skills.filter((skill) => skill.profile === REPO_PROFILE);
const spatial = manifest.skills.filter((skill) => skill.profile === 'native-spatial-sdk');
const names = (skills) => skills.map((skill) => skill.name).sort();
const read = (file) => readFileSync(path.join(REPO_ROOT, file), 'utf8');

// The plugin as PICO CLI 1.0.0 setup lays it out for each host (pack 1.0.1): a plugin root
// with plugin.json and skills/<name>/SKILL.md, under a versioned cache for Claude Code and
// Codex and under plugins/local for Cursor.
function fixtureHome(host, { omit = [], version = '1.0.1', badName = [] } = {}) {
  const home = mkdtempSync(path.join(os.tmpdir(), 'pico-skills-fixture-'));
  const layout = HOSTS[host];
  const root = path.join(home, layout.fixed ?? path.join(layout.versioned, version));
  mkdirSync(path.join(root, 'skills'), { recursive: true });
  writeFileSync(path.join(root, 'plugin.json'), JSON.stringify({ name: PLUGIN, version }));
  for (const skill of manifest.skills.filter((entry) => entry.plugin === PLUGIN)) {
    if (omit.includes(skill.name)) continue;
    const dir = path.join(root, 'skills', skill.name);
    mkdirSync(dir, { recursive: true });
    const name = badName.includes(skill.name) ? 'something-else' : skill.name;
    writeFileSync(
      path.join(dir, 'SKILL.md'),
      `---\nname: ${name}\ndescription: fixture\nlicense: 'Apache-2.0'\n---\n\n# ${name}\n`
    );
  }
  return home;
}
const withHome = (host, options, body) => {
  const home = fixtureHome(host, options);
  try {
    return body(home);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
};
const emptyProject = () => mkdtempSync(path.join(os.tmpdir(), 'pico-skills-project-'));

const REQUIRED = [
  'pico-cli',
  'pico-cli-device-target',
  'pico-cli-screenshot',
  'pico-emulator-usage',
  'pico-env-doctor',
  'knowledge-query',
  'pico-app-performance-check',
  'pico-app-function',
  'capture-camera',
  'pico-project-icon',
  'pico-openusd-mesh',
];

test('manifest covers the required skills and keeps the two profiles apart', () => {
  assert.equal(manifest.source.cli, PICO_CLI_PACKAGE);
  assert.equal(manifest.source.license, 'Apache-2.0');
  assert.deepEqual(names(applicable.filter((skill) => skill.required)), [...REQUIRED].sort());
  assert.equal(manifest.profiles[REPO_PROFILE].appliesToThisRepository, true);
  assert.equal(manifest.profiles['native-spatial-sdk'].appliesToThisRepository, false);
  assert.match(manifest.profiles['native-spatial-sdk'].rule, /^Do not run here\./);
  assert.match(
    manifest.profiles['native-spatial-sdk'].rule,
    /project configure --platform spatial/
  );
  for (const skill of applicable) {
    assert.equal(skill.plugin, PLUGIN, skill.name);
    assert.ok(skill.use && skill.task && skill.pairsWith.length, `${skill.name} lacks guidance`);
  }
  assert.ok(spatial.length > 0);
  assert.ok(spatial.every((skill) => skill.required === false));
  const listed = new Set(manifest.skills.map((skill) => skill.name));
  for (const entry of manifest.notIncluded) {
    assert.ok(entry.reason, entry.name);
    assert.equal(listed.has(entry.name), false, `${entry.name} is both included and excluded`);
  }
});

test('every paired command is a real root script', () => {
  const scripts = JSON.parse(read('package.json')).scripts;
  for (const skill of applicable)
    for (const command of skill.pairsWith) {
      const [, script] = command.match(/^yarn (\S+)$/) ?? [];
      assert.ok(script && scripts[script], `${skill.name} pairs with unknown ${command}`);
    }
  for (const script of ['pico:skills:install', 'pico:skills:list', 'pico:skills:verify'])
    assert.match(scripts[script] ?? '', /scripts\/pico\/skills\.mjs/, script);
});

// Skill names between two marker comments, taken from backticked tokens. Commands, flags
// and paths contain a space, colon, dot or slash, so they never look like a skill name.
function markedNames(text, marker) {
  const block = text.match(
    new RegExp(`<!-- pico-skills:${marker}:begin -->([\\s\\S]*?)<!-- pico-skills:${marker}:end -->`)
  );
  assert.ok(block, `missing pico-skills:${marker} markers`);
  return [
    ...new Set([...block[1].matchAll(/`([a-z][a-z0-9-]*)`/g)].map((match) => match[1])),
  ].sort();
}

for (const file of ['AGENTS.md', 'docs/PICO-AGENT-SKILLS.md'])
  test(`${file} names exactly the manifest skills, each under its own profile`, () => {
    const text = read(file);
    assert.deepEqual(markedNames(text, 'expo-viro'), names(applicable));
    assert.deepEqual(markedNames(text, 'native-spatial-sdk'), names(spatial));
    assert.ok(text.includes(manifest.profiles['native-spatial-sdk'].rule.split('. ')[0]));
  });

test('the doc tables are the ones the script generates', () => {
  const squeeze = (text) =>
    text
      .split('\n')
      .filter((line) => line.startsWith('|') && !/^\|[\s|:-]+\|$/.test(line))
      .map((line) => line.replace(/\s*\|\s*/g, '|').trim());
  const doc = squeeze(read('docs/PICO-AGENT-SKILLS.md'));
  for (const row of squeeze(markdownTables(manifest)))
    assert.ok(doc.includes(row), `docs/PICO-AGENT-SKILLS.md lacks the generated row: ${row}`);
});

test('the integration guide names no skill the manifest does not know', () => {
  const section = read('docs/VIRO-PICO-INTEGRATION.md').match(/### Agent skills\n([\s\S]*?)\n### /);
  assert.ok(section);
  assert.match(section[1], /PICO-AGENT-SKILLS\.md/);
  const known = new Set([
    ...manifest.skills.map((skill) => skill.name),
    ...manifest.notIncluded.map((skill) => skill.name),
  ]);
  for (const [, name] of section[1].matchAll(
    /`((?:pico|spatial|capture|knowledge|scene|threejs)[a-z0-9-]*)`/g
  ))
    assert.ok(known.has(name) || name === 'pico-cli', `unknown skill ${name}`);
});

test('project-level registration enables only the general plugin', () => {
  const settings = JSON.parse(read('.claude/settings.json'));
  assert.deepEqual(settings.extraKnownMarketplaces[manifest.source.marketplace].source, {
    source: 'github',
    repo: manifest.source.repository.replace('https://github.com/', ''),
  });
  assert.deepEqual(settings.enabledPlugins, { [`${PLUGIN}@${manifest.source.marketplace}`]: true });
  assert.match(read('CLAUDE.md'), /^@AGENTS\.md$/m);
  assert.match(read('.cursor/rules/pico-agent-skills.mdc'), /AGENTS\.md/);
});

for (const host of Object.keys(HOSTS)) {
  test(`verify passes on a complete ${host} install and reports the version`, () =>
    withHome(host, {}, (home) => {
      const result = verify({ host, home, project: REPO_ROOT, skills: [] }, manifest);
      assert.equal(result.ok, true);
      assert.equal(result.plugin.version, '1.0.1');
      assert.deepEqual(result.missing, []);
      assert.deepEqual(names(result.skills), names(applicable));
      assert.equal(main(['verify', '--host', host, '--home', home, '--json'], { write() {} }), 0);
    }));

  test(`verify names the skills missing from a ${host} install and exits 2`, () =>
    withHome(
      host,
      { omit: ['pico-openusd-mesh', 'pico-app-interaction'], badName: ['capture-camera'] },
      (home) => {
        let output = '';
        const exit = main(['verify', '--host', host, '--home', home, '--json'], {
          write: (text) => (output = text),
        });
        const result = JSON.parse(output);
        assert.equal(exit, EXIT.verifyFailed);
        assert.equal(result.ok, false);
        assert.deepEqual(result.missing.sort(), ['capture-camera', 'pico-openusd-mesh']);
        assert.deepEqual(result.missingOptional, ['pico-app-interaction']);
        assert.match(result.next[0], new RegExp(`yarn pico:skills:install --host ${host}`));
      }
    ));
}

test('a missing optional skill alone does not fail verify', () =>
  withHome('codex', { omit: ['pico-app-interaction'] }, (home) => {
    const result = verify({ host: 'codex', home, project: REPO_ROOT, skills: [] }, manifest);
    assert.equal(result.ok, true);
    assert.deepEqual(result.missingOptional, ['pico-app-interaction']);
  }));

test('verify picks the newest of several cached plugin versions', () =>
  withHome('claude-code', { version: '1.0.1' }, (home) => {
    const newer = path.join(home, HOSTS['claude-code'].versioned, '1.0.10');
    mkdirSync(path.join(newer, 'skills'), { recursive: true });
    writeFileSync(path.join(newer, 'plugin.json'), JSON.stringify({ version: '1.0.10' }));
    const result = verify({ host: 'claude-code', home, project: REPO_ROOT, skills: [] }, manifest);
    assert.equal(result.plugin.version, '1.0.10');
    assert.equal(result.plugin.versionMatchesTested, false);
    assert.equal(result.missing.length, REQUIRED.length);
  }));

test('verify fails with an install command when nothing is installed', () => {
  const home = emptyProject();
  try {
    const result = verify({ host: 'cursor', home, project: REPO_ROOT, skills: [] }, manifest);
    assert.equal(result.ok, false);
    assert.equal(result.plugin, null);
    assert.deepEqual(result.missing.sort(), [...REQUIRED].sort());
    assert.match(result.next[0], /pico:skills:install --host cursor --region/);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('Spatial-profile skills are refused for this repository', () =>
  withHome('codex', {}, (home) => {
    for (const skill of spatial) {
      assert.throws(
        () => verify({ host: 'codex', home, project: REPO_ROOT, skills: [skill.name] }, manifest),
        (error) =>
          error instanceof UsageError &&
          /native-spatial-sdk profile/.test(error.message) &&
          /Do not run here/.test(error.message),
        skill.name
      );
    }
    assert.throws(
      () => verify({ host: 'codex', home, project: REPO_ROOT, skills: ['nope'] }, manifest),
      /Unknown skill/
    );
    const listed = list({ home }, manifest).skills;
    for (const skill of listed)
      assert.equal(skill.appliesToThisRepository, skill.profile === REPO_PROFILE, skill.name);
    // The default check never includes one, even when the general plugin ships it.
    const result = verify({ host: 'codex', home, project: REPO_ROOT, skills: [] }, manifest);
    assert.equal(
      result.skills.some((skill) => skill.name === 'pico-project-setup'),
      false
    );
  }));

test('verify fails when project configure ran against the project', () =>
  withHome('claude-code', {}, (home) => {
    const project = emptyProject();
    try {
      assert.equal(verify({ host: 'claude-code', home, project, skills: [] }, manifest).ok, true);
      writeFileSync(path.join(project, '.pico-env.json'), '{}');
      mkdirSync(path.join(project, '.claude/skills/spatial-editor'), { recursive: true });
      mkdirSync(path.join(project, '.agents/skills/pico-unity-build'), { recursive: true });
      mkdirSync(path.join(project, '.claude/skills/pico-cli'), { recursive: true });
      const result = verify({ host: 'claude-code', home, project, skills: [] }, manifest);
      assert.equal(result.ok, false);
      assert.deepEqual(result.projectConfigureEvidence, [
        '.pico-env.json',
        '.claude/skills/spatial-editor',
        '.agents/skills/pico-unity-build',
      ]);
      assert.match(result.next.join('\n'), /must not run against this repository/);
    } finally {
      rmSync(project, { recursive: true, force: true });
    }
  }));

test('this repository carries no project configure output', () => {
  const home = emptyProject();
  try {
    const result = verify({ host: 'codex', home, project: REPO_ROOT, skills: [] }, manifest);
    assert.deepEqual(result.projectConfigureEvidence, []);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('install keeps recorded hosts, reuses the saved region and never configures a project', () => {
  const home = emptyProject();
  try {
    assert.throws(() => planInstall({ host: 'codex', home }), /--region/);
    const fresh = planInstall({ host: 'codex', home, region: 'row' });
    assert.deepEqual(fresh.args, [
      '--yes',
      PICO_CLI_PACKAGE,
      'setup',
      '--agent-tool',
      'codex',
      '--region',
      'row',
      '--yes',
      '--format',
      'json',
    ]);
    mkdirSync(path.join(home, '.pico'));
    writeFileSync(
      path.join(home, '.pico/.pico-env.json'),
      JSON.stringify({ region: 'us', agentHosts: { cursor: {}, 'claude-code': {} } })
    );
    const again = planInstall({ host: 'codex', home });
    assert.deepEqual(again.hosts, ['claude-code', 'codex', 'cursor']);
    assert.equal(again.region, 'us');
    assert.equal(again.args.includes('project'), false);
    assert.equal(again.args.includes('configure'), false);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('install --dry-run starts no process', () => {
  let output = '';
  const exit = main(
    [
      'install',
      '--host',
      'cursor',
      '--region',
      'row',
      '--home',
      os.tmpdir(),
      '--dry-run',
      '--json',
    ],
    {
      run: () => {
        throw new Error('must not execute');
      },
      write: (text) => (output = text),
    }
  );
  assert.equal(exit, 0);
  assert.equal(JSON.parse(output).dryRun, true);
});

test('install runs setup in the chosen home and does not trust its word alone', () => {
  const home = emptyProject();
  try {
    const calls = [];
    const run = (command, args, options) => {
      calls.push({ args, options });
      return {
        status: 0,
        stdout: JSON.stringify({
          tool_status: 'SUCCESS',
          data: { hosts: [{ tool: 'codex', status: 'configured' }] },
        }),
        stderr: '',
      };
    };
    // Setup reported success but wrote no skills: install must still fail verification.
    const result = install(
      { host: 'codex', home, region: 'row', project: REPO_ROOT },
      { run, manifest }
    );
    assert.equal(result.installed, true);
    assert.equal(result.ok, false);
    assert.equal(result.missing.length, REQUIRED.length);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].options.env.HOME, home);
    assert.equal(calls[0].options.shell, false);
    assert.deepEqual(calls[0].args.slice(-9), [
      PICO_CLI_PACKAGE,
      'setup',
      '--agent-tool',
      'codex',
      '--region',
      'row',
      '--yes',
      '--format',
      'json',
    ]);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('a host that setup could not configure exits 3 with the next step', () => {
  let output = '';
  const exit = main(
    ['install', '--host', 'claude-code', '--region', 'row', '--home', os.tmpdir(), '--json'],
    {
      run: () => ({
        status: 3,
        stdout: JSON.stringify({
          tool_status: 'FAILED',
          data: {
            hosts: [
              {
                tool: 'claude-code',
                status: 'failed',
                message: "The Claude Code CLI ('claude') is required to set up plugins.",
              },
            ],
          },
        }),
        stderr: '',
      }),
      write: (text) => (output = text),
    }
  );
  const result = JSON.parse(output);
  assert.equal(exit, EXIT.cliFailed);
  assert.match(result.reason, /Claude Code CLI/);
  assert.match(result.next[0], /`claude`.*on PATH/);
});

test('inputs are validated before anything runs', () => {
  for (const argv of [
    ['explode'],
    ['verify'],
    ['install', '--host', 'vim'],
    ['verify', '--host'],
    ['verify', '--host', 'codex', '--host', 'cursor'],
    ['install', '--host', 'codex', '--region', 'moon'],
    ['verify', '--host', 'codex', '--dry-run'],
    ['install', '--host', 'codex', '--skill', 'pico-cli'],
    ['list', '--region', 'row'],
    ['list', '--frobnicate'],
    ['verify', '--host', 'codex', '--home', '--json'],
  ])
    assert.throws(() => parseArgs(argv), UsageError, argv.join(' '));
  assert.throws(() => list({ profile: 'unity' }, manifest), UsageError);
  assert.deepEqual(parseArgs(['--help']), { help: true });
  assert.equal(parseArgs(['list']).command, 'list');
});

test('list separates the profiles and marks installed skills', () =>
  withHome('cursor', { omit: ['knowledge-query'] }, (home) => {
    const result = list({ host: 'cursor', home }, manifest);
    assert.equal(result.plugin.version, '1.0.1');
    const byName = Object.fromEntries(result.skills.map((skill) => [skill.name, skill]));
    assert.equal(byName['pico-cli'].installed, true);
    assert.equal(byName['knowledge-query'].installed, false);
    assert.equal(byName['spatial-editor'].installed, false);
    assert.deepEqual(names(list({ profile: REPO_PROFILE }, manifest).skills), names(applicable));
    let text = '';
    main(['list'], { write: (out) => (text = out) });
    assert.match(text, /native-spatial-sdk: DO NOT RUN HERE/);
    assert.match(text, /expo-viro: applies to this repository/);
  }));
