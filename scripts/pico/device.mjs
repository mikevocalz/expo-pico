// Target selection plus the build, install, launch and run commands.
import { existsSync } from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_APK,
  EXIT,
  PicoError,
  ROOT,
  deviceSerial,
  failed,
  integer,
  ok,
  packageId,
  usageError,
} from './core.mjs';
import { apkXrMode } from './artifact.mjs';
import { crashBuffer, scanDevice } from './logs.mjs';

const XR_MODES = {
  'pico-os5': ['os5-hardware'],
  'pico-swan': ['os6-emulator', 'os6-hardware'],
};
const ROM_PROP = 'ro.build.display.id';

// PICO OS 5 hardware and the OS 6 (Swan) emulator are separate targets. The CLI
// says emulator or real device (it reads ro.boot.qemu); the ROM version comes
// from ro.build.display.id, the property the CLI itself reads as romVersion.
// Anything that does not match is `unknown`, and unknown targets are refused.
export function classify({ type, rom, model, product, device }) {
  const major = /^(\d+)\./.exec(rom ?? '')?.[1];
  if (type === 'emulator') {
    const pico = major === '6' || /spaceos|pico|swan/i.test([model, product, device].join(' '));
    return pico ? 'os6-emulator' : 'unknown';
  }
  if (type === 'real-device' && major === '5') return 'os5-hardware';
  if (type === 'real-device' && major === '6') return 'os6-hardware';
  return 'unknown';
}

export function describeTarget(ctx, entry) {
  const serial = entry.id;
  const info = ctx.cli(['device', 'info', '--device', serial, '--format', 'json']).data ?? {};
  const props = ctx.cli([
    'device',
    'props',
    '--device',
    serial,
    '--filter',
    ROM_PROP,
    '--format',
    'json',
  ]);
  const rom = props.data?.props?.find((prop) => prop.key === ROM_PROP)?.value ?? null;
  const target = {
    serial,
    state: entry.state,
    type: entry.type ?? 'unknown',
    model: info.model ?? null,
    product: info.product ?? null,
    device: info.device ?? null,
    androidVersion: info.androidVersion ?? null,
    sdk: info.sdk ? Number(info.sdk) : null,
    abi: info.abi ?? null,
    rom,
  };
  return { ...target, profile: classify(target) };
}

// Can this app run on this target? Emulator success is never hardware evidence,
// so the profile must match the XR mode the app was built for.
export function compatibility(target, { xrMode, minSdk }) {
  const wanted = XR_MODES[xrMode];
  const checks = [
    {
      id: 'os-profile',
      pass: wanted.includes(target.profile),
      detail: `target is ${target.profile} (ROM ${target.rom ?? 'unknown'}); xrMode ${xrMode} needs ${wanted.join(' or ')}`,
    },
    {
      id: 'abi',
      pass: target.abi === 'arm64-v8a',
      detail: `target ABI is ${target.abi ?? 'unknown'}; the pico flavor ships arm64-v8a only`,
    },
  ];
  if (minSdk !== undefined)
    checks.push({
      id: 'min-sdk',
      pass: target.sdk !== null && target.sdk >= minSdk,
      detail: `target API level is ${target.sdk ?? 'unknown'}; the app needs ${minSdk} or later`,
    });
  return checks;
}

const targetOptions = {
  device: { type: 'string' },
  'xr-mode': { type: 'string' },
  'min-sdk': { type: 'string' },
};
function targetArgs(args, ctx) {
  const xrMode = args['xr-mode'] ?? ctx.env.PICO_XR_MODE ?? 'pico-os5';
  if (!XR_MODES[xrMode])
    throw usageError(`--xr-mode must be one of ${Object.keys(XR_MODES).join(', ')}: ${xrMode}`);
  return { xrMode, minSdk: integer(args['min-sdk'], '--min-sdk', { min: 1, max: 99 }) };
}

