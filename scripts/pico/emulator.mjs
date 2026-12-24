// `emulator`: the PICO OS 6 emulator through `pico-cli emulator`, plus the generic
// device path (screenshot, logcat) with the emulator as the target. Every result
// carries evidenceClass "emulator": a pass here says nothing about a headset.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { PICO_CLI_PACKAGE } from '../pico-cli.mjs';
import {
  EXIT,
  PicoError,
  deviceSerial,
  failed,
  fraction,
  integer,
  ok,
  usageError,
} from './core.mjs';
import { requireTarget } from './device.mjs';
import { screenshot } from './image.mjs';
import { logs } from './logs.mjs';

export const EVIDENCE = 'emulator';
const CLI = `npx --yes ${PICO_CLI_PACKAGE}`;
const ACTIONS = ['list', 'status', 'start', 'stop', 'config', 'input', 'screenshot', 'logs'];
const TEST_SERVER_ERRORS = ['EMULATOR_TEST_SERVER_UNAVAILABLE', 'EMULATOR_CAPABILITY_UNSUPPORTED'];

// The CLI's emulator module maps darwin to "macos", win32 to "windows" and every
// other platform to "unsupported". PICO's install page lists macOS 14 on Apple
// Silicon (Intel is not supported) and 64-bit Windows 10 or 11.
export function requireHost(ctx) {
  const { platform, arch } = ctx.host;
  const supported = (platform === 'darwin' && arch === 'arm64') || platform === 'win32';
  if (!supported)
    throw new PicoError(
      EXIT.UNSUPPORTED,
      'unsupported-host',
      `The PICO Emulator runs on Apple Silicon macOS and 64-bit Windows; this host is ${platform}/${arch}. Run this command on a supported workstation.`,
      { platform, arch }
    );
}

const avdName = (value) => {
  if (!value) throw usageError('--avd NAME is required. List AVDs with: yarn pico:emulator list');
  if (!/^[A-Za-z0-9_.][A-Za-z0-9_.-]*$/.test(value)) throw usageError(`Invalid --avd: ${value}`);
  return value;
};

// Bundles and AVDs on this host. Nothing here downloads: a missing bundle is
// exit 3 with the command that installs it.
export function inventory(ctx, avd) {
  const list = ctx.cli(['emulator', 'list', '--format', 'json']);
  if (list.dry) return { dry: true, avds: [], bundles: [] };
  const avds = (list.data?.avds ?? []).map((entry) => entry.name).filter(Boolean);
  const bundles = list.data?.picoBundles ?? [];
  if (bundles.length === 0)
    throw new PicoError(
      EXIT.ENV_NOT_READY,
      'emulator-not-installed',
      `No PICO Emulator bundle is installed. Install one (PICO asks for 32 GB of free disk) with: ${CLI} emulator install`,
      { install: `${CLI} emulator install` }
    );
  if (avd && !avds.includes(avd))
    throw new PicoError(
      EXIT.ENV_NOT_READY,
      'avd-not-found',
      `AVD ${avd} does not exist. Available: ${avds.join(', ') || 'none'}. Create it with: ${CLI} emulator create --avd ${avd} -y`,
      { avds, create: `${CLI} emulator create --avd ${avd} -y` }
    );
  return { avds, bundles };
}

// `emulator start` returns once ADB answers. The boot flag is a separate device
// property, so it is polled until it reads 1 or the budget runs out.
export function start(ctx, avd, bootTimeoutS = 240) {
  inventory(ctx, avd);
  const started = ctx.cli(['emulator', 'start', '--avd', avd, '--format', 'json'], {
    timeout: (bootTimeoutS + 60) * 1000,
  });
  if (started.dry) {
    ctx.cli(['shell', 'getprop', 'sys.boot_completed', '--device', '<serial>', '--format', 'json']);
    return { dry: true };
  }
  const serial = started.data?.adbDeviceId;
  if (!serial)
    throw new PicoError(
      EXIT.CLI_FAILED,
      'emulator-start-incomplete',
      `pico-cli emulator start returned no ADB device for ${avd}: ${started.message}. Read the launch log with: yarn pico:emulator logs --launch-log --avd ${avd}`,
      { startup: started.data }
    );
  let booted = started.data.bootCompleted === true;
  for (let waited = 0; !booted && waited < bootTimeoutS; waited += 3) {
    const prop = ctx.cli(
      ['shell', 'getprop', 'sys.boot_completed', '--device', serial, '--format', 'json'],
      { allowFail: true }
    );
    booted = prop.ok && String(prop.data?.stdout ?? '').trim() === '1';
    if (!booted) ctx.sleep(3000);
  }
  if (!booted)
    throw new PicoError(
      EXIT.CLI_FAILED,
      'emulator-boot-timeout',
      `${avd} (${serial}) did not report sys.boot_completed=1 within ${bootTimeoutS} s. It is still running; check it with: yarn pico:emulator status --device ${serial}`,
      { serial, avd }
    );
  const target = requireTarget(ctx, serial, ['os6-emulator']);
  return { avd, serial, target, alreadyRunning: started.data.alreadyRunning === true };
}

