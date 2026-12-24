// Tests for `emulator` and `acceptance`. Nothing here starts the PICO CLI, an
// emulator or a device. `recorded` payloads are real CLI output from a machine with
// no emulator installed. The payloads built in this file follow the field names in
// the pinned CLI's source (emulator.list, emulator.start, emulator.stop, shell);
// their content is invented, so these tests show parsing and exit codes only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { EXIT, ROOT } from './core.mjs';
import { execute } from './main.mjs';
import { SERIAL, mocked, recorded, runner, tmp } from './test-helpers.mjs';

const MAC = { platform: 'darwin', arch: 'arm64' };
const EMU = 'emulator-5554';
const AVD = 'Pico_Emulator_6_0';
const success = (tool, data) => ({
  tool_name: tool,
  tool_status: 'SUCCESS',
  summary: `${tool} completed.`,
  data,
  errors: [],
});
const installed = success('emulator.list', {
  avds: [{ name: AVD, managed: true }],
  picoBundles: [{ version: '6.2.1' }],
});
const started = success('emulator.start', {
  pid: 4242,
  avd: AVD,
  adbDeviceId: EMU,
  alreadyRunning: false,
  bootCompleted: false,
  processRunning: true,
});
const booted = success('shell', { deviceId: EMU, stdout: '1\n', stderr: '', exitCode: 0 });
const stopped = success('emulator.stop', { results: [{ avd: AVD, stopped: true }], failures: [] });
const emulatorTarget = {
  'device list': mocked.deviceListEmulator,
  'device info': mocked.deviceInfoEmulator,
  'device props': mocked.devicePropsEmulator,
};
const run = (argv, replies, extra = {}) =>
  execute([...argv, '--json'], { run: runner(replies).run, host: MAC, sleep: () => {}, ...extra });

test('an unsupported host is exit 6 before any process starts, and still says emulator', () => {
  for (const host of [
    { platform: 'linux', arch: 'x64' },
    { platform: 'darwin', arch: 'x64' },
  ]) {
    const { exitCode, result } = execute(['emulator', 'list'], {
      run: () => assert.fail('no call'),
      host,
    });
    assert.equal(exitCode, EXIT.UNSUPPORTED);
    assert.equal(result.status, 'unsupported-host');
    assert.equal(result.evidenceClass, 'emulator');
  }
});

test('a host with no emulator bundle is exit 3 with the install command (recorded list)', () => {
  for (const argv of [
    ['emulator', 'list'],
    ['emulator', 'start', '--avd', AVD],
  ]) {
    const { exitCode, result } = run(argv, { 'emulator list': recorded.emulatorListEmpty });
    assert.equal(exitCode, EXIT.ENV_NOT_READY);
    assert.equal(result.status, 'emulator-not-installed');
    assert.match(result.error.message, /@picoxr\/pico-cli@\S+ emulator install/);
  }
});

test('a missing AVD is exit 3 with the create command and starts nothing', () => {
  const { exitCode, result } = run(['emulator', 'start', '--avd', 'Other'], {
    'emulator list': installed,
  });
  assert.equal(exitCode, EXIT.ENV_NOT_READY);
  assert.equal(result.status, 'avd-not-found');
  assert.match(result.error.message, /emulator create --avd Other -y/);
});

test('bad emulator input is a usage error and reaches no process', () => {
  const cases = [
    ['emulator'],
    ['emulator', 'install'],
    ['emulator', 'start'],
    ['emulator', 'start', '--avd', 'a b'],
    ['emulator', 'stop'],
    ['emulator', 'stop', '--avd', AVD, '--device', EMU],
    ['emulator', 'status'],
    ['acceptance'],
    ['acceptance', '--target', 'emulator'],
    ['acceptance', '--target', 'emulator', '--device', EMU],
    ['acceptance', '--target', 'device', '--avd', AVD],
    ['acceptance', '--target', 'device', '--device', SERIAL, '--out', '../elsewhere'],
  ];
  for (const argv of cases)
    assert.equal(
      execute(argv, { run: () => assert.fail('no call'), host: MAC }).exitCode,
      EXIT.USAGE,
      argv.join(' ')
    );
  // Validation that needs a target runs after the target check.
  for (const rest of [
    ['config', 'set', 'quality', 'ultra', '--avd', AVD],
    ['config', 'get', 'volume'],
    ['input', 'tap', '--source', 'mouse', '--x', '0.5', '--y', '0.5'],
    ['input', 'tap', '--source', 'controller', '--x', '2', '--y', '0.5'],
    ['input', 'mode', 'Eye Hand'],
  ])
    assert.equal(
      run(['emulator', ...rest, '--device', EMU], emulatorTarget).exitCode,
      EXIT.USAGE,
      rest.join(' ')
    );
});

