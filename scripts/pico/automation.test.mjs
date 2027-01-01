// Unit tests for the core PICO CLI automation commands. No test here starts the
// PICO CLI; see test-helpers.mjs for where the payloads come from. Tests titled
// "mocked device" show that the layer parses the CLI's payloads, and nothing
// about a headset or the emulator.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { zipEntries } from './artifact.mjs';
import { CLI_CONTRACT, contractFor } from './contract.mjs';
import { EXIT, ROOT } from './core.mjs';
import { classify, compatibility } from './device.mjs';
import { frameworkPins } from './env.mjs';
import { comparePng, decodePng } from './image.mjs';
import { scanLines } from './logs.mjs';
import { COMMANDS, execute } from './main.mjs';
import { SERIAL, mocked, recorded, runner, tmp } from './test-helpers.mjs';

test('every command plans in --dry-run without starting a process, inside the CLI contract', () => {
  const flags = {
    install: ['--device', SERIAL],
    launch: ['--device', SERIAL, '--activity', '.MainActivity'],
    run: ['--device', SERIAL],
    logs: ['--device', SERIAL, '--level', 'W'],
    screenshot: [
      '--device',
      SERIAL,
      '--out',
      'a.png',
      '--spatial',
      '--size',
      '1920x1080',
      '--replace',
    ],
    perf: ['--device', SERIAL],
    accessibility: ['--device', SERIAL],
    devices: ['--device', SERIAL],
    emulator: ['start', '--avd', 'Pico_Emulator_6_0'],
    'app-function': ['invoke', '--device', SERIAL, '--function', 'getRuntimeInfo'],
    acceptance: ['--target', 'emulator', '--avd', 'Pico_Emulator_6_0'],
    compare: null, // reads two files and calls nothing
    interact: null, // needs a script file; covered below
  };
  const boom = () => assert.fail('dry-run must not start a process');
  for (const name of Object.keys(COMMANDS)) {
    assert.equal(execute([name, '--help']).exitCode, EXIT.OK, `${name} --help`);
    if (flags[name] === null) continue;
    const { exitCode, result } = execute([name, '--dry-run', ...(flags[name] ?? [])], {
      run: boom,
      host: { platform: 'darwin', arch: 'arm64' },
    });
    assert.equal(exitCode, EXIT.OK, `${name}: ${JSON.stringify(result.error)}`);
    assert.equal(result.status, 'dry-run');
    assert.ok(result.cli.length > 0 && result.cli.every((call) => call.planned), name);
    for (const { args } of result.cli.filter((call) => call.tool === 'pico-cli')) {
      const row = contractFor(args);
      const allowed = [...row.flags, ...(args[0] === 'perf' ? ['--format'] : [])];
      for (const flag of args.filter((arg) => arg.startsWith('--')))
        assert.ok(
          allowed.includes(flag),
          `${name}: ${flag} is not in the contract for ${row.path.join(' ')}`
        );
    }
  }
  assert.ok(CLI_CONTRACT.length > 10);
});

test('bad input is a usage error (exit 2) and reaches no process', () => {
  const boom = () => assert.fail('must not execute');
  const cases = [
    ['install'],
    ['launch', '--device', '-e'],
    ['launch', '--device', SERIAL, '--package', 'not a package'],
    ['logs', '--device', SERIAL, '--level', 'X'],
    ['logs', '--device', SERIAL, '--bogus'],
    ['screenshot', '--device', SERIAL, '--out', '../escape.png'],
    ['screenshot', '--device', SERIAL, '--out', 'a.png', '--spatial'],
    ['devices', '--xr-mode', 'quest'],
    ['perf', '--device', SERIAL, '--duration', '0'],
    ['compare', '--baseline', 'missing.png', '--current', 'missing.png'],
    ['nonsense'],
  ];
  for (const argv of cases)
    assert.equal(execute(argv, { run: boom }).exitCode, EXIT.USAGE, argv.join(' '));
});

