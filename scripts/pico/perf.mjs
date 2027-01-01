// `perf`: record a Perfetto trace through the CLI, read its frame analysis, and
// compare the numbers with a stored baseline.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PICO_CLI_PACKAGE } from '../pico-cli.mjs';
import {
  EXIT,
  PicoError,
  deviceSerial,
  failed,
  insideCwd,
  integer,
  ok,
  packageId,
  usageError,
} from './core.mjs';

const JSON_FLAG = ['--format', 'json'];
// Direction is read from the metric name. Names the layer cannot place are
// reported as changed and only fail under --strict.
// Checked first. The names PICO CLI 1.0.1's frame.appOverview returned on a PICO 4 Ultra
// (December 31, 2026) include frameDurationStatistic[0].frame_count, where "Duration" would match
// the lower-is-better pattern, and frameBucketDistribution[<11ms].cnt, the frames inside budget.
const HIGHER_IS_BETTER = /fps|smooth|rate$|frame_count$|\[<\d+(?:\.\d+)?ms\]\.cnt$/i;
const LOWER_IS_BETTER =
  /jank|slow|dur|time|_ms|ms$|latency|drop|miss|max|avg|mean|p\d\d|count|percent|ratio/i;

// Turns the CLI's analysis rows into `name: number` pairs. Rows are labelled by
// their first string column when they have one, else by position.
export function flattenMetrics(value, prefix = '', out = {}) {
  if (typeof value === 'number' && Number.isFinite(value)) out[prefix] = value;
  else if (Array.isArray(value))
    value.forEach((row, index) => {
      const label =
        row && typeof row === 'object' && Object.values(row).find((v) => typeof v === 'string');
      flattenMetrics(row, `${prefix}[${label || index}]`, out);
    });
  else if (value && typeof value === 'object')
    for (const [key, child] of Object.entries(value))
      flattenMetrics(child, prefix ? `${prefix}.${key}` : key, out);
  return out;
}

export function compareMetrics(baseline, current, maxRegressionPct) {
  const regressions = [];
  const changed = [];
  for (const [name, before] of Object.entries(baseline)) {
    const after = current[name];
    if (typeof after !== 'number') {
      changed.push({ name, before, after: null, note: 'missing from the current run' });
      continue;
    }
    const pct =
      before === 0 ? (after === 0 ? 0 : Infinity) : ((after - before) / Math.abs(before)) * 100;
    if (Math.abs(pct) <= maxRegressionPct) continue;
    const entry = {
      name,
      before,
      after,
      changePct: Number.isFinite(pct) ? Number(pct.toFixed(2)) : null,
    };
    const higher = HIGHER_IS_BETTER.test(name);
    if (!higher && !LOWER_IS_BETTER.test(name))
      changed.push({ ...entry, note: 'direction unknown' });
    else if (higher ? pct < 0 : pct > 0) regressions.push(entry);
  }
  return { regressions, changed };
}

function findKey(value, key) {
  if (!value || typeof value !== 'object') return undefined;
  if (typeof value[key] === 'string') return value[key];
  for (const child of Object.values(value)) {
    const found = findKey(child, key);
    if (found) return found;
  }
  return undefined;
}

// record -> (daemon) -> load -> analysis -> close. The daemon and the session
// are stopped again only when this run started them.
function collect(ctx, { serial, app, duration, fps, outDir }) {
  const tools = ctx.cli(['perf', 'doctor', 'check', '--tool', 'tps', ...JSON_FLAG], {
    allowFail: true,
  });
  if (!tools.ok)
    throw new PicoError(
      EXIT.ENV_NOT_READY,
      'perf-tools-missing',
      `trace_processor_shell is not installed (${tools.message}). Install it once with: npx --yes ${PICO_CLI_PACKAGE} perf doctor install --tool tps`
    );
  const trace = path.join(outDir, 'trace.perfetto-trace');
  if (!ctx.dryRun) mkdirSync(outDir, { recursive: true });
  ctx.cli(
    [
      'perf',
      'trace',
      'record',
      '--device',
      serial,
      '--package',
      app,
      '--duration',
      String(duration),
      '--output',
      trace,
      ...JSON_FLAG,
    ],
    { timeout: (duration + 180) * 1000 }
  );
  if (!ctx.dryRun && !existsSync(trace))
    throw new PicoError(
      EXIT.CLI_FAILED,
      'trace-missing',
      `perf trace record reported success but ${trace} does not exist`
    );
  const daemon = ctx.cli(['perf', 'daemon', 'status', ...JSON_FLAG]);
  const startedDaemon = ctx.dryRun || daemon.data?.running !== true;
  if (startedDaemon) ctx.cli(['perf', 'daemon', 'start', ...JSON_FLAG]);
  let session;
  try {
    const loaded = ctx.cli(
      ['perf', 'trace', 'load', trace, '--spatial-diagnose', 'false', ...JSON_FLAG],
      {
        timeout: 5 * 60 * 1000,
      }
    );
    session = ctx.dryRun ? '<session-id>' : findKey(loaded.data, 'sessionId');
    if (!session)
      throw new PicoError(EXIT.CLI_FAILED, 'no-session', 'perf trace load returned no sessionId');
    const analysis = ctx.cli(
      [
        'perf',
        'trace',
        'analysis',
        'frame.appOverview',
        '--session',
        session,
        '--package',
        app,
        '--fps',
        String(fps),
        ...JSON_FLAG,
      ],
      { timeout: 5 * 60 * 1000 }
    );
    const overview = analysis.data?.overview ?? {};
    const { frameJankTimeline = [], ...tables } = overview;
    return {
      trace,
      metrics: { ...flattenMetrics(tables), 'frameJankTimeline.count': frameJankTimeline.length },
    };
  } finally {
    if (session) ctx.cli(['perf', 'session', 'close', session, ...JSON_FLAG], { allowFail: true });
    if (startedDaemon) ctx.cli(['perf', 'daemon', 'stop', ...JSON_FLAG], { allowFail: true });
  }
}

