// Unit tests for perf, accessibility and interact. Same rules as
// automation.test.mjs: nothing starts the PICO CLI, and "mocked device" tests
// say nothing about a headset or the emulator.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { EXIT, ROOT } from './core.mjs';
import { auditControls, validateScript } from './interact.mjs';
import { execute } from './main.mjs';
import { compareMetrics, flattenMetrics } from './perf.mjs';
import { SERIAL, mocked, recorded, runner, tmp } from './test-helpers.mjs';

test('perf flattens analysis rows and flags regressions by direction', () => {
  const metrics = flattenMetrics({
    frameDurationStatistic: [{ name: 'app', avg_ms: 9.5, fps: 88 }],
    frameBucketDistribution: [{ bucket: '>22ms', count: 3 }],
  });
  assert.deepEqual(metrics, {
    'frameDurationStatistic[app].avg_ms': 9.5,
    'frameDurationStatistic[app].fps': 88,
    'frameBucketDistribution[>22ms].count': 3,
  });
  const slower = {
    ...metrics,
    'frameDurationStatistic[app].avg_ms': 12,
    'frameDurationStatistic[app].fps': 70,
  };
  const { regressions } = compareMetrics(metrics, slower, 10);
  assert.deepEqual(regressions.map((r) => r.name).sort(), [
    'frameDurationStatistic[app].avg_ms',
    'frameDurationStatistic[app].fps',
  ]);
  // Faster is not a regression.
  assert.deepEqual(compareMetrics(slower, metrics, 10).regressions, []);
});

test('perf knows the direction of every metric a PICO 4 Ultra trace returned', () => {
  const { metrics } = JSON.parse(
    readFileSync(path.join(ROOT, 'scripts/pico/fixtures/perf-metrics-os5.json'), 'utf8')
  );
  // Every metric worse by half: each one must be a regression, none of unknown direction.
  const worse = Object.fromEntries(
    Object.entries(metrics).map(([name, value]) => {
      const higherIsBetter = /frame_count$|\.cnt$/.test(name);
      return [name, higherIsBetter ? value / 2 : value * 1.5];
    })
  );
  const { regressions, changed } = compareMetrics(metrics, worse, 10);
  assert.deepEqual(changed, []);
  assert.deepEqual(regressions.map((r) => r.name).sort(), Object.keys(metrics).sort());
  // And the same change the other way is an improvement, not a regression.
  assert.deepEqual(compareMetrics(worse, metrics, 10).regressions, []);
});

test('perf compares saved metrics with a baseline without a device', (t) => {
  const dir = tmp(t);
  const write = (name, metrics) => {
    writeFileSync(path.join(dir, name), JSON.stringify({ metrics }));
    return path.join(dir, name);
  };
  const baseline = write('baseline.json', { 'frame[app].avg_ms': 10, 'frame[app].fps': 90 });
  const worse = write('worse.json', { 'frame[app].avg_ms': 14, 'frame[app].fps': 89 });
  const boom = () => assert.fail('no process');
  const saved = path.join(dir, 'saved.json');
  const first = execute(['perf', '--metrics', baseline, '--save-baseline', saved], {
    run: boom,
    cwd: ROOT,
  });
  assert.equal(first.exitCode, EXIT.OK);
  assert.deepEqual(JSON.parse(readFileSync(saved, 'utf8')).metrics, {
    'frame[app].avg_ms': 10,
    'frame[app].fps': 90,
  });
  const regressed = execute(['perf', '--metrics', worse, '--baseline', saved, '--json'], {
    run: boom,
    cwd: ROOT,
  });
  assert.equal(regressed.exitCode, EXIT.CHECK_FAILED);
  assert.equal(regressed.result.data.regressions[0].changePct, 40);
  assert.equal(
    execute(['perf', '--metrics', worse, '--baseline', saved, '--max-regression-pct', '50'], {
      run: boom,
      cwd: ROOT,
    }).exitCode,
    EXIT.OK
  );
});

