// `acceptance`: one end-to-end pass on one target, written to one JSON report.
// --target emulator starts an OS 6 emulator AVD first and stops it afterwards;
// --target device runs on a headset that is already connected. The two never
// stand in for each other: the report says which class of evidence it is.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  EXIT,
  PicoError,
  ROOT,
  deviceSerial,
  failed,
  insideCwd,
  integer,
  ok,
  packageId,
  usageError,
} from './core.mjs';
import { requireTarget, run } from './device.mjs';
import { requireHost, start, stop } from './emulator.mjs';
import { env } from './env.mjs';
import { screenshot } from './image.mjs';
import { interact } from './interact.mjs';

const TARGETS = {
  emulator: { evidenceClass: 'emulator', profiles: ['os6-emulator'], xrMode: 'pico-swan' },
  device: {
    evidenceClass: 'hardware',
    profiles: ['os5-hardware', 'os6-hardware'],
    xrMode: 'pico-os5',
  },
};
const DEFAULT_SCRIPT = path.join(ROOT, 'scripts/pico/acceptance-interact.json');
const targetOf = (argv) => argv[argv.indexOf('--target') + 1];

export const acceptance = {
  summary: 'End-to-end acceptance on the OS 6 emulator or on a PICO headset, with one JSON report',
  evidenceClass: (argv) => TARGETS[targetOf(argv)]?.evidenceClass,
  options: {
    ...run.options,
    target: { type: 'string' },
    avd: { type: 'string' },
    'boot-timeout-s': { type: 'string' },
    'keep-running': { type: 'boolean' },
    script: { type: 'string' },
    'skip-interact': { type: 'boolean' },
    out: { type: 'string' },
  },
  usage: `  --target emulator --avd NAME    Start the AVD, run, then stop it (yarn pico:acceptance:emulator)
  --target device --device SERIAL Run on a connected headset (yarn pico:acceptance:device)
  --boot-timeout-s N   Emulator boot budget, default 240
  --keep-running       Leave the emulator running afterwards
  --script FILE        Interaction script, default scripts/pico/acceptance-interact.json
  --skip-interact      Skip the interaction step
  --out DIR            Report directory, default artifacts/pico-acceptance
  --skip-build, --prebuild, --apk, --package, --activity, --settle-ms, --xr-mode, --min-sdk
                       Same meaning as in yarn pico:run. --xr-mode defaults to pico-swan on the
                       emulator and pico-os5 on a device.
Steps in the report: env, emulator-start (emulator only), target, run, screenshot, interact,
emulator-stop. run is yarn pico:run; its own steps (target, build, apk-xr-mode, install, launch,
logs) are in that step's data.steps. The first failing step ends the run with that step's exit code; the
emulator this run started is stopped either way. A ROM without the accessibility backend
skips interact and says so. Exit 3 when the emulator or the AVD is not installed.`,
  run(args, ctx) {
    const kind = TARGETS[args.target];
    if (!kind) throw usageError('--target must be emulator or device');
    const emulated = args.target === 'emulator';
    if (emulated && args.device) throw usageError('--target emulator takes --avd, not --device');
    if (!emulated && args.avd) throw usageError('--target device takes --device, not --avd');
    if (emulated && !args.avd)
      throw usageError('--avd NAME is required. List AVDs with: yarn pico:emulator list');
    let serial = emulated ? null : deviceSerial(args.device);
    const app = packageId(args.package);
    const outDir = insideCwd(args.out ?? 'artifacts/pico-acceptance', '--out', ctx.cwd);
    const budget = integer(args['boot-timeout-s'], '--boot-timeout-s', {
      min: 30,
      max: 900,
      fallback: 240,
    });
    if (emulated) requireHost(ctx);
    if (!ctx.dryRun) mkdirSync(outDir, { recursive: true });

    const steps = [];
    const record = (step, result) => {
      steps.push({
        step,
        status: result.status,
        exitCode: result.exit,
        summary: result.summary ?? [],
        data: result.data ?? null,
      });
      return result.exit === EXIT.OK;
    };
    // A typed error ends the step, not the report.
    const attempt = (step, action) => {
      try {
        return record(step, action());
      } catch (error) {
        if (!(error instanceof PicoError)) throw error;
        return record(step, {
          exit: error.exit,
          status: error.code,
          summary: [error.message],
          data: error.details,
        });
      }
    };
    let started = null;
    const sequence = [
      ['env', () => env.run({ 'allow-doctor-failure': true }, ctx)],
      ...(emulated
        ? [
            [
              'emulator-start',
              () => {
                started = start(ctx, args.avd, budget);
                serial = started.serial ?? 'EMULATOR_SERIAL';
                return ok([`${args.avd} is ${serial}`], started);
              },
            ],
          ]
        : []),
      [
        'target',
        () => {
          const target = requireTarget(ctx, serial, kind.profiles);
          return ok([`${serial} is ${target.profile}`], target);
        },
      ],
      [
        'run',
        () => run.run({ ...args, device: serial, 'xr-mode': args['xr-mode'] ?? kind.xrMode }, ctx),
      ],
      [
        'screenshot',
        () =>
          screenshot.run(
            {
              device: serial,
              // A headset captures through its App Function, which writes JPEG only.
              out: path.join(
                outDir,
                `${args.target}-launch.${args.target === 'device' ? 'jpg' : 'png'}`
              ),
              replace: true,
            },
            ctx
          ),
      ],
      ...(args['skip-interact']
        ? []
        : [
            [
              'interact',
              () => {
                try {
                  const result = interact.run(
                    {
                      device: serial,
                      package: app,
                      script: args.script ?? DEFAULT_SCRIPT,
                      out: path.join(outDir, 'interact'),
                    },
                    ctx
                  );
                  if (result.exit !== EXIT.OK) return result;
                  // The interaction must not have killed the app.
                  const info = ctx.cli([
                    'app',
                    'info',
                    app,
                    '--device',
                    serial,
                    '--format',
                    'json',
                  ]);
                  return info.dry || info.data?.running === true
                    ? result
                    : failed(
                        'not-running',
                        [`${app} has no process on ${serial} after the interaction`],
                        result.data
                      );
                } catch (error) {
                  if (!(error instanceof PicoError) || error.code !== 'unsupported-on-this-rom')
                    throw error;
                  return {
                    exit: EXIT.OK,
                    status: 'skipped',
                    summary: [`skipped: ${error.message}`],
                  };
                }
              },
            ],
          ]),
    ];
    let failure = null;
    try {
      for (const [name, action] of sequence)
        if (!attempt(name, action)) {
          failure = steps.at(-1);
          break;
        }
    } finally {
      // Only the emulator this run started is stopped. One that was already up stays up.
      if (started && !started.alreadyRunning && !args['keep-running'])
        attempt('emulator-stop', () => {
          const result = stop(ctx, { avd: args.avd });
          return ok([`stopped ${result.stopped}`], result);
        });
      else if (ctx.dryRun && emulated && !args['keep-running']) stop(ctx, { avd: args.avd });
    }
    if (ctx.dryRun) return ok([], {});
    const report = {
      schema: 'expo-pico/pico-acceptance@1',
      evidenceClass: kind.evidenceClass,
      target: args.target,
      serial,
      avd: args.avd ?? null,
      package: app,
      passed: !failure,
      failedStep: failure?.step ?? null,
      steps,
    };
    const file = path.join(outDir, `${args.target}-report.json`);
    writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
    const summary = [
      ...steps.map(
        (s) => `[${s.step}] ${s.status}${s.summary.length ? `: ${s.summary.at(-1)}` : ''}`
      ),
      `report: ${file} (evidenceClass ${kind.evidenceClass})`,
    ];
    const data = { ...report, report: file };
    return failure ? failed(failure.status, summary, data, failure.exitCode) : ok(summary, data);
  },
};
