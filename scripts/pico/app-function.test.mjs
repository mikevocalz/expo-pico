// Tests for `app-function`. Nothing here starts the PICO CLI or a device. The
// app-function.list and shell payloads follow the pinned CLI's field names and the
// JSON `cmd app_function` prints in AOSP; their content is invented. They show
// parsing and exit codes, not that a headset registered or ran a function.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { RETURN_VALUE, parseExecution, registered } from './appfunction.mjs';
import { EXIT } from './core.mjs';
import { execute } from './main.mjs';
import { SERIAL, mocked, recorded, runner, tmp } from './test-helpers.mjs';

const APP = 'com.example.expopico';
const success = (tool, data) => ({
  tool_name: tool,
  tool_status: 'SUCCESS',
  summary: 'ok',
  data,
  errors: [],
});
const android16 = structuredClone(mocked.deviceInfoHardware);
android16.data.sdk = '36';
const meta = (id) => ({
  [`AppFunctionStaticMetadata-${APP}`]: { functionId: [id], enabledByDefault: [true] },
});
const listed = success('app-function.list', {
  [APP]: [meta('getRuntimeInfo')],
  'com.pico.assistant': [],
});
const shell = (stdout, exitCode = 0) =>
  success('shell', { deviceId: SERIAL, stdout, stderr: '', exitCode });
const run = (argv, replies, extra = {}) =>
  execute([...argv, '--json'], { run: runner(replies).run, ...extra });

test('bad app-function input is a usage error and reaches no process', () => {
  const cases = [
    ['app-function'],
    ['app-function', 'execute', '--device', SERIAL],
    ['app-function', 'list'],
    ['app-function', 'invoke', '--device', SERIAL],
    ['app-function', 'invoke', '--device', SERIAL, '--function', "x'; reboot"],
    ['app-function', 'invoke', '--device', SERIAL, '--function', 'f', '--params', '[1]'],
    ['app-function', 'invoke', '--device', SERIAL, '--function', 'f', '--params', '{broken'],
    ['app-function', 'invoke', '--device', SERIAL, '--function', 'f', '--timeout-s', '0'],
    ['app-function', 'validate', '--device', SERIAL, '--declared', 'missing.xml'],
  ];
  for (const argv of cases)
    assert.equal(
      execute(argv, { run: () => assert.fail('no call') }).exitCode,
      EXIT.USAGE,
      argv.join(' ')
    );
});

test('agent and system calls are refused with unsupported-for-expo-viro (exit 6)', () => {
  for (const action of ['agent', 'system']) {
    const { exitCode, result } = execute(['app-function', action], {
      run: () => assert.fail('no call'),
    });
    assert.equal(exitCode, EXIT.UNSUPPORTED);
    assert.equal(result.error.code, 'unsupported-for-expo-viro');
  }
});

test('mocked device: a ROM older than Android 16 is exit 6 and nothing is invoked', () => {
  const { run: spawn, seen } = runner({ 'device info': mocked.deviceInfoHardware });
  for (const argv of [
    ['list'],
    ['invoke', '--function', 'getRuntimeInfo'],
    ['validate', '--expect', 'getRuntimeInfo'],
  ]) {
    const { exitCode, result } = execute(['app-function', ...argv, '--device', SERIAL], {
      run: spawn,
    });
    assert.equal(exitCode, EXIT.UNSUPPORTED, argv.join(' '));
    assert.equal(result.status, 'unsupported-on-this-rom');
    assert.match(result.error.message, /API 36/);
  }
  assert.ok(seen.every((argv) => argv[0] === 'device'));
});

test('a recorded DEVICE_NOT_FOUND payload maps to exit 4', () => {
  const { exitCode, result } = run(['app-function', 'list', '--device', 'absent-1'], {
    'device info': recorded.deviceInfoNotFound,
  });
  assert.equal(exitCode, EXIT.DEVICE);
  assert.equal(result.status, 'device-not-found');
});

