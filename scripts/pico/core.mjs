// Shared plumbing for the PICO CLI automation layer: exit codes, option parsing,
// input validation and the one place a child process is started.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { npxInvocation } from '../pico-cli.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const DEFAULT_PACKAGE = 'com.example.expopico';
export const DEFAULT_APK = 'example/android/app/build/outputs/apk/pico/debug/app-pico-debug.apk';

// docs/PICO-CLI-AUTOMATION.md documents this table. CI scripts branch on it.
export const EXIT = {
  OK: 0,
  CHECK_FAILED: 1, // a validation, assertion or regression threshold failed
  USAGE: 2, // bad or missing option; nothing was run
  ENV_NOT_READY: 3, // a host tool is missing or the CLI doctor reports blockers
  DEVICE: 4, // no device, an ambiguous choice, or the named serial is offline
  CLI_FAILED: 5, // the PICO CLI exited non-zero or returned a FAILED payload
  UNSUPPORTED: 6, // the CLI feature does not apply to an Expo/Viro app or this ROM
  INTERNAL: 70,
};

export class PicoError extends Error {
  constructor(exit, code, message, details) {
    super(message);
    Object.assign(this, { exit, code, details });
  }
}
export const usageError = (message) => new PicoError(EXIT.USAGE, 'usage', message);

const COMMON = {
  json: { type: 'boolean' },
  'dry-run': { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
};

// Strict parsing: an unknown flag, a missing value, or a value that looks like a
// flag (`--device -e`) is a usage error before anything runs.
export function parse(argv, options = {}, allowPositionals = false) {
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      options: { ...COMMON, ...options },
      strict: true,
      allowPositionals,
    });
    return { ...values, _: positionals };
  } catch (error) {
    throw usageError(error.message);
  }
}

// The PICO CLI parses with cac, which reads `--device -e` as two flags. Only the
// ADB serial charset is passed on, and never with a leading dash.
export function deviceSerial(value) {
  if (!value) throw usageError('--device SERIAL is required. List serials with: yarn pico:devices');
  if (!/^[A-Za-z0-9._:][A-Za-z0-9._:-]*$/.test(value))
    throw usageError(`--device must be an ADB serial: ${value}`);
  return value;
}

export function packageId(value = DEFAULT_PACKAGE) {
  if (!/^[A-Za-z_]\w*(\.[A-Za-z_]\w*)+$/.test(value))
    throw usageError(`Invalid Android package ID: ${value}`);
  return value;
}

export function integer(value, flag, { min = 0, max = Number.MAX_SAFE_INTEGER, fallback } = {}) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max)
    throw usageError(`${flag} must be an integer from ${min} to ${max}: ${value}`);
  return Number(value);
}

export function fraction(value, flag, fallback) {
  if (value === undefined) return fallback;
  const number = Number(value);
  if (!/^\d*\.?\d+$/.test(value) || number > 1)
    throw usageError(`${flag} must be a number from 0 to 1: ${value}`);
  return number;
}

// Output paths stay inside the working directory, so a typo or a traversal
// cannot create files elsewhere on the machine.
export function insideCwd(value, flag, cwd = process.cwd()) {
  if (!value?.trim()) throw usageError(`${flag} is required`);
  const resolved = path.resolve(cwd, value);
  const relative = path.relative(cwd, resolved);
  if (relative.startsWith('..') || path.isAbsolute(relative))
    throw usageError(`${flag} must stay inside ${cwd}: ${resolved}`);
  return resolved;
}