function selectTarget(ctx, serial, entries) {
  const online = entries.filter((entry) => entry.state === 'device');
  if (serial) {
    const entry = online.find((candidate) => candidate.id === serial);
    if (entry) return entry;
    throw new PicoError(
      EXIT.DEVICE,
      'device-not-found',
      `--device ${serial} is not online. Online: ${online.map((e) => e.id).join(', ') || 'none'}`
    );
  }
  if (online.length === 1) return online[0];
  throw new PicoError(
    EXIT.DEVICE,
    online.length ? 'ambiguous-device' : 'no-device',
    online.length
      ? `${online.length} devices are online (${online.map((e) => e.id).join(', ')}). Pass --device SERIAL.`
      : 'No device is online. Connect a headset or start the emulator, then rerun.'
  );
}

export function checkTarget(ctx, serial, options) {
  const list = ctx.cli(['device', 'list', '--format', 'json']);
  if (list.dry) {
    describeTarget(ctx, { id: serial ?? '<serial>' });
    return { dry: true };
  }
  const target = describeTarget(ctx, selectTarget(ctx, serial, list.data?.devices ?? []));
  const checks = compatibility(target, options);
  return { target, checks, compatible: checks.every((check) => check.pass) };
}
export const checkLines = (checks) =>
  checks.map((check) => `${check.pass ? 'pass' : 'fail'} ${check.id}: ${check.detail}`);

export const devices = {
  summary: 'List targets, classify OS 5 hardware and OS 6 emulator, select one and check it',
  options: { ...targetOptions, select: { type: 'boolean' } },
  usage: `  --device SERIAL   Select this target and check it against the app
  --select          Select the only online target; fails with exit 4 on none or several
  --xr-mode MODE    pico-os5 (default, or $PICO_XR_MODE) or pico-swan
  --min-sdk N       Also require the target API level to be at least N`,
  run(args, ctx) {
    const serial = args.device && deviceSerial(args.device);
    const options = targetArgs(args, ctx);
    if (serial || args.select) {
      const result = checkTarget(ctx, serial, options);
      if (result.dry) return ok([], {});
      const { target, checks, compatible } = result;
      const summary = [`selected ${target.serial}: ${target.profile}`, ...checkLines(checks)];
      const data = { selected: target, compatibility: checks };
      return compatible ? ok(summary, data) : failed('incompatible-target', summary, data);
    }
    const list = ctx.cli(['device', 'list', '--format', 'json']);
    const entries = list.data?.devices ?? [];
    const targets = entries.map((entry) =>
      entry.state === 'device'
        ? describeTarget(ctx, entry)
        : { serial: entry.id, state: entry.state, profile: 'unknown' }
    );
    const summary = targets.length
      ? targets.map(
          (t) =>
            `${t.serial}: ${t.profile} (${t.state}, ${t.model ?? 'unknown model'}, ROM ${t.rom ?? 'unknown'})`
        )
      : ['no devices are connected'];
    return ok(summary, { targets });
  },
};

// Run a root package script through the yarn that started us, without a shell.
function yarn(ctx, script) {
  const entry = ctx.env.npm_execpath;
  const viaNode = entry && /yarn[^/\\]*\.c?js$/.test(entry);
  const result = ctx.exec(
    viaNode ? process.execPath : 'yarn',
    [...(viaNode ? [entry] : []), script],
    {
      cwd: ROOT,
      stream: true,
      timeout: 90 * 60 * 1000,
      label: 'yarn',
      display: [script],
    }
  );
  if (result.status !== 0)
    throw new PicoError(
      EXIT.CHECK_FAILED,
      'build-failed',
      `yarn ${script} exited ${result.status}`
    );
}

