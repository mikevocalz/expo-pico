// `env`: is this machine and this checkout ready to build for and talk to a PICO target?
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { PICO_CLI_PACKAGE } from '../pico-cli.mjs';
import { EXIT, ROOT, failed, ok } from './core.mjs';

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
// The framework line this repository targets. Bump with the Expo SDK upgrade.
const FRAMEWORK = { expo: /^[~^]?59\./, 'react-native': /^0\.89\./ };

// The example app holds the pins. Every workspace that installs the same
// framework package must name the same version, or two copies get resolved.
export function frameworkPins(root = ROOT) {
  const example = readJson(path.join(root, 'example/package.json')).dependencies;
  const pins = Object.fromEntries(
    ['expo', 'react-native', 'react'].map((dep) => [dep, example[dep]])
  );
  const problems = [];
  for (const [dep, expected] of Object.entries(FRAMEWORK))
    if (!expected.test(pins[dep] ?? ''))
      problems.push(`example pins ${dep}@${pins[dep]}, expected ${expected.source}`);
  for (const dir of readJson(path.join(root, 'package.json')).workspaces) {
    const manifest = readJson(path.join(root, dir, 'package.json'));
    for (const field of ['dependencies', 'devDependencies'])
      for (const [dep, pin] of Object.entries(pins)) {
        const found = manifest[field]?.[dep];
        if (found && found !== pin) problems.push(`${dir} ${field}.${dep} is ${found}, not ${pin}`);
      }
  }
  return { pins, problems };
}

const compareVersions = (a, b) => {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};

// Flattens doctor's nested check groups to the ones that did not pass.
function doctorReasons(payload) {
  const reasons = (payload?.errors ?? []).map((e) => ({
    id: e.code,
    status: 'error',
    summary: e.message,
  }));
  const walk = (checks) => {
    for (const check of checks ?? []) {
      if (check.checks) walk(check.checks);
      else if (check.status === 'warn')
        reasons.push({ id: check.id, status: 'warn', summary: check.summary });
    }
  };
  walk(payload?.data?.checks);
  return reasons;
}

export const env = {
  summary: 'Check Node, Java, the Android SDK, adb, the pinned PICO CLI, its doctor and repo pins',
  options: { 'allow-doctor-failure': { type: 'boolean' } },
  usage: `  --allow-doctor-failure  Report a failing \`pico-cli doctor\` as a warning. Doctor fails until
                          \`pico-cli setup\` has run for the user, which CI never does.`,
  run(args, ctx) {
    const checks = [];
    const add = (id, status, detail, extra) => checks.push({ id, status, detail, ...extra });
    const verdict = (pass) => (pass ? 'pass' : 'fail');

    const required = readJson(path.join(ROOT, 'package.json')).engines.node.replace(/^>=/, '');
    const node = process.versions.node;
    add(
      'node',
      verdict(compareVersions(node, required) >= 0),
      `Node ${node}; repo needs >=${required}`
    );

    const java = ctx.exec('java', ['-version'], { soft: true });
    const javaVersion = /version "(\d+)(?:\.(\d+))?/.exec(`${java.stderr}${java.stdout}`);
    const javaMajor =
      javaVersion && Number(javaVersion[1] === '1' ? javaVersion[2] : javaVersion[1]);
    add(
      'java',
      verdict(java.dry || javaMajor >= 17),
      javaMajor ? `Java ${javaMajor}; the Android build needs 17 or later` : 'java is not on PATH'
    );

    const sdk = ctx.env.ANDROID_HOME || ctx.env.ANDROID_SDK_ROOT;
    add(
      'android-sdk',
      verdict(Boolean(sdk) && existsSync(sdk)),
      sdk ? `ANDROID_HOME=${sdk}` : 'ANDROID_HOME and ANDROID_SDK_ROOT are unset'
    );
    const adb = ctx.exec('adb', ['version'], { soft: true });
    add(
      'adb',
      verdict(adb.dry || adb.status === 0),
      adb.status === 0 ? adb.stdout.split('\n')[0] : 'adb is not on PATH'
    );

    const pinned = PICO_CLI_PACKAGE.split('@').pop();
    const version = ctx.cli(['--version'], { json: false, allowFail: true });
    const resolved = /pico-cli\/(\S+)/.exec(version.stdout)?.[1];
    add(
      'pico-cli-pin',
      verdict(version.dry || resolved === pinned),
      resolved
        ? `${PICO_CLI_PACKAGE} resolves to pico-cli/${resolved}`
        : `${PICO_CLI_PACKAGE} did not run: ${version.message}`
    );

    const doctor = ctx.cli(['doctor', '--format', 'json'], { allowFail: true });
    const reasons = doctor.dry ? [] : doctorReasons(doctor.payload);
    add(
      'pico-cli-doctor',
      doctor.ok ? 'pass' : args['allow-doctor-failure'] ? 'warn' : 'fail',
      doctor.ok
        ? 'pico-cli doctor passed'
        : `pico-cli doctor exited ${doctor.status}: ${doctor.message}`,
      { reasons }
    );

    const framework = frameworkPins();
    add(
      'framework-pins',
      verdict(framework.problems.length === 0),
      framework.problems.join('; ') ||
        Object.entries(framework.pins)
          .map(([dep, pin]) => `${dep}@${pin}`)
          .join(', ')
    );
    // The Nitro peer and pin rules live in the existing test; run it, do not copy it.
    const nitro = ctx.exec(process.execPath, ['--test', 'scripts/nitro-peers.test.mjs'], {
      cwd: ROOT,
    });
    add(
      'nitro-pins',
      verdict(nitro.status === 0),
      nitro.status === 0
        ? 'scripts/nitro-peers.test.mjs passed'
        : 'scripts/nitro-peers.test.mjs failed'
    );

    const summary = checks.map((check) => `${check.status.padEnd(4)} ${check.id}: ${check.detail}`);
    const failing = checks.filter((check) => check.status === 'fail').map((check) => check.id);
    if (failing.length === 0) return ok(summary, { checks });
    const repoOnly = failing.every((id) => id.endsWith('-pins') && id !== 'pico-cli-pin');
    return failed(
      repoOnly ? 'repo-pins-inconsistent' : 'env-not-ready',
      summary,
      { checks },
      repoOnly ? EXIT.CHECK_FAILED : EXIT.ENV_NOT_READY
    );
  },
};
