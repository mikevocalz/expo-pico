// The real install: runs the pinned PICO CLI's user-level setup into an empty temporary
// HOME, then checks with `verify` that every expo-viro skill landed for each host.
// It downloads the CLI, the plugin pack and PICO's shared tools (several hundred MB), so it
// runs only when PICO_SKILLS_INSTALL_TEST=1. CI sets that in the pico-agent-skills job.
//
// PICO_SKILLS_INSTALL_HOSTS picks the hosts (default codex,cursor). Setup configures those
// two without their CLIs; claude-code needs the `claude` CLI on PATH.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOSTS, REPO_PROFILE, REPO_ROOT, loadManifest } from './skills.mjs';

const enabled = process.env.PICO_SKILLS_INSTALL_TEST === '1';
const hosts = (process.env.PICO_SKILLS_INSTALL_HOSTS ?? 'codex,cursor').split(',').filter(Boolean);
const region = process.env.PICO_SKILLS_INSTALL_REGION ?? 'row';
const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'skills.mjs');
const manifest = loadManifest();
const expected = manifest.skills
  .filter((skill) => skill.profile === REPO_PROFILE)
  .map((skill) => skill.name)
  .sort();

const cli = (home, ...args) => {
  const result = spawnSync(process.execPath, [script, ...args, '--home', home, '--json'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: 25 * 60 * 1000,
    env: { ...process.env, PICO_CLI_NO_TELEMETRY: '1' },
  });
  let json = null;
  try {
    json = JSON.parse(result.stdout);
  } catch {
    // Asserted on by the caller, with stderr attached.
  }
  return { status: result.status, json, stderr: result.stderr, stdout: result.stdout };
};

test(
  'PICO CLI setup installs every expo-viro skill into an empty HOME',
  {
    skip: enabled ? false : 'set PICO_SKILLS_INSTALL_TEST=1 to run the real install',
    timeout: 40 * 60 * 1000,
  },
  async (t) => {
    for (const host of hosts) assert.ok(HOSTS[host], `unknown host ${host}`);
    const home = mkdtempSync(path.join(os.tmpdir(), 'pico-skills-home-'));
    t.after(() => rmSync(home, { recursive: true, force: true }));

    await t.test('nothing is installed before setup', () => {
      for (const host of hosts) {
        const before = cli(home, 'verify', '--host', host);
        assert.equal(before.status, 2, before.stderr);
        assert.deepEqual(
          before.json.skills.filter((skill) => skill.installed),
          []
        );
      }
    });

    for (const [index, host] of hosts.entries())
      await t.test(`install --host ${host}`, () => {
        const installed = cli(home, 'install', '--host', host, '--region', region);
        assert.equal(installed.status, 0, `${installed.stdout}\n${installed.stderr}`);
        assert.equal(installed.json.ok, true);
        assert.equal(installed.json.installed, true);
        // Hosts installed earlier in this run are passed again, so setup keeps them.
        assert.deepEqual(installed.json.hosts, hosts.slice(0, index + 1).sort());
      });

    for (const host of hosts)
      await t.test(`verify --host ${host} finds every skill on disk`, () => {
        const verified = cli(home, 'verify', '--host', host);
        assert.equal(verified.status, 0, `${verified.stdout}\n${verified.stderr}`);
        assert.deepEqual(verified.json.missing, []);
        assert.deepEqual(verified.json.missingOptional, []);
        assert.deepEqual(verified.json.skills.map((skill) => skill.name).sort(), expected);
        assert.match(verified.json.plugin.version, /^\d+\.\d+\.\d+/);
        assert.ok(verified.json.plugin.path.startsWith(home));
        for (const name of expected)
          assert.ok(existsSync(path.join(verified.json.plugin.path, 'skills', name, 'SKILL.md')));
        t.diagnostic(
          `${host}: pack ${verified.json.plugin.version} at ${verified.json.plugin.path}`
        );
      });

    await t.test('the CLI recorded the same skills and wrote nothing into the repository', () => {
      const env = JSON.parse(readFileSync(path.join(home, '.pico', '.pico-env.json'), 'utf8'));
      assert.equal(env.region, region);
      for (const host of hosts) {
        const recorded = env.agentHosts[host];
        assert.equal(recorded.pluginName, 'pico-general-agentic-tools');
        for (const name of expected)
          assert.ok(recorded.resources.skills.includes(name), `${host} record lacks ${name}`);
        // Spatial skills come only from project configure, which this install never runs.
        assert.deepEqual(
          recorded.resources.skills.filter((name) => name.startsWith('spatial')),
          []
        );
      }
      assert.equal(existsSync(path.join(REPO_ROOT, '.pico-env.json')), false);
    });

    await t.test('a second install is a no-op that still verifies', () => {
      const again = cli(home, 'install', '--host', hosts[0]);
      assert.equal(again.status, 0, `${again.stdout}\n${again.stderr}`);
      assert.deepEqual(again.json.hosts, [...hosts].sort());
      assert.equal(again.json.region, region);
    });
  }
);