test('project refuses configure and Spatial platforms with unsupported-for-expo-viro', () => {
  for (const argv of [
    ['configure', '--platform', 'spatial'],
    ['configure'],
    ['--platform', 'unity'],
  ]) {
    const { exitCode, result } = execute(['project', ...argv], {
      run: () => assert.fail('no call'),
    });
    assert.equal(exitCode, EXIT.UNSUPPORTED);
    assert.equal(result.error.code, 'unsupported-for-expo-viro');
    assert.match(result.error.message, /Viro\/OpenXR/);
  }
});

test('project check parses recorded detect and compat output', () => {
  const { run, seen } = runner({
    'project detect': recorded.projectDetect,
    'project compat': recorded.projectCompatNoSpatialSdk,
  });
  const { exitCode, result } = execute(['project', '--gradle-dir', 'scripts'], { run });
  assert.equal(exitCode, EXIT.OK);
  assert.equal(result.data.platform, 'unknown');
  assert.deepEqual(seen[0].slice(0, 3), ['project', 'detect', '--project']);
  // No settings.gradle in scripts/, so compat is skipped and said so.
  assert.equal(result.data.compat.status, 'skipped');
});

test('devices lists nothing from the recorded empty list and refuses to select', () => {
  const { run } = runner({ 'device list': recorded.deviceListEmpty });
  assert.deepEqual(execute(['devices'], { run }).result.data.targets, []);
  const selected = execute(['devices', '--select'], { run });
  assert.equal(selected.exitCode, EXIT.DEVICE);
  assert.equal(selected.result.status, 'no-device');
});

test('a recorded DEVICE_NOT_FOUND payload maps to exit 4', () => {
  const { run } = runner({
    'app info': recorded.deviceInfoNotFound,
    'app launch': mocked.appLaunch,
  });
  const { exitCode, result } = execute(['launch', '--device', 'nodevice-1', '--settle-ms', '0'], {
    run,
  });
  assert.equal(exitCode, EXIT.DEVICE);
  assert.equal(result.status, 'device-not-found');
});

test('mocked device: hardware and emulator are classified and checked against the XR mode', () => {
  const hardware = runner({
    'device list': mocked.deviceListHardware,
    'device info': mocked.deviceInfoHardware,
    'device props': mocked.devicePropsHardware,
  });
  const os5 = execute(['devices', '--select', '--min-sdk', '32'], { run: hardware.run });
  assert.equal(os5.exitCode, EXIT.OK, JSON.stringify(os5.result));
  assert.equal(os5.result.data.selected.profile, 'os5-hardware');
  // An OS 5 headset is not a Swan target: emulator and hardware never stand in for each other.
  const swan = execute(['devices', '--device', SERIAL, '--xr-mode', 'pico-swan'], {
    run: hardware.run,
  });
  assert.equal(swan.exitCode, EXIT.CHECK_FAILED);
  assert.equal(swan.result.status, 'incompatible-target');

  const emulator = runner({
    'device list': mocked.deviceListEmulator,
    'device info': mocked.deviceInfoEmulator,
    'device props': mocked.devicePropsEmulator,
  });
  const listed = execute(['devices'], { run: emulator.run });
  assert.equal(listed.result.data.targets[0].profile, 'os6-emulator');
  assert.equal(execute(['devices', '--select'], { run: emulator.run }).exitCode, EXIT.CHECK_FAILED);
});

test('mocked device: two online devices without --device are refused as ambiguous', () => {
  const two = structuredClone(mocked.deviceListHardware);
  two.data.devices.push({ ...two.data.devices[0], id: 'emulator-5554' });
  const { exitCode, result } = execute(['devices', '--select'], {
    run: runner({ 'device list': two }).run,
  });
  assert.equal(exitCode, EXIT.DEVICE);
  assert.equal(result.status, 'ambiguous-device');
  assert.match(result.error.message, /PA9410MGJ1234567, emulator-5554/);
});