const CLI_ERROR_CODES = {
  DEVICE_NOT_FOUND: [EXIT.DEVICE, 'device-not-found'],
  ROM_BACKEND_UNAVAILABLE: [EXIT.UNSUPPORTED, 'unsupported-on-this-rom'],
};

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// `run` is spawnSync-compatible. Tests inject one; nothing else starts a process.
export function createContext({
  run = spawnSync,
  env = process.env,
  cwd = process.cwd(),
  dryRun = false,
  sleep = sleepSync,
  host = { platform: process.platform, arch: process.arch },
} = {}) {
  const calls = [];
  const start = (tool, command, args, options) => {
    const call = { tool: options.label ?? path.basename(tool), args: options.display ?? args };
    calls.push(call);
    if (dryRun) {
      call.planned = true;
      return { dry: true, ok: true, status: 0, stdout: '', stderr: '', data: {}, payload: {} };
    }
    const result = run(command, args, {
      encoding: 'utf8',
      shell: false,
      maxBuffer: 64 * 1024 * 1024,
      timeout: options.timeout ?? 120000,
      cwd: options.cwd ?? cwd,
      env,
      // Long builds stream to stderr so stdout stays one JSON document.
      ...(options.stream ? { stdio: ['ignore', 2, 2] } : {}),
    });
    call.exit = result.status ?? result.signal ?? null;
    if (result.error) {
      const missing = result.error.code === 'ENOENT';
      if (options.soft) return { status: null, stdout: '', stderr: result.error.message, missing };
      throw new PicoError(
        missing ? EXIT.ENV_NOT_READY : tool === 'pico-cli' ? EXIT.CLI_FAILED : EXIT.INTERNAL,
        missing ? 'tool-missing' : 'spawn-failed',
        `${command}: ${result.error.message}`
      );
    }
    return result;
  };
  return {
    calls,
    cwd,
    dryRun,
    env,
    host,
    sleep: (ms) => (dryRun ? undefined : sleep(ms)),
    exec: (command, args, options = {}) => start(command, command, args, options),
    // Runs the pinned PICO CLI. Both payload families count as failures: the main
    // CLI's `tool_status: FAILED` and the perf tool's `success: false` envelope.
    cli(args, options = {}) {
      const [command, commandArgs] = npxInvocation(args);
      const result = start('pico-cli', command, commandArgs, { ...options, display: args });
      if (result.dry) return result;
      let payload = null;
      try {
        payload = JSON.parse(result.stdout);
      } catch {
        // Plain-text commands (`--version`) have no payload.
      }
      const expectsJson = options.json !== false;
      const failed =
        result.status !== 0 ||
        payload?.tool_status === 'FAILED' ||
        payload?.success === false ||
        (expectsJson && !payload);
      const errors = (Array.isArray(payload?.errors) ? payload.errors : []).map((entry) => ({
        code: entry?.code,
        message: entry?.message,
      }));
      const parts = [payload?.summary ?? payload?.error, ...errors.map((entry) => entry.message)];
      const message =
        [...new Set(parts.filter(Boolean))].join('; ') ||
        (result.stderr ?? '').trim().split('\n').pop() ||
        (expectsJson && !payload ? 'PICO CLI returned non-JSON output' : `exit ${result.status}`);
      calls.at(-1).status = payload?.tool_status ?? (failed ? 'FAILED' : 'SUCCESS');
      const outcome = {
        ok: !failed,
        status: result.status,
        payload,
        data: payload?.data ?? null,
        errors,
        message,
        stdout: result.stdout ?? '',
      };
      if (failed && !options.allowFail && !options.tolerate?.includes(errors[0]?.code)) {
        const [exit, code] = CLI_ERROR_CODES[errors[0]?.code] ?? [EXIT.CLI_FAILED, 'cli-failed'];
        throw new PicoError(
          exit,
          code,
          `pico-cli ${args.filter((arg) => !arg.startsWith('/')).join(' ')} failed (exit ${result.status}): ${message}`,
          { cliErrors: errors }
        );
      }
      return outcome;
    },
  };
}

export const ok = (summary, data) => ({ exit: EXIT.OK, status: 'ok', summary, data });
export const failed = (status, summary, data, exit = EXIT.CHECK_FAILED) => ({
  exit,
  status,
  summary,
  data,
});