// The named serial must be online and of the wanted class. A headset passed to an
// emulator command, or the reverse, is refused before anything is sent to it.
// `sole` also refuses a second online emulator, for commands that reach the
// emulator through its one fixed host port instead of through a serial.
export function requireTarget(ctx, serial, wanted, { sole = false } = {}) {
  const list = ctx.cli(['device', 'list', '--format', 'json']);
  if (list.dry) return describeTarget(ctx, { id: serial });
  const entries = list.data?.devices ?? [];
  const target = describeTarget(ctx, selectTarget(ctx, serial, entries));
  const emulators = entries.filter((e) => e.state === 'device' && e.type === 'emulator');
  if (sole && emulators.length > 1)
    throw new PicoError(
      EXIT.DEVICE,
      'ambiguous-device',
      `${emulators.length} emulators are online (${emulators.map((e) => e.id).join(', ')}). This command reaches the emulator through one host port and cannot pick between them; stop all but ${serial}.`
    );
  if (!wanted.includes(target.profile))
    throw new PicoError(
      EXIT.DEVICE,
      'wrong-target-class',
      `${serial} is ${target.profile} (ROM ${target.rom ?? 'unknown'}); this command needs ${wanted.join(' or ')}`,
      { target }
    );
  return target;
}

const apkPath = (value) => path.resolve(ROOT, value ?? DEFAULT_APK);

// --xr-mode says which target class the run is for. It does not say what the
// APK is: that was fixed at prebuild, by PICO_XR_MODE. So read the mode out of
// the APK about to be installed and refuse one built for the other OS.
function checkApkXrMode(ctx, apk, xrMode) {
  if (!ctx.dryRun && !existsSync(apk))
    throw usageError(`APK not found: ${apk}. Build it with: yarn pico:build`);
  const built = apkXrMode(ctx, apk);
  if (ctx.dryRun) return ok([]);
  const name = path.basename(apk);
  if (built !== xrMode)
    return failed(
      'apk-xr-mode-mismatch',
      [
        `${name} was built for ${built ?? 'no XR mode (its manifest has no com.pico.xrMode)'}, and this run targets ${xrMode}. ` +
          `Rebuild it with: PICO_XR_MODE=${xrMode} yarn pico:build --prebuild`,
      ],
      { apk, built, expected: xrMode }
    );
  return ok([`${name} was built for ${built}`], { apk, built });
}

export const build = {
  summary: 'Build the pico flavor debug APK through the existing yarn scripts',
  options: { prebuild: { type: 'boolean' } },
  usage: `  --prebuild   Run \`yarn example:prebuild:android\` first (regenerates example/android)
Runs \`yarn example:assemble:pico\`, which also runs the 16 KB alignment check.`,
  run(args, ctx) {
    if (args.prebuild) yarn(ctx, 'example:prebuild:android');
    yarn(ctx, 'example:assemble:pico');
    const apk = apkPath();
    if (!ctx.dryRun && !existsSync(apk))
      return failed('apk-missing', [`the build finished but ${apk} does not exist`], { apk });
    return ok([`built ${apk}`], { apk });
  },
};

export const install = {
  summary: 'Install an APK on one target with `app install --replace`',
  options: { device: { type: 'string' }, apk: { type: 'string' } },
  usage: `  --device SERIAL   Required
  --apk PATH        Defaults to ${DEFAULT_APK}`,
  run(args, ctx) {
    const serial = deviceSerial(args.device);
    const apk = apkPath(args.apk);
    if (!apk.endsWith('.apk')) throw usageError(`--apk must be an APK: ${apk}`);
    if (!ctx.dryRun && !existsSync(apk))
      throw usageError(`APK not found: ${apk}. Build it with: yarn pico:build`);
    const result = ctx.cli(
      ['app', 'install', apk, '--device', serial, '--replace', '--format', 'json'],
      {
        timeout: 10 * 60 * 1000,
      }
    );
    if (!result.dry && result.data?.installed !== true)
      return failed('install-unconfirmed', ['the CLI did not report installed: true'], result.data);
    return ok([`installed ${path.basename(apk)} on ${serial}`], { serial, apk });
  },
};