test('mocked emulator: start waits for boot, classifies the target and reports emulator evidence', () => {
  let polls = 0;
  const { run: spawn, seen } = runner({
    'emulator list': installed,
    'emulator start': started,
    'shell getprop': booted,
    ...emulatorTarget,
  });
  const { exitCode, result } = execute(['emulator', 'start', '--avd', AVD, '--json'], {
    host: MAC,
    sleep: () => {},
    // The first boot poll answers 0, the second 1.
    run: (command, args) => {
      if (args.includes('sys.boot_completed') && polls++ === 0)
        return {
          status: 0,
          stdout: JSON.stringify(success('shell', { stdout: '0\n', exitCode: 0 })),
          stderr: '',
        };
      return spawn(command, args);
    },
  });
  assert.equal(exitCode, EXIT.OK, JSON.stringify(result.error));
  assert.deepEqual(seen[1], ['emulator', 'start', '--avd', AVD, '--format', 'json']);
  assert.equal(polls, 2);
  assert.equal(result.data.serial, EMU);
  assert.equal(result.data.target.profile, 'os6-emulator');
  assert.equal(result.data.evidenceClass, 'emulator');
  assert.equal(result.evidenceClass, 'emulator');
});

test('mocked emulator: an emulator that never boots is exit 5, not a pass', () => {
  const never = success('shell', { stdout: '\n', exitCode: 0 });
  const { exitCode, result } = run(['emulator', 'start', '--avd', AVD, '--boot-timeout-s', '30'], {
    'emulator list': installed,
    'emulator start': started,
    'shell getprop': never,
  });
  assert.equal(exitCode, EXIT.CLI_FAILED);
  assert.equal(result.status, 'emulator-boot-timeout');
});

test('mocked device: a headset serial is refused by every emulator command (exit 4)', () => {
  const hardware = {
    'device list': mocked.deviceListHardware,
    'device info': mocked.deviceInfoHardware,
    'device props': mocked.devicePropsHardware,
  };
  for (const rest of [
    ['status'],
    ['stop'],
    ['input', 'status'],
    ['logs'],
    ['screenshot', '--out', 'a.png'],
  ]) {
    const { exitCode, result } = run(['emulator', ...rest, '--device', SERIAL], hardware);
    assert.equal(exitCode, EXIT.DEVICE, rest.join(' '));
    assert.equal(result.status, 'wrong-target-class');
    assert.equal(result.evidenceClass, 'emulator');
  }
});