export function stop(ctx, { avd, serial }) {
  const which = avd ? ['--avd', avd] : ['--adb-device', serial];
  const result = ctx.cli(['emulator', 'stop', ...which, '--yes', '--format', 'json'], {
    timeout: 3 * 60 * 1000,
  });
  return { stopped: avd ?? serial, results: result.data?.results ?? [] };
}

// Background, quality and input go through the running emulator's Host Test
// Server. A bundle without it answers with a typed error, which is exit 6.
function testServer(ctx, args, options) {
  const result = ctx.cli([...args, '--format', 'json'], { ...options, allowFail: true });
  if (result.ok || result.dry) return result;
  const code = result.errors[0]?.code;
  throw new PicoError(
    TEST_SERVER_ERRORS.includes(code) ? EXIT.UNSUPPORTED : EXIT.CLI_FAILED,
    TEST_SERVER_ERRORS.includes(code) ? 'emulator-test-server-unavailable' : 'cli-failed',
    `pico-cli ${args.join(' ')} failed: ${result.message}`,
    { cliErrors: result.errors }
  );
}

function config(ctx, args, [verb, key, value]) {
  if (!['get', 'set', 'reset'].includes(verb) || !['background', 'quality'].includes(key))
    throw usageError(
      'config takes: get background|quality, set background|quality VALUE, reset background'
    );
  const base = ['emulator', 'config', verb, key];
  if (verb === 'reset' && key !== 'background')
    throw usageError('Only the background resets. Restore quality with: config set quality medium');
  if (verb !== 'set') {
    const extra = key === 'quality' && args.avd ? ['--avd', avdName(args.avd)] : [];
    return testServer(ctx, [...base, ...extra]).data;
  }
  if (key === 'quality') {
    if (!['low', 'medium', 'high'].includes(value))
      throw usageError(`quality must be low, medium or high: ${value}`);
    // A quality change can restart the emulator, so the AVD is named explicitly.
    return testServer(ctx, [...base, value, '--avd', avdName(args.avd), '--yes'], {
      timeout: 5 * 60 * 1000,
    }).data;
  }
  if (!value || value.startsWith('-'))
    throw usageError('config set background needs a preset or a 2:1 image path');
  const file = /[\\/.]/.test(value) ? path.resolve(ctx.cwd, value) : null;
  if (file && !ctx.dryRun && !existsSync(file))
    throw usageError(`Background image not found: ${file}`);
  return testServer(ctx, [...base, file ?? value]).data;
}

function input(ctx, args, [verb, value]) {
  const base = ['emulator', 'input', verb];
  if (verb === 'status') return testServer(ctx, base).data;
  if (verb === 'mode') {
    if (!/^[a-z][a-z_]*$/.test(value ?? ''))
      throw usageError('input mode needs a mode, for example eye_hand or controller_right');
    return testServer(ctx, [...base, value]).data;
  }
  if (verb !== 'tap' && verb !== 'drag')
    throw usageError('input takes: status, mode MODE, tap, drag FILE');
  if (!['controller', 'eye_hand'].includes(args.source))
    throw usageError('--source must be controller or eye_hand');
  if (args.hand && !['left', 'right'].includes(args.hand))
    throw usageError('--hand must be left or right');
  const who = ['--source', args.source, ...(args.hand ? ['--hand', args.hand] : [])];
  if (verb === 'drag') {
    const file = value && path.resolve(ctx.cwd, value);
    if (!file || (!ctx.dryRun && !existsSync(file)))
      throw usageError('input drag needs a JSON path file: [{"x":0.5,"y":0.5,"atMs":0}, ...]');
    return testServer(ctx, [...base, file, ...who]).data;
  }
  if (args.x === undefined || args.y === undefined)
    throw usageError('input tap needs --x and --y, each from 0 to 1');
  const point = ['--x', String(fraction(args.x, '--x')), '--y', String(fraction(args.y, '--y'))];
  return testServer(ctx, [...base, ...who, ...point]).data;
}

