#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PICO_CLI_PACKAGE = '@picoxr/pico-cli@1.0.1';
const usage = `Usage: node scripts/pico-cli.mjs <doctor|devices|install|launch|capture> [options]
  --device SERIAL    Required for install, launch, capture
  --apk PATH         Required for install (build assemblePicoDebug first)
  --package ID       Required for launch/capture; launch the panel to create Viro's scene intent
  --out DIRECTORY    Required for capture; saves device info, package logcat, screenshot
  --dry-run          Print commands without invoking PICO CLI
Commands use the pinned PICO CLI 1.0.1 through npx. No setup or native scaffolding is run.`;

export function plan(argv) {
  const [command, ...args] = argv;
  if (!command || command === '--help') return { help: true };
  const values = {};
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (key === '--dry-run') {
      values.dryRun = true;
      continue;
    }
    if (
      !['--device', '--apk', '--package', '--out'].includes(key) ||
      !args[i + 1] ||
      args[i + 1].startsWith('--')
    ) {
      throw new Error(`Invalid option: ${key}\n${usage}`);
    }
    if (values[key] !== undefined) throw new Error(`Duplicate option: ${key}`);
    values[key] = args[++i];
  }
  const requireValue = (key) => {
    if (!values[key]?.trim()) throw new Error(`${command} requires ${key}`);
    return values[key];
  };
  // PICO CLI parses with cac, which reads `--device -e` as `{device: true,
  // e: true}`. Only the ADB serial charset is safe, and never with a leading dash.
  const requireDevice = () => {
    const device = requireValue('--device');
    if (!/^[A-Za-z0-9._:][A-Za-z0-9._:-]*$/.test(device))
      throw new Error(`--device must be an ADB serial: ${device}`);
    return device;
  };
  // A relative traversal or an absolute elsewhere would have mkdirSync create,
  // and writeFileSync fill, a directory outside the project.
  const requireDirectory = (key) => {
    const directory = path.resolve(requireValue(key));
    const relative = path.relative(process.cwd(), directory);
    if (relative.startsWith('..') || path.isAbsolute(relative))
      throw new Error(`${key} must stay inside ${process.cwd()}: ${directory}`);
    return directory;
  };
  const jobs = [];
  if (command === 'doctor') jobs.push({ args: ['doctor', '--format', 'json'], json: true });
  else if (command === 'devices')
    jobs.push({ args: ['device', 'list', '--format', 'json'], json: true });
  else {
    if (!['install', 'launch', 'capture'].includes(command))
      throw new Error(`Unknown command: ${command}`);
    const device = requireDevice();
    if (command === 'install') {
      const apk = path.resolve(requireValue('--apk'));
      if (!apk.endsWith('.apk')) throw new Error('--apk must be an APK');
      if (!values.dryRun && !existsSync(apk)) throw new Error(`APK not found: ${apk}`);
      jobs.push({ args: ['app', 'install', apk, '--device', device, '--replace'] });
    } else {
      const app = requireValue('--package');
      if (!/^[A-Za-z_]\w*(\.[A-Za-z_]\w*)+$/.test(app))
        throw new Error('Invalid Android package ID');
      if (command === 'launch') jobs.push({ args: ['app', 'launch', app, '--device', device] });
      else {
        const out = requireDirectory('--out');
        jobs.push({
          args: ['device', 'info', '--device', device, '--format', 'json'],
          json: true,
          file: path.join(out, 'device.json'),
        });
        jobs.push({
          args: [
            'app',
            'logcat',
            '--device',
            device,
            '--package',
            app,
            '--lines',
            '1000',
            '--format',
            'json',
          ],
          json: true,
          file: path.join(out, 'logcat.json'),
        });
        jobs.push({
          args: [
            'capture',
            'screenshot',
            '--device',
            device,
            '--out',
            path.join(out, 'screenshot.png'),
          ],
          directory: out,
        });
      }
    }
  }
  return { jobs, dryRun: Boolean(values.dryRun) };
}

// PICO CLI 1.0.0 doctor exits 3 with tool_status=FAILED JSON on stdout; 0.6.0 exited zero
// with the same payload. Either signal is a failure, and the payload says why.
export function validateResult(result, expectsJson) {
  if (result.error) throw result.error;
  let payload;
  if (expectsJson) {
    try {
      payload = JSON.parse(result.stdout);
    } catch (error) {
      if (result.status === 0) throw new Error(`PICO CLI returned non-JSON: ${error.message}`);
    }
  }
  const failed = payload?.tool_status === 'FAILED' || payload?.success === false;
  const errors = Array.isArray(payload?.errors)
    ? payload.errors.map((entry) => entry?.message)
    : [];
  const detail = failed ? [payload.summary, ...errors].filter(Boolean).join('\n') : '';
  if (result.status !== 0)
    throw new Error(`PICO CLI exited ${result.status ?? result.signal}${detail && `: ${detail}`}`);
  if (failed) throw new Error(detail || 'PICO CLI reported failure');
}

// Use Node to run npm's npx entry point: no shell interpolation, including on Windows.
// scripts/pico/ shares this, so every caller reaches the same pinned release.
export function npxInvocation(cliArgs) {
  const args = ['--yes', PICO_CLI_PACKAGE, ...cliArgs];
  const npmExec = process.env.npm_execpath;
  const npxEntry = npmExec?.endsWith('npm-cli.js')
    ? path.join(path.dirname(npmExec), 'npx-cli.js')
    : null;
  if (npxEntry && existsSync(npxEntry)) return [process.execPath, [npxEntry, ...args]];
  if (process.platform === 'win32')
    throw new Error('On Windows run this script through npm run pico:<command>.');
  return ['npx', args];
}

export function main(argv, run = spawnSync) {
  const planned = plan(argv);
  if (planned.help) {
    console.log(usage);
    return;
  }
  for (const job of planned.jobs) {
    const args = ['--yes', PICO_CLI_PACKAGE, ...job.args];
    if (planned.dryRun) {
      console.log(JSON.stringify({ command: 'npx', args, output: job.file }));
      continue;
    }
    if (job.directory) mkdirSync(job.directory, { recursive: true });
    const [command, commandArgs] = npxInvocation(job.args);
    const result = run(command, commandArgs, {
      encoding: 'utf8',
      shell: false,
      maxBuffer: 16 * 1024 * 1024,
      timeout: 120000,
    });
    if (result.stderr) process.stderr.write(result.stderr);
    // Validate before writing: a partial or timed-out run must not leave a file
    // that a later read would take for evidence.
    validateResult(result, job.json);
    if (result.stdout) {
      if (job.file) {
        mkdirSync(path.dirname(job.file), { recursive: true });
        writeFileSync(job.file, result.stdout);
      } else process.stdout.write(result.stdout);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