const readMetrics = (file, flag) => {
  if (!existsSync(file)) throw usageError(`${flag} not found: ${file}`);
  const parsed = JSON.parse(readFileSync(file, 'utf8'));
  if (!parsed.metrics || typeof parsed.metrics !== 'object')
    throw usageError(`${flag} has no "metrics" object: ${file}`);
  return parsed;
};

export const perf = {
  summary: 'Record a trace, summarize frame metrics, store a baseline and detect regressions',
  options: {
    device: { type: 'string' },
    package: { type: 'string' },
    duration: { type: 'string' },
    fps: { type: 'string' },
    out: { type: 'string' },
    metrics: { type: 'string' },
    baseline: { type: 'string' },
    'save-baseline': { type: 'string' },
    'max-regression-pct': { type: 'string' },
    strict: { type: 'boolean' },
  },
  usage: `  --device SERIAL          Required to record
  --package ID             Defaults to com.example.expopico
  --duration SECONDS       Trace length, default 30
  --fps N                  Frame budget for the CLI's analysis, default 90
  --out DIR                Where trace.perfetto-trace and perf-metrics.json go, default artifacts/pico-perf
  --metrics FILE           Skip recording and use a saved perf-metrics.json. Needs no device.
  --baseline FILE          Compare with this baseline; exit 1 on a regression
  --save-baseline FILE     Write this run's metrics as a baseline
  --max-regression-pct N   Allowed change in the worse direction, default 10
  --strict                 Also fail on metrics that changed in an unknown direction or went missing`,
  run(args, ctx) {
    const limit = integer(args['max-regression-pct'], '--max-regression-pct', {
      max: 1000,
      fallback: 10,
    });
    const baselineFile = args.baseline && path.resolve(ctx.cwd, args.baseline);
    const saveFile =
      args['save-baseline'] && insideCwd(args['save-baseline'], '--save-baseline', ctx.cwd);
    let run;
    if (args.metrics) run = readMetrics(path.resolve(ctx.cwd, args.metrics), '--metrics');
    else {
      const serial = deviceSerial(args.device);
      const app = packageId(args.package);
      const duration = integer(args.duration, '--duration', { min: 1, max: 600, fallback: 30 });
      const fps = integer(args.fps, '--fps', { min: 1, max: 240, fallback: 90 });
      const outDir = insideCwd(args.out ?? 'artifacts/pico-perf', '--out', ctx.cwd);
      const collected = collect(ctx, { serial, app, duration, fps, outDir });
      if (ctx.dryRun) return ok([], {});
      run = {
        schema: 'expo-pico/perf-metrics@1',
        cli: PICO_CLI_PACKAGE,
        device: serial,
        package: app,
        durationSeconds: duration,
        frameBudgetFps: fps,
        trace: collected.trace,
        metrics: collected.metrics,
      };
      writeFileSync(path.join(outDir, 'perf-metrics.json'), `${JSON.stringify(run, null, 2)}\n`);
    }
    const names = Object.keys(run.metrics);
    const summary = [`${names.length} metrics from ${run.device ?? args.metrics}`];
    if (names.length === 0)
      return failed(
        'no-metrics',
        ['the CLI analysis returned no numeric metrics; the app may not have rendered frames'],
        run
      );
    if (saveFile) {
      mkdirSync(path.dirname(saveFile), { recursive: true });
      writeFileSync(saveFile, `${JSON.stringify(run, null, 2)}\n`);
      summary.push(`saved baseline ${saveFile}`);
    }
    if (!baselineFile) return ok(summary, { run });
    const comparison = compareMetrics(
      readMetrics(baselineFile, '--baseline').metrics,
      run.metrics,
      limit
    );
    const describe = (m) =>
      `${m.name}: ${m.before} -> ${m.after}${m.changePct === undefined ? '' : ` (${m.changePct ?? 'n/a'}%)`}${m.note ? `, ${m.note}` : ''}`;
    summary.push(
      `${comparison.regressions.length} regressions beyond ${limit}%, ${comparison.changed.length} other changes`,
      ...comparison.regressions.map((m) => `regression ${describe(m)}`),
      ...comparison.changed.map((m) => `changed ${describe(m)}`)
    );
    const data = { run, baseline: baselineFile, maxRegressionPct: limit, ...comparison };
    const bad = comparison.regressions.length > 0 || (args.strict && comparison.changed.length > 0);
    return bad ? failed('regression', summary, data) : ok(summary, data);
  },
};