test('classification refuses what it cannot place', () => {
  assert.equal(classify({ type: 'real-device', rom: 'UP1A.231005.007' }), 'unknown');
  assert.equal(classify({ type: 'emulator', rom: null, model: 'sdk_gphone64_arm64' }), 'unknown');
  assert.equal(classify({ type: 'real-device', rom: '6.0.2' }), 'os6-hardware');
  const checks = compatibility(
    { profile: 'os5-hardware', abi: 'x86_64', sdk: 29, rom: '5.9' },
    { xrMode: 'pico-os5', minSdk: 32 }
  );
  assert.deepEqual(
    checks.map((check) => check.pass),
    [true, false, false]
  );
});

test('mocked device: install and launch build the CLI argv and verify the process', (t) => {
  const dir = tmp(t);
  const apk = path.join(dir, 'app $(no shell).apk');
  writeFileSync(apk, '');
  const { run, seen } = runner({
    'app install': mocked.appInstall,
    'app launch': mocked.appLaunch,
    'app info': mocked.appInfoRunning,
  });
  assert.equal(execute(['install', '--device', SERIAL, '--apk', apk], { run }).exitCode, EXIT.OK);
  assert.deepEqual(seen[0], [
    'app',
    'install',
    apk,
    '--device',
    SERIAL,
    '--replace',
    '--format',
    'json',
  ]);
  const launched = execute(['launch', '--device', SERIAL, '--settle-ms', '0', '--json'], { run });
  assert.equal(launched.exitCode, EXIT.OK);
  assert.equal(launched.result.data.pid, 4321);
  assert.deepEqual(seen[1], [
    'app',
    'launch',
    'com.example.expopico',
    '--device',
    SERIAL,
    '--format',
    'json',
  ]);

  const dead = runner({ 'app launch': mocked.appLaunch, 'app info': mocked.appInfoStopped });
  const stopped = execute(['launch', '--device', SERIAL, '--settle-ms', '0'], { run: dead.run });
  assert.equal(stopped.exitCode, EXIT.CHECK_FAILED);
  assert.equal(stopped.result.status, 'not-running');
});

test('log scanning counts and categorizes crash signatures', () => {
  const lines = readFileSync(new URL('fixtures/logcat-crash.txt', import.meta.url), 'utf8').split(
    '\n'
  );
  const counts = Object.fromEntries(scanLines(lines).map((f) => [f.category, f.count]));
  assert.deepEqual(counts, {
    'fatal-exception': 1,
    'unsatisfied-link': 2,
    'openxr-loader': 2,
    'native-crash': 3,
    anr: 1,
  });
  assert.deepEqual(
    scanLines(['12-23 10:00:01.123  4321  4321 I ReactNativeJS: Running "main"']),
    []
  );
});

test('log scanning ignores the PICO ROM zygote probe but keeps real link failures', () => {
  const probe =
    '12-29 14:29:28.415  3467  3467 W Zygote  : Unable to open libbeluga.so: ' +
    'dlopen failed: library "libbeluga.so" not found.';
  const real =
    '12-23 10:00:02.010  4321  4321 E linker  : dlopen failed: ' +
    'cannot locate symbol "xrCreateInstance" referenced by "libviro_renderer.so"';
  assert.deepEqual(scanLines([probe]), []);
  const [finding] = scanLines([probe, real]);
  assert.equal(finding.category, 'unsatisfied-link');
  assert.equal(finding.count, 1);
});

test('logs --from-file needs no device and --fail-on-error sets exit 1', () => {
  const file = 'scripts/pico/fixtures/logcat-crash.txt';
  const boom = () => assert.fail('no process');
  assert.equal(execute(['logs', '--from-file', file], { run: boom, cwd: ROOT }).exitCode, EXIT.OK);
  const strict = execute(['logs', '--from-file', file, '--fail-on-error'], {
    run: boom,
    cwd: ROOT,
  });
  assert.equal(strict.exitCode, EXIT.CHECK_FAILED);
  assert.equal(strict.result.data.errorCount, 9);
});