test('mocked emulator: stop, status and logs build the CLI argv for the named target', () => {
  const stop = runner({ ...emulatorTarget, 'emulator stop': stopped });
  assert.equal(
    execute(['emulator', 'stop', '--device', EMU], { run: stop.run, host: MAC }).exitCode,
    EXIT.OK
  );
  assert.deepEqual(stop.seen.at(-1), [
    'emulator',
    'stop',
    '--adb-device',
    EMU,
    '--yes',
    '--format',
    'json',
  ]);

  const online = success('emulator.status', {
    processRunning: true,
    adbOnline: true,
    candidates: [],
  });
  const status = run(['emulator', 'status', '--device', EMU], {
    ...emulatorTarget,
    'emulator status': online,
  });
  assert.equal(status.exitCode, EXIT.OK);
  assert.deepEqual(
    [status.result.data.adbOnline, status.result.data.evidenceClass],
    [true, 'emulator']
  );
  // The recorded payload has no process and no ADB target: that is a failed check.
  const offline = run(['emulator', 'status', '--device', EMU], {
    ...emulatorTarget,
    'emulator status': recorded.emulatorStatusOffline,
  });
  assert.equal(offline.exitCode, EXIT.CHECK_FAILED);
  assert.equal(offline.result.status, 'emulator-offline');

  const logs = runner({
    ...emulatorTarget,
    'app logcat': success('app.logcat', { lines: ['E AndroidRuntime: FATAL EXCEPTION: main'] }),
    log: success('log', { lines: [] }),
  });
  const scanned = execute(['emulator', 'logs', '--device', EMU, '--fail-on-error', '--json'], {
    run: logs.run,
    host: MAC,
  });
  assert.equal(scanned.exitCode, EXIT.CHECK_FAILED);
  assert.equal(scanned.result.data.evidenceClass, 'emulator');
  assert.deepEqual(logs.seen.at(-2).slice(0, 4), ['app', 'logcat', '--device', EMU]);
});

test('config and input: a bundle without the Test Server is exit 6 (recorded), two emulators are refused', () => {
  const none = run(['emulator', 'input', 'status', '--device', EMU], {
    ...emulatorTarget,
    'emulator input': recorded.emulatorInputNoTestServer,
  });
  assert.equal(none.exitCode, EXIT.UNSUPPORTED);
  assert.equal(none.result.status, 'emulator-test-server-unavailable');

  const tap = runner({
    ...emulatorTarget,
    'emulator input tap': success('emulator.input.tap', { accepted: true }),
  });
  const argv = [
    'emulator',
    'input',
    'tap',
    '--device',
    EMU,
    '--source',
    'eye_hand',
    '--x',
    '0.25',
    '--y',
    '0.75',
  ];
  assert.equal(execute(argv, { run: tap.run, host: MAC }).exitCode, EXIT.OK);
  assert.deepEqual(tap.seen.at(-1), [
    'emulator',
    'input',
    'tap',
    '--source',
    'eye_hand',
    '--x',
    '0.25',
    '--y',
    '0.75',
    '--format',
    'json',
  ]);

  const two = structuredClone(mocked.deviceListEmulator);
  two.data.devices.push({ ...two.data.devices[0], id: 'emulator-5556' });
  const refused = run(['emulator', 'config', 'get', 'background', '--device', EMU], {
    ...emulatorTarget,
    'device list': two,
  });
  assert.equal(refused.exitCode, EXIT.DEVICE);
  assert.equal(refused.result.status, 'ambiguous-device');
});

// java, adb and the nitro pin test, as the env step sees them on a ready machine.
const tools = (command) =>
  command === 'java'
    ? { status: 0, stdout: '', stderr: 'openjdk version "17.0.9" 2023-10-17' }
    : { status: 0, stdout: 'Android Debug Bridge version 1.0.41\n', stderr: '' };
// An Android SDK with an aapt2 in it, and the manifest listing that aapt2 prints
// for an APK the plugin built with this xrMode.
function sdkIn(dir) {
  const sdk = path.join(dir, 'sdk');
  mkdirSync(path.join(sdk, 'build-tools/35.0.0'), { recursive: true });
  writeFileSync(path.join(sdk, 'build-tools/35.0.0/aapt2'), '');
  return sdk;
}
const builtFor = (xrMode) => (command) =>
  path.basename(command) === 'aapt2'
    ? {
        status: 0,
        stdout: [
          'E: application (line=20)',
          '  E: meta-data (line=21)',
          '    A: http://schemas.android.com/apk/res/android:name(0x01010003)="com.pico.xrMode" (Raw: "com.pico.xrMode")',
          `    A: http://schemas.android.com/apk/res/android:value(0x01010024)="${xrMode}" (Raw: "${xrMode}")`,
        ].join('\n'),
        stderr: '',
      }
    : tools(command);
const envReplies = {
  doctor: recorded.doctorFailed,
  '--version': 'pico-cli/1.0.1 (public) linux-x64 node-v22.18.0\n',
};