export const launch = {
  summary: 'Launch the app and verify its process is running',
  options: {
    device: { type: 'string' },
    package: { type: 'string' },
    activity: { type: 'string' },
    'settle-ms': { type: 'string' },
  },
  usage: `  --device SERIAL   Required
  --package ID      Defaults to com.example.expopico
  --activity NAME   Optional activity, for example .MainActivity
  --settle-ms N     Wait before the process check, default 3000, so an app that dies at start is caught`,
  run(args, ctx) {
    const serial = deviceSerial(args.device);
    const app = packageId(args.package);
    if (args.activity && !/^[\w.$]+$/.test(args.activity))
      throw usageError(`Invalid --activity: ${args.activity}`);
    const settle = integer(args['settle-ms'], '--settle-ms', { max: 120000, fallback: 3000 });
    const activity = args.activity ? ['--activity', args.activity] : [];
    ctx.cli(['app', 'launch', app, '--device', serial, ...activity, '--format', 'json']);
    ctx.sleep(settle);
    const info = ctx.cli(['app', 'info', app, '--device', serial, '--format', 'json']);
    const data = {
      serial,
      package: app,
      running: info.data?.running ?? null,
      pid: info.data?.pid ?? null,
    };
    if (!info.dry && !(data.running === true && data.pid))
      return failed(
        'not-running',
        [
          `${app} has no process on ${serial} ${settle} ms after launch. Read the crash with: yarn pico:logs --device ${serial} --package ${app}`,
        ],
        data
      );
    return ok([`${app} is running on ${serial} (pid ${data.pid ?? 'n/a'})`], data);
  },
};

export const run = {
  summary:
    'Check the target, build, check the APK was built for that target, install, launch, verify the process and scan the logs',
  options: {
    ...targetOptions,
    ...launch.options,
    apk: { type: 'string' },
    prebuild: { type: 'boolean' },
    'skip-build': { type: 'boolean' },
  },
  usage: `  --device SERIAL   Required
  --skip-build      Install the existing APK
  --prebuild, --apk, --package, --activity, --settle-ms, --xr-mode, --min-sdk
                    Same meaning as in build, install, launch and devices
Steps: target, build, apk-xr-mode, install, launch, logs. apk-xr-mode reads com.pico.xrMode from
the APK's manifest and exits 1 with apk-xr-mode-mismatch when it is not --xr-mode, so an APK
built for one OS is never installed and reported as a run of the other. It needs aapt2.
Stops at the first failing step and reports which one.`,
  run(args, ctx) {
    const serial = deviceSerial(args.device);
    const steps = [];
    const step = (name, result) => {
      steps.push({ step: name, status: result.status, summary: result.summary });
      return result.exit === EXIT.OK;
    };
    const finish = (result) => ({
      ...result,
      summary: steps.flatMap((s) => s.summary.map((line) => `[${s.step}] ${line}`)),
      data: { steps },
    });
    const mode = targetArgs(args, ctx);
    const target = checkTarget(ctx, serial, mode);
    if (!target.dry && !target.compatible)
      return finish(
        step('target', failed('incompatible-target', checkLines(target.checks))) ||
          failed('incompatible-target')
      );
    if (!target.dry) step('target', ok([`${serial} is ${target.target.profile}`]));
    let before = [];
    const sequence = [
      ...(args['skip-build'] ? [] : [['build', () => build.run(args, ctx)]]),
      ['apk-xr-mode', () => checkApkXrMode(ctx, apkPath(args.apk), mode.xrMode)],
      [
        'install',
        () => {
          // Read before the install, so this run answers only for its own crashes.
          if (!target.dry) before = crashBuffer(ctx, serial, 1000);
          return install.run(args, ctx);
        },
      ],
      ['launch', () => launch.run(args, ctx)],
      [
        'logs',
        () =>
          scanDevice(ctx, {
            serial,
            app: packageId(args.package),
            lines: 1000,
            failOnError: true,
            before,
          }),
      ],
    ];
    for (const [name, action] of sequence) {
      const result = action();
      if (!step(name, result)) return finish(result);
    }
    return finish(ok());
  },
};