test('mocked device: logs reads the package log and the crash buffer, and a dead app is a finding', () => {
  const live = runner({ 'app logcat': mocked.appLogcat, 'log --device': mocked.appLogcat });
  const found = execute(['logs', '--device', SERIAL, '--fail-on-error'], { run: live.run });
  assert.equal(found.exitCode, EXIT.CHECK_FAILED);
  assert.deepEqual(live.seen[1].slice(0, 5), ['log', '--device', SERIAL, '--buffer', 'crash']);
  assert.ok(found.result.data.findings.some((f) => f.category === 'unsatisfied-link'));

  const quiet = structuredClone(mocked.appLogcat);
  quiet.data.lines = [];
  const dead = runner({ 'app logcat': mocked.appLogcatNotRunning, 'log --device': quiet });
  const result = execute(['logs', '--device', SERIAL, '--fail-on-error'], { run: dead.run });
  assert.equal(result.exitCode, EXIT.CHECK_FAILED);
  assert.equal(result.result.data.findings[0].category, 'process-not-running');
});

// Builds an 8-bit PNG. `filter` exercises the decoder's unfilter paths.
function png(width, height, pixel, { channels = 4, filter = 0, colorType, depth = 8 } = {}) {
  const stride = width * channels;
  const rows = Buffer.alloc((stride + 1) * height);
  const plain = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      plain.set(pixel(x, y).slice(0, channels), y * stride + x * channels);
  for (let y = 0; y < height; y++) {
    rows[y * (stride + 1)] = filter;
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? plain[y * stride + x - channels] : 0;
      const up = y > 0 ? plain[(y - 1) * stride + x] : 0;
      const predicted = [0, left, up, (left + up) >> 1][filter];
      rows[y * (stride + 1) + 1 + x] = (plain[y * stride + x] - predicted) & 0xff;
    }
  }
  const chunk = (type, body) => {
    const out = Buffer.alloc(12 + body.length);
    out.writeUInt32BE(body.length);
    out.write(type, 4, 'latin1');
    body.copy(out, 8);
    return out; // The decoder does not check CRCs, so they stay zero.
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([depth, colorType ?? (channels === 4 ? 6 : 2), 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const gradient = (x, y) => [x * 20, y * 20, 128, 255];

test('PNG decode handles RGB, RGBA and row filters, and rejects other formats by name', () => {
  const reference = decodePng(png(8, 8, gradient));
  assert.deepEqual([reference.width, reference.height, reference.channels], [8, 8, 4]);
  for (const filter of [1, 2, 3])
    assert.ok(
      decodePng(png(8, 8, gradient, { filter })).pixels.equals(reference.pixels),
      `filter ${filter}`
    );
  assert.equal(
    comparePng(reference, decodePng(png(8, 8, gradient, { channels: 3 }))).changedPixels,
    0
  );
  assert.throws(() => decodePng(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), /JPEG/);
  assert.throws(() => decodePng(png(8, 8, gradient, { colorType: 3 })), /color type 3/);
  assert.throws(() => decodePng(png(8, 8, gradient, { depth: 16 })), /bit depth 16/);
  assert.throws(() => decodePng(Buffer.from('GIF89a')), /not a PNG/);
});

test('compare reports the changed-pixel ratio against the threshold', (t) => {
  const dir = tmp(t);
  const file = (name, buffer) => {
    writeFileSync(path.join(dir, name), buffer);
    return path.join(dir, name);
  };
  const base = file('base.png', png(10, 10, gradient));
  // 5 of 100 pixels differ.
  const changed = file(
    'changed.png',
    png(10, 10, (x, y) => (y === 0 && x < 5 ? [255, 255, 255, 255] : gradient(x, y)))
  );
  const same = execute(['compare', '--baseline', base, '--current', base]);
  assert.equal(same.exitCode, EXIT.OK);
  const over = execute(['compare', '--baseline', base, '--current', changed, '--json']);
  assert.equal(over.exitCode, EXIT.CHECK_FAILED);
  assert.equal(over.result.data.ratio, 0.05);
  assert.equal(
    execute(['compare', '--baseline', base, '--current', changed, '--threshold', '0.05']).exitCode,
    EXIT.OK
  );
  const other = file('other.png', png(4, 4, gradient));
  assert.equal(
    execute(['compare', '--baseline', base, '--current', other]).result.status,
    'size-mismatch'
  );
});

test('mocked device: screenshot validates the file the CLI wrote and rejects a black frame', (t) => {
  const dir = tmp(t);
  const out = path.join(dir, 'shot.png');
  const reply = (buffer) => {
    const payload = structuredClone(mocked.screenshotEmulator);
    payload.data.outPath = out;
    payload.data.result.outPath = out;
    return (command, args) => {
      if (!args.includes('screenshot')) assert.fail('unexpected call');
      writeFileSync(out, buffer);
      return { status: 0, stdout: JSON.stringify(payload), stderr: '' };
    };
  };
  const argv = ['screenshot', '--device', 'emulator-5554', '--out', out, '--json'];
  const good = execute(argv, { run: reply(png(8, 8, gradient)), cwd: ROOT });
  assert.equal(good.exitCode, EXIT.OK, JSON.stringify(good.result.error));
  assert.deepEqual([good.result.data.width, good.result.data.route], [8, 'adb']);
  const black = execute(argv, { run: reply(png(8, 8, () => [0, 0, 0, 255])), cwd: ROOT });
  assert.equal(black.result.status, 'blank-frame');
});

test('mocked device: screenshot falls back to adb screencap when the CLI fails on a PICO OS 5 ROM', (t) => {
  const dir = tmp(t);
  const out = path.join(dir, 'shot.png');
  const seen = [];
  const run = (command, args) => {
    seen.push([path.basename(command), ...args].join(' '));
    if (args.includes('capture'))
      return {
        status: 3,
        stdout: JSON.stringify({
          tool_status: 'FAILED',
          errors: [
            {
              code: 'ADB_SCREENSHOT_CAPTURE_FAILED',
              message: 'Spatial screencap failed: screencap: invalid option -- -',
            },
          ],
        }),
        stderr: '',
      };
    if (args.includes('pull')) writeFileSync(out, png(8, 8, gradient));
    return { status: 0, stdout: '', stderr: '' };
  };
  const argv = ['screenshot', '--device', SERIAL, '--out', out, '--json'];
  const shot = execute(argv, { run, cwd: ROOT });
  assert.equal(shot.exitCode, EXIT.OK, JSON.stringify(shot.result.error));
  assert.equal(shot.result.data.route, 'adb-screencap');
  assert.match(shot.result.data.fallback, /captured with adb screencap/);
  assert.ok(seen.some((line) => line.includes('shell screencap -p')));

  // Any other CLI failure, or a spatial capture, is reported as before.
  const other = (command, args) =>
    args.includes('capture')
      ? {
          status: 3,
          stdout: JSON.stringify({ tool_status: 'FAILED', errors: [{ code: 'X', message: 'no' }] }),
          stderr: '',
        }
      : assert.fail('must not fall back');
  assert.equal(execute(argv, { run: other, cwd: ROOT }).result.status, 'cli-failed');
});

// A ZIP with stored entries, enough for the central-directory reader.
function zip(names) {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const name of names) {
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(name.length, 26);
    local.write(name, 30);
    const entry = Buffer.alloc(46 + name.length);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    entry.write(name, 46);
    locals.push(local);
    central.push(entry);
    offset += local.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(names.length, 8);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

test('artifact checks ABI, manifest, loader and alignment on a generated APK', (t) => {
  const dir = tmp(t);
  const sdk = path.join(dir, 'sdk');
  const aapt2 = path.join(sdk, 'build-tools/35.0.0/aapt2');
  const apk = path.join(dir, 'app-pico-debug.apk');
  const names = [
    'AndroidManifest.xml',
    'lib/arm64-v8a/libviro_renderer.so',
    'lib/arm64-v8a/libopenxr_loader.so',
  ];
  writeFileSync(apk, zip(names));
  assert.deepEqual(zipEntries(readFileSync(apk)), names);
  const manifest = (values) =>
    values.map((value) => `A: android:name(0x01010003)="${value}" (Raw: "${value}")`).join('\n');
  const pico = [
    'pvr.app.type',
    'expo.modules.pico.IMMERSIVE_ACTIVITY',
    'expo.modules.pico.PicoPanelActivity',
  ];
  const calls = [];
  const tools =
    (stdout, alignment = 0) =>
    (command, args) => {
      calls.push([path.basename(command), ...args]);
      return command === 'python3'
        ? { status: alignment, stdout: 'under-aligned: libfoo.so', stderr: '' }
        : { status: 0, stdout, stderr: '' };
    };
  const env = { ANDROID_HOME: sdk };
  const argv = ['artifact', '--apk', apk, '--json'];
  // No aapt2 in the SDK yet: an environment problem, not a failed check.
  assert.equal(execute(argv, { run: tools(''), env }).exitCode, EXIT.ENV_NOT_READY);
  mkdirSync(path.dirname(aapt2), { recursive: true });
  writeFileSync(aapt2, '');

  const good = execute(argv, { run: tools(manifest(pico)), env });
  assert.equal(good.exitCode, EXIT.OK, JSON.stringify(good.result));
  assert.deepEqual(calls.at(-1).slice(0, 2), [
    'python3',
    path.join(ROOT, 'scripts/verify-16kb-alignment.py'),
  ]);
  // One entry: the plugin excludes libpxrplatformloader.so from the APK.
  assert.deepEqual(calls.at(-1).slice(3), ['--allow', 'libpxrplatformloader4j.so']);

  const failing = (result) =>
    result.result.data.checks.filter((check) => !check.pass).map((check) => check.id);
  const meta = execute(argv, {
    run: tools(manifest([...pico.slice(1), 'com.oculus.intent.category.VR']), 1),
    env,
  });
  assert.equal(meta.exitCode, EXIT.CHECK_FAILED);
  assert.deepEqual(failing(meta), [
    'manifest-required',
    'manifest-flavor-isolation',
    '16kb-alignment',
  ]);

  writeFileSync(apk, zip(['AndroidManifest.xml', 'lib/x86_64/libfoo.so']));
  assert.deepEqual(failing(execute(argv, { run: tools(manifest(pico)), env })), [
    'abi-arm64-v8a',
    'openxr-loader',
  ]);
  assert.equal(
    execute(['artifact', '--apk', path.join(dir, 'none.apk')], { run: tools(''), env }).result
      .status,
    'apk-missing'
  );
});

test('framework pins in this checkout are consistent', () => {
  assert.deepEqual(frameworkPins().problems, []);
});

test('env reports the recorded doctor failure with its reasons and exits 3', () => {
  const { run } = runner(
    {
      doctor: recorded.doctorFailed,
      '--version': 'pico-cli/1.0.1 (public) linux-x64 node-v22.18.0\n',
    },
    (command) =>
      command === 'java'
        ? { status: 0, stdout: '', stderr: 'openjdk version "17.0.9" 2023-10-17' }
        : { status: 0, stdout: 'Android Debug Bridge version 1.0.41\n', stderr: '' }
  );
  const strict = execute(['env', '--json'], { run, env: { ANDROID_HOME: ROOT } });
  assert.equal(strict.exitCode, EXIT.ENV_NOT_READY);
  const doctor = strict.result.data.checks.find((check) => check.id === 'pico-cli-doctor');
  assert.equal(doctor.status, 'fail');
  assert.ok(doctor.reasons.some((reason) => reason.id === 'COMMON_PICO_HOME'));
  for (const id of ['java', 'adb', 'pico-cli-pin', 'nitro-pins'])
    assert.equal(strict.result.data.checks.find((check) => check.id === id).status, 'pass', id);
  // Downgrading doctor is explicit and stays visible as a warning.
  const allowed = execute(['env', '--allow-doctor-failure', '--json'], {
    run,
    env: { ANDROID_HOME: ROOT },
  });
  assert.equal(allowed.exitCode, EXIT.OK);
  assert.equal(
    allowed.result.data.checks.find((check) => check.id === 'pico-cli-doctor').status,
    'warn'
  );
});