export const emulator = {
  summary: 'PICO OS 6 emulator: list, status, start, stop, config, input, screenshot, logs',
  evidenceClass: () => EVIDENCE,
  positionals: true,
  options: {
    avd: { type: 'string' },
    device: { type: 'string' },
    'boot-timeout-s': { type: 'string' },
    source: { type: 'string' },
    hand: { type: 'string' },
    x: { type: 'string' },
    y: { type: 'string' },
    'launch-log': { type: 'boolean' },
    ...screenshot.options,
    ...logs.options,
  },
  usage: `  list                         Installed bundles and AVDs
  status --device SERIAL       Process and ADB state of one emulator
  start --avd NAME             Start an existing AVD and wait for sys.boot_completed
        --boot-timeout-s N     Boot budget in seconds, default 240
  stop --avd NAME | --device SERIAL
  config get background|quality --device SERIAL [--avd NAME]
  config set background PRESET|IMAGE --device SERIAL
  config set quality low|medium|high --device SERIAL --avd NAME   (may restart the emulator)
  config reset background --device SERIAL
  input status|mode MODE --device SERIAL
  input tap --device SERIAL --source controller|eye_hand [--hand left|right] --x 0..1 --y 0..1
  input drag FILE --device SERIAL --source controller|eye_hand [--hand left|right]
  screenshot --device SERIAL --out FILE.png   Same options as yarn pico:screenshot
  logs --device SERIAL                        Same options as yarn pico:logs
  logs --launch-log --avd NAME                The emulator's own launch log
Every target is named explicitly and must be an online OS 6 emulator. Nothing is
downloaded: a missing bundle or AVD exits 3 with the command that provides it.`,
  run(args, ctx) {
    const [action, ...rest] = args._;
    if (!ACTIONS.includes(action)) throw usageError(`emulator takes one of: ${ACTIONS.join(', ')}`);
    requireHost(ctx);
    const done = (summary, data) => ok(summary, { evidenceClass: EVIDENCE, ...data });
    const target = () => requireTarget(ctx, deviceSerial(args.device), ['os6-emulator']);

    if (action === 'list') {
      const { avds = [], bundles = [] } = inventory(ctx);
      return done([`${bundles.length} bundle(s) installed; AVDs: ${avds.join(', ') || 'none'}`], {
        avds,
        bundles,
      });
    }
    if (action === 'start') {
      const budget = integer(args['boot-timeout-s'], '--boot-timeout-s', {
        min: 30,
        max: 900,
        fallback: 240,
      });
      const result = start(ctx, avdName(args.avd), budget);
      if (result.dry) return done([], {});
      const how = result.alreadyRunning ? 'was already running' : 'started';
      return done(
        [`${result.avd} ${how} as ${result.serial} (${result.target.profile}, booted)`],
        result
      );
    }
    if (action === 'stop') {
      if (Boolean(args.avd) === Boolean(args.device))
        throw usageError('stop needs exactly one of --avd NAME or --device SERIAL');
      const which = args.avd ? { avd: avdName(args.avd) } : { serial: target().serial };
      const result = stop(ctx, which);
      return done([`stopped ${result.stopped}`], result);
    }
    if (action === 'logs' && args['launch-log']) {
      const log = ctx.cli(['emulator', 'log', avdName(args.avd), '--last', '--format', 'json']);
      return done([log.payload?.summary ?? `read the launch log of ${args.avd}`], {
        launchLog: log.data,
      });
    }
    const { serial, profile } = requireTarget(ctx, deviceSerial(args.device), ['os6-emulator'], {
      sole: action === 'config' || action === 'input',
    });
    if (action === 'status') {
      const status = ctx.cli(['emulator', 'status', '--adb-device', serial, '--format', 'json']);
      const data = {
        serial,
        profile,
        processRunning: status.data?.processRunning ?? null,
        adbOnline: status.data?.adbOnline ?? null,
      };
      const line = `${serial}: process ${data.processRunning ? 'running' : 'not running'}, adb ${data.adbOnline ? 'online' : 'offline'}`;
      return status.dry || data.adbOnline
        ? done([line], data)
        : { ...failed('emulator-offline', [line], { evidenceClass: EVIDENCE, ...data }) };
    }
    if (action === 'config' || action === 'input') {
      const data = (action === 'config' ? config : input)(ctx, args, rest);
      return done([`${action} ${rest.join(' ')} on ${serial}`], { serial, [action]: data ?? null });
    }
    const delegate = action === 'screenshot' ? screenshot : logs;
    const result = delegate.run(args, ctx);
    return { ...result, data: { evidenceClass: EVIDENCE, profile, ...result.data } };
  },
};