test('perf stops with exit 3 when the recorded doctor says trace_processor_shell is missing', () => {
  const { run, seen } = runner({ 'perf doctor check': recorded.perfDoctorTpsMissing });
  const { exitCode, result } = execute(['perf', '--device', SERIAL], { run });
  assert.equal(exitCode, EXIT.ENV_NOT_READY);
  assert.equal(result.status, 'perf-tools-missing');
  assert.equal(seen.length, 1);
});

test('mocked device: accessibility flags the unlabeled control in an interact query payload', () => {
  const { run, seen } = runner({ 'interact query': mocked.interactQuery });
  const { exitCode, result } = execute(['accessibility', '--device', SERIAL, '--json'], { run });
  assert.equal(exitCode, EXIT.CHECK_FAILED);
  assert.deepEqual(result.data.findings, [
    {
      rule: 'unlabeled-interactive',
      count: 1,
      nodes: [{ node: 'n_cccccccccccccccccccccccc', role: 'Button' }],
    },
  ]);
  assert.deepEqual(seen[0], [
    'interact',
    'query',
    '--package',
    'com.example.expopico',
    '--device',
    SERIAL,
    '--format',
    'json',
  ]);
  assert.deepEqual(
    auditControls({ controls: [], content: [] }).findings[0].rule,
    'no-accessible-controls'
  );
});

test('Spatial-only accessibility modes return unsupported-for-expo-viro', () => {
  for (const mode of ['contract', 'scene']) {
    const { exitCode, result } = execute(['accessibility', '--device', SERIAL, '--mode', mode], {
      run: () => assert.fail('no call'),
    });
    assert.equal(exitCode, EXIT.UNSUPPORTED);
    assert.equal(result.error.code, 'unsupported-for-expo-viro');
    assert.equal(result.error.details.profile, 'native-spatial-sdk');
  }
});

test('interact scripts are validated before any step runs', () => {
  for (const steps of [
    [],
    [{ tap: {} }],
    [{ wait: -1 }],
    [{ tap: { text: 'a' }, wait: 1 }],
    [{ swipe: 1 }],
    [{ screenshot: '../x.png' }],
    [{ assertText: '--flag' }],
  ])
    assert.throws(() => validateScript({ steps }), /steps/, JSON.stringify(steps));
});

test('mocked device: interact runs tap, type and assertText through interact act and query', (t) => {
  const dir = tmp(t);
  const script = path.join(dir, 'flow.json');
  writeFileSync(
    script,
    JSON.stringify({
      steps: [
        { tap: { text: 'Enter scene', role: 'Button' } },
        { type: { text: 'Room code', value: 'abc' } },
        { wait: 0 },
        { assertText: 'Enter scene' },
      ],
    })
  );
  const acted = {
    tool_name: 'interact.act',
    tool_status: 'SUCCESS',
    summary: 'ok',
    data: {},
    errors: [],
  };
  const { run, seen } = runner({ 'interact act': acted, 'interact query': mocked.interactQuery });
  const passed = execute(['interact', '--device', SERIAL, '--script', script], { run, cwd: ROOT });
  assert.equal(passed.exitCode, EXIT.OK, JSON.stringify(passed.result.error));
  assert.deepEqual(seen[0], [
    'interact',
    'act',
    '--package',
    'com.example.expopico',
    '--device',
    SERIAL,
    '--text',
    'Enter scene',
    '--role',
    'Button',
    '--action',
    'click',
    '--format',
    'json',
  ]);
  assert.deepEqual(seen[1].slice(8), [
    '--action',
    'set_text',
    '--arguments',
    '{"ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE":"abc"}',
    '--format',
    'json',
  ]);

  const empty = structuredClone(mocked.interactQuery);
  Object.assign(empty.data, { total: 0, controls: [] });
  const missing = runner({ 'interact act': acted, 'interact query': empty });
  const failedRun = execute(['interact', '--device', SERIAL, '--script', script], {
    run: missing.run,
    cwd: ROOT,
  });
  assert.equal(failedRun.exitCode, EXIT.CHECK_FAILED);
  assert.equal(failedRun.result.status, 'assertion-failed');
});
