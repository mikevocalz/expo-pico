// CLI command contract: runs the real pinned PICO CLI and fails when a subcommand
// or flag the automation layer uses is gone, or a no-device payload changes shape.
// It downloads the CLI through npx, so it is opt-in locally:
//   PICO_CLI_CONTRACT=1 node --test scripts/pico/contract.test.mjs
// CI runs it in its own job, after a separate step that fetches the CLI, so a
// registry outage fails that step and a removed flag fails this one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PICO_CLI_PACKAGE, npxInvocation } from '../pico-cli.mjs';
import { CLI_CONTRACT } from './contract.mjs';
import { EXIT } from './core.mjs';
import { execute } from './main.mjs';

const enabled = process.env.PICO_CLI_CONTRACT === '1';
const skip = enabled ? false : 'set PICO_CLI_CONTRACT=1 to run against the real PICO CLI';
// The CLI writes ~/.pico and ~/.android. Keep that out of the real home.
const home = enabled ? mkdtempSync(path.join(os.tmpdir(), 'pico-cli-contract-')) : null;
// npm's cache stays where the fetch step filled it, so a test never downloads.
const env = {
  ...process.env,
  npm_config_cache: process.env.npm_config_cache ?? path.join(os.homedir(), '.npm'),
  HOME: home,
  USERPROFILE: home,
  PICO_CLI_NO_TELEMETRY: '1',
};
test.after(() => home && rmSync(home, { recursive: true, force: true }));

function cli(args) {
  const [command, commandArgs] = npxInvocation(args);
  const result = spawnSync(command, commandArgs, {
    encoding: 'utf8',
    shell: false,
    env,
    cwd: home,
    timeout: 180000,
    maxBuffer: 64 * 1024 * 1024,
  });
  assert.equal(result.error, undefined, `${command} could not start: ${result.error?.message}`);
  return result;
}

test('the pinned PICO CLI resolves to the pinned version', { skip }, () => {
  const result = cli(['--version']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, new RegExp(`pico-cli/${PICO_CLI_PACKAGE.split('@').pop()}\\b`));
});

for (const { path: commandPath, flags } of CLI_CONTRACT) {
  const name = commandPath.join(' ') || '(top level)';
  test(`pico-cli ${name} --help lists ${flags.join(' ') || 'the command'}`, { skip }, () => {
    const result = cli([...commandPath, '--help']);
    const help = `${result.stdout}${result.stderr}`;
    assert.equal(result.status, 0, help.slice(-400));
    // A removed subcommand prints its parent's help with exit 0, so the usage
    // line must name the full path.
    assert.ok(
      help.replace(/\s+/g, ' ').includes(`$ pico-cli ${commandPath.join(' ')}`.trimEnd()),
      `no usage line for "pico-cli ${name}"`
    );
    for (const flag of flags)
      assert.match(
        help,
        new RegExp(`(^|[\\s,])${flag}([\\s,=]|$)`, 'm'),
        `${name}: ${flag} is gone`
      );
  });
}

test('device list with no device returns an empty devices array', { skip }, () => {
  const result = cli(['device', 'list', '--format', 'json']);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.tool_status, 'SUCCESS');
  assert.ok(Array.isArray(payload.data.devices));
});

test('doctor --format json reports reasons in errors[] when it fails', { skip }, () => {
  const result = cli(['doctor', '--format', 'json']);
  const payload = JSON.parse(result.stdout);
  assert.ok(['SUCCESS', 'FAILED'].includes(payload.tool_status));
  assert.ok(Array.isArray(payload.errors) && Array.isArray(payload.data.checks));
  if (payload.tool_status === 'FAILED') {
    assert.notEqual(result.status, 0);
    assert.ok(payload.errors.every((entry) => entry.code && entry.message));
  }
});

test('the layer maps an offline serial to exit 4 through the real CLI', { skip }, () => {
  const { exitCode, result } = execute(
    ['launch', '--device', 'contract-test-absent', '--settle-ms', '0'],
    {
      env,
      cwd: home,
    }
  );
  assert.equal(exitCode, EXIT.DEVICE, JSON.stringify(result.error));
  assert.equal(result.status, 'device-not-found');
});

// The emulator module of the CLI knows macOS and Windows hosts only. This is the
// evidence for having no emulator job on ubuntu-latest: if a Linux runner ever
// reports a supported platform here, this test fails and the job can be added.
test('emulator doctor names the host platform, and Linux is unsupported', { skip }, () => {
  const payload = JSON.parse(cli(['emulator', 'doctor', '--format', 'json']).stdout);
  const expected = { darwin: 'macos', win32: 'windows' }[process.platform] ?? 'unsupported';
  assert.equal(payload.data.platform, expected);
});

test('the emulator layer answers through the real CLI on a host with no emulator', { skip }, () => {
  const { exitCode, result } = execute(['emulator', 'list', '--json'], { env, cwd: home });
  const supported =
    (process.platform === 'darwin' && process.arch === 'arm64') || process.platform === 'win32';
  // The isolated home has no bundle: exit 3 on a supported host, exit 6 elsewhere.
  assert.equal(exitCode, supported ? EXIT.ENV_NOT_READY : EXIT.UNSUPPORTED, JSON.stringify(result));
  assert.equal(result.status, supported ? 'emulator-not-installed' : 'unsupported-host');
  assert.equal(result.evidenceClass, 'emulator');
});

test('app-function maps an offline serial to exit 4 through the real CLI', { skip }, () => {
  const { exitCode, result } = execute(
    ['app-function', 'list', '--device', 'contract-test-absent', '--json'],
    { env, cwd: home }
  );
  assert.equal(exitCode, EXIT.DEVICE, JSON.stringify(result.error));
  assert.equal(result.status, 'device-not-found');
});