function png() {
  const crc = (buffer) => {
    let c = ~0;
    for (const byte of buffer) {
      c ^= byte;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  };
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), 8 + data.length);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(4, 0);
  header.writeUInt32BE(4, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const rows = Buffer.concat(
    Array.from({ length: 4 }, (_, y) =>
      Buffer.from([0, ...Array.from({ length: 16 }, (_, i) => (i % 4 === 3 ? 255 : 60 + y * 40))])
    )
  );
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

test('acceptance: no emulator installed is exit 3 with one report that says why', (t) => {
  const cwd = tmp(t);
  const { run: spawn } = runner(
    { ...envReplies, 'emulator list': recorded.emulatorListEmpty },
    tools
  );
  const { exitCode, result } = execute(
    ['acceptance', '--target', 'emulator', '--avd', AVD, '--json'],
    {
      run: spawn,
      host: MAC,
      cwd,
      env: { ANDROID_HOME: ROOT },
    }
  );
  assert.equal(exitCode, EXIT.ENV_NOT_READY);
  assert.equal(result.status, 'emulator-not-installed');
  assert.equal(result.evidenceClass, 'emulator');
  const report = JSON.parse(readFileSync(result.data.report, 'utf8'));
  assert.deepEqual(
    [report.passed, report.failedStep, report.evidenceClass],
    [false, 'emulator-start', 'emulator']
  );
  assert.match(report.steps.at(-1).summary[0], /emulator install/);
});

test('mocked emulator: acceptance runs every step, stops the emulator it started and writes the report', (t) => {
  const cwd = tmp(t);
  const apk = path.join(cwd, 'app.apk');
  writeFileSync(apk, '');
  const shot = structuredClone(mocked.screenshotEmulator);
  const info = structuredClone(mocked.appInfoRunning);
  info.data.deviceId = EMU;
  const { run: spawn, seen } = runner(
    {
      ...envReplies,
      'emulator list': installed,
      'emulator start': started,
      'shell getprop': booted,
      ...emulatorTarget,
      'app install': mocked.appInstall,
      'app launch': mocked.appLaunch,
      'app info': info,
      'app logcat': success('app.logcat', { lines: ['I ReactNativeJS: ready'] }),
      log: success('log', { lines: [] }),
      // This ROM has no accessibility backend: the interact step is skipped, not failed.
      'interact query': {
        tool_status: 'FAILED',
        summary: 'uiautomator spatial is unavailable',
        data: null,
        errors: [
          { code: 'ROM_BACKEND_UNAVAILABLE', message: 'uiautomator spatial is unavailable' },
        ],
      },
      'emulator stop': stopped,
    },
    builtFor('pico-swan')
  );
  const { exitCode, result } = execute(
    [
      'acceptance',
      '--target',
      'emulator',
      '--avd',
      AVD,
      '--skip-build',
      '--apk',
      apk,
      '--settle-ms',
      '0',
      '--json',
    ],
    {
      host: MAC,
      cwd,
      env: { ANDROID_HOME: sdkIn(cwd) },
      sleep: () => {},
      run: (command, args) => {
        const out = args[args.indexOf('--out') + 1];
        if (args.includes('screenshot')) {
          writeFileSync(out, png());
          shot.data.outPath = out;
          shot.data.result.outPath = out;
          return { status: 0, stdout: JSON.stringify(shot), stderr: '' };
        }
        return spawn(command, args);
      },
    }
  );
  assert.equal(exitCode, EXIT.OK, JSON.stringify([result.summary, result.error]));
  assert.deepEqual(
    result.data.steps.map((step) => [step.step, step.status]),
    [
      ['env', 'ok'],
      ['emulator-start', 'ok'],
      ['target', 'ok'],
      ['run', 'ok'],
      ['screenshot', 'ok'],
      ['interact', 'skipped'],
      ['emulator-stop', 'ok'],
    ]
  );
  assert.deepEqual(seen.at(-1), ['emulator', 'stop', '--avd', AVD, '--yes', '--format', 'json']);
  assert.ok(seen.some((argv) => argv[0] === 'app' && argv[1] === 'install' && argv.includes(EMU)));
  const report = JSON.parse(readFileSync(result.data.report, 'utf8'));
  assert.deepEqual([report.passed, report.evidenceClass, report.serial], [true, 'emulator', EMU]);
  assert.ok(existsSync(path.join(cwd, 'artifacts/pico-acceptance/emulator-launch.png')));
  assert.deepEqual(
    report.steps.find((step) => step.step === 'run').data.steps.map((step) => step.step),
    ['target', 'apk-xr-mode', 'install', 'launch', 'logs']
  );
});

test('mocked emulator: an APK built for pico-os5 is refused before install and the report fails', (t) => {
  const cwd = tmp(t);
  const apk = path.join(cwd, 'app.apk');
  writeFileSync(apk, '');
  const { run: spawn, seen } = runner(
    {
      ...envReplies,
      'emulator list': installed,
      'emulator start': started,
      'shell getprop': booted,
      ...emulatorTarget,
      'emulator stop': stopped,
    },
    builtFor('pico-os5')
  );
  const { exitCode, result } = execute(
    ['acceptance', '--target', 'emulator', '--avd', AVD, '--skip-build', '--apk', apk, '--json'],
    { host: MAC, cwd, env: { ANDROID_HOME: sdkIn(cwd) }, sleep: () => {}, run: spawn }
  );
  assert.equal(exitCode, EXIT.CHECK_FAILED);
  assert.equal(result.status, 'apk-xr-mode-mismatch');
  assert.ok(!seen.some((argv) => argv[0] === 'app'), 'nothing was installed or launched');
  const report = JSON.parse(readFileSync(result.data.report, 'utf8'));
  assert.deepEqual([report.passed, report.failedStep], [false, 'run']);
  assert.match(
    report.steps.find((step) => step.step === 'run').summary.at(-1),
    /built for pico-os5/
  );
});

test('mocked device: acceptance on a headset reports hardware evidence and refuses an emulator serial', (t) => {
  const cwd = tmp(t);
  const refused = execute(['acceptance', '--target', 'device', '--device', EMU, '--json'], {
    run: runner({ ...envReplies, ...emulatorTarget }, tools).run,
    cwd,
    env: { ANDROID_HOME: ROOT },
  });
  assert.equal(refused.exitCode, EXIT.DEVICE);
  assert.equal(refused.result.status, 'wrong-target-class');
  assert.equal(refused.result.evidenceClass, 'hardware');
  assert.equal(refused.result.data.failedStep, 'target');

  // A crash in the log ends the run at that step with exit 1; the report still lands.
  const apk = path.join(cwd, 'app.apk');
  writeFileSync(apk, '');
  const crashed = execute(
    [
      'acceptance',
      '--target',
      'device',
      '--device',
      SERIAL,
      '--skip-build',
      '--apk',
      apk,
      '--settle-ms',
      '0',
      '--json',
    ],
    {
      cwd,
      env: { ANDROID_HOME: sdkIn(cwd) },
      sleep: () => {},
      run: runner(
        {
          ...envReplies,
          'device list': mocked.deviceListHardware,
          'device info': mocked.deviceInfoHardware,
          'device props': mocked.devicePropsHardware,
          'app install': mocked.appInstall,
          'app launch': mocked.appLaunch,
          'app info': mocked.appInfoRunning,
          'app logcat': success('app.logcat', {
            lines: ['E AndroidRuntime: FATAL EXCEPTION: main'],
          }),
          log: success('log', { lines: [] }),
        },
        builtFor('pico-os5')
      ).run,
    }
  );
  assert.equal(crashed.exitCode, EXIT.CHECK_FAILED, JSON.stringify(crashed.result.summary));
  const report = JSON.parse(readFileSync(crashed.result.data.report, 'utf8'));
  assert.deepEqual(
    [report.passed, report.failedStep, report.evidenceClass],
    [false, 'run', 'hardware']
  );
});
