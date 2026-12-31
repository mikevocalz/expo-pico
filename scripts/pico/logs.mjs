// `logs`: collect logcat through the CLI and find the errors that end an XR session.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { deviceSerial, failed, insideCwd, integer, ok, packageId, usageError } from './core.mjs';

// PICO OS forks every process through a zygote specialization that probes a
// platform library the ROM does not ship, e.g. on the OS 6 emulator:
// `W Zygote  : Unable to open libbeluga.so: dlopen failed: library ...`.
// It fires under the app's own pid for system_server and every app alike, so
// pid filtering cannot exclude it and it is not an app link failure. Real
// failures arrive as `UnsatisfiedLinkError` or an `E linker` line instead.
const ROM_ZYGOTE_PROBE = /\bZygote\s*:\s*Unable to open lib\S+\.so: dlopen failed/;

// One category per line: the first matching rule wins, in this order.
export const ERROR_RULES = [
  ['unsatisfied-link', /UnsatisfiedLinkError|dlopen failed/],
  [
    'openxr-loader',
    /libopenxr_loader|XR_ERROR_[A-Z_]+|xr(CreateInstance|GetSystem|CreateSession)\b.*(fail|error)|OpenXR.*(failed|unavailable|not found)/i,
  ],
  ['fatal-exception', /FATAL EXCEPTION/],
  [
    'native-crash',
    /Fatal signal \d+|\*\*\* \*\*\* \*\*\*|Tombstone written to|\bDEBUG\s*:\s*(backtrace:|signal \d+|Abort message)/,
  ],
  ['anr', /\bANR in\b|Application Not Responding/],
];

export function scanLines(lines) {
  const findings = new Map();
  for (const line of lines) {
    if (ROM_ZYGOTE_PROBE.test(line)) continue;
    const rule = ERROR_RULES.find(([, pattern]) => pattern.test(line));
    if (!rule) continue;
    const finding = findings.get(rule[0]) ?? { category: rule[0], count: 0, samples: [] };
    finding.count += 1;
    if (finding.samples.length < 3) finding.samples.push(line.trim());
    findings.set(rule[0], finding);
  }
  return [...findings.values()];
}

function report({ lines, findings, failOnError, source, out, notes = [] }) {
  if (out) {
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, `${lines.join('\n')}\n`);
  }
  const total = findings.reduce((sum, finding) => sum + finding.count, 0);
  const summary = [
    `${lines.length} lines from ${source}; ${total} error lines in ${findings.length} categories`,
    ...findings.map((f) => `${f.category} x${f.count}: ${f.samples[0]}`),
    ...notes,
    ...(out ? [`saved ${out}`] : []),
  ];
  const data = {
    source,
    lineCount: lines.length,
    errorCount: total,
    findings,
    notes,
    out: out ?? null,
  };
  return total > 0 && failOnError ? failed('errors-found', summary, data) : ok(summary, data);
}

// The crash buffer as it stands, for `scanDevice`'s `before`: it outlives
// installs, so a crash from an earlier build is still there hours later.
export function crashBuffer(ctx, serial, lines) {
  return (
    ctx.cli([
      'log',
      '--device',
      serial,
      '--buffer',
      'crash',
      '--lines',
      String(lines),
      '--format',
      'json',
    ]).data?.lines ?? []
  );
}

// `app logcat --package` filters to the running PID, so it has nothing to say
// once the app has died. The crash buffer is read as well, and kept when it
// names the package. Lines in `before`, read ahead of the install, are an
// earlier run's crashes and are left out.
export function scanDevice(ctx, { serial, app, lines, level, failOnError, out, before = [] }) {
  const size = ['--lines', String(lines), '--format', 'json'];
  const filter = level ? ['--level', level] : [];
  const notes = [];
  let collected = [];
  if (app) {
    const scoped = ctx.cli(
      ['app', 'logcat', '--device', serial, '--package', app, ...filter, ...size],
      {
        tolerate: ['PACKAGE_NOT_RUNNING'],
      }
    );
    if (scoped.ok) collected = scoped.data?.lines ?? [];
    else notes.push(`${app} is not running on ${serial}; only the crash buffer was read`);
    const earlier = new Set(before);
    const crash = crashBuffer(ctx, serial, lines).filter((line) => !earlier.has(line));
    if (crash.some((line) => line.includes(app))) collected = [...collected, ...crash];
  } else {
    collected = ctx.cli(['log', '--device', serial, ...filter, ...size]).data?.lines ?? [];
  }
  const findings = scanLines(collected);
  if (app && notes.length && failOnError && !ctx.dryRun)
    findings.push({ category: 'process-not-running', count: 1, samples: [notes[0]] });
  if (before.length > 0)
    notes.push(`left out ${before.length} crash-buffer lines from before this run`);
  return report({ lines: collected, findings, failOnError, source: serial, out, notes });
}

export const logs = {
  summary: 'Collect logcat, filter by package and level, and categorize crash signatures',
  options: {
    device: { type: 'string' },
    package: { type: 'string' },
    'all-packages': { type: 'boolean' },
    lines: { type: 'string' },
    level: { type: 'string' },
    'fail-on-error': { type: 'boolean' },
    out: { type: 'string' },
    'from-file': { type: 'string' },
  },
  usage: `  --device SERIAL    Required unless --from-file is given
  --package ID       Defaults to com.example.expopico
  --all-packages     Read the device-wide log instead of one package
  --lines N          Recent lines to read, default 1000
  --level L          Minimum level: V, D, I, W, E or F
  --fail-on-error    Exit 1 when any category has a match
  --out FILE         Save the collected lines (inside the working directory)
  --from-file FILE   Scan a saved logcat text file. Needs no device.
Categories: ${ERROR_RULES.map(([name]) => name).join(', ')}.`,
  run(args, ctx) {
    const failOnError = Boolean(args['fail-on-error']);
    const out = args.out && insideCwd(args.out, '--out', ctx.cwd);
    if (args['from-file']) {
      const lines = readFileSync(path.resolve(ctx.cwd, args['from-file']), 'utf8').split(/\r?\n/);
      return report({
        lines: lines.filter(Boolean),
        findings: scanLines(lines),
        failOnError,
        source: args['from-file'],
        out,
      });
    }
    if (args.level && !/^[VDIWEF]$/.test(args.level))
      throw usageError(`--level must be one of V, D, I, W, E, F: ${args.level}`);
    return scanDevice(ctx, {
      serial: deviceSerial(args.device),
      app: args['all-packages'] ? null : packageId(args.package),
      lines: integer(args.lines, '--lines', { min: 1, max: 100000, fallback: 1000 }),
      level: args.level,
      failOnError,
      out,
    });
  },
};