test('mocked device: list and validate read the registry and compare it with the declared ids', (t) => {
  const replies = { 'device info': android16, 'app-function list': listed };
  const all = run(['app-function', 'list', '--device', SERIAL], replies);
  assert.equal(all.exitCode, EXIT.OK, JSON.stringify(all.result.error));
  assert.deepEqual(all.result.data.registered, [{ id: 'getRuntimeInfo', enabledByDefault: true }]);

  // Declared ids come from the asset the config plugin writes.
  const asset = path.join(tmp(t), 'pico_app_functions.xml');
  writeFileSync(
    asset,
    '<appfunctions><appfunction><function_id>getRuntimeInfo</function_id></appfunction><appfunction><function_id>resetScene</function_id></appfunction></appfunctions>'
  );
  const partial = run(
    ['app-function', 'validate', '--device', SERIAL, '--declared', asset],
    replies
  );
  assert.equal(partial.exitCode, EXIT.CHECK_FAILED);
  assert.deepEqual(partial.result.data.missing, ['resetScene']);
  const exact = run(
    ['app-function', 'validate', '--device', SERIAL, '--expect', 'getRuntimeInfo'],
    replies
  );
  assert.equal(exact.exitCode, EXIT.OK);
});

test('mocked device: a ROM without the app_function shell service is exit 6', () => {
  const { exitCode, result } = run(['app-function', 'list', '--device', SERIAL], {
    'device info': android16,
    'app-function list': {
      tool_status: 'FAILED',
      summary: "cmd: Can't find service: app_function",
      data: null,
      errors: [{ code: 'COMMAND_FAILED', message: "cmd: Can't find service: app_function" }],
    },
  });
  assert.equal(exitCode, EXIT.UNSUPPORTED);
  assert.equal(result.status, 'unsupported-on-this-rom');
});

test('mocked device: invoke sends the quoted platform command through shell --command-file', () => {
  let script = null;
  const { run: spawn, seen } = runner({ 'device info': android16, 'app-function list': listed });
  const reply = (stdout, exitCode) => (command, args) => {
    const file = args[args.indexOf('--command-file') + 1];
    if (!args.includes('--command-file')) return spawn(command, args);
    script = readFileSync(file, 'utf8');
    seen.push(args.slice(args.indexOf('shell')));
    return { status: 0, stdout: JSON.stringify(shell(stdout, exitCode)), stderr: '' };
  };
  const argv = [
    'app-function',
    'invoke',
    '--device',
    SERIAL,
    '--function',
    'getRuntimeInfo',
    '--params',
    `{"note":"it's"}`,
    '--json',
  ];
  const good = execute(argv, {
    run: reply(JSON.stringify({ [RETURN_VALUE]: ['{"xrMode":"pico-os5","immersive":false}'] })),
  });
  assert.equal(good.exitCode, EXIT.OK, JSON.stringify(good.result.error));
  assert.deepEqual(good.result.data.result, { xrMode: 'pico-os5', immersive: false });
  assert.equal(
    script,
    `cmd app_function execute-app-function --package '${APP}' --function 'getRuntimeInfo' --parameters '{"note":"it'\\''s"}' --timeout-duration 30\n`
  );
  assert.deepEqual(
    seen.at(-1).filter((arg) => arg.startsWith('--')),
    ['--device', '--command-file', '--format']
  );

  const failure = execute(argv, {
    run: reply('Error executing app function: 3000 no listener is registered', 0),
  });
  assert.equal(failure.exitCode, EXIT.CHECK_FAILED);
  assert.equal(failure.result.status, 'app-function-error');
  assert.match(failure.result.data.error, /no listener/);
  assert.equal(execute(argv, { run: reply('Timed out', 0) }).result.status, 'app-function-timeout');

  // A function the package never registered is refused before the shell call.
  const unknown = execute(
    ['app-function', 'invoke', '--device', SERIAL, '--function', 'nope', '--json'],
    {
      run: (command, args) =>
        args.includes('--command-file') ? assert.fail('no shell') : spawn(command, args),
    }
  );
  assert.equal(unknown.result.status, 'function-not-registered');
});

test('registered and parseExecution tolerate the shapes the platform prints', () => {
  assert.deepEqual(registered({ [APP]: [meta('a'), { other: {} }, null] }, APP), [
    { id: 'a', enabledByDefault: true },
  ]);
  assert.deepEqual(registered(null, APP), []);
  assert.deepEqual(parseExecution(`{"${RETURN_VALUE}":"plain"}`), { value: 'plain' });
  assert.deepEqual(parseExecution('{}'), { value: null });
  assert.deepEqual(parseExecution(''), { error: 'the shell printed nothing' });
});
