// `app-function`: the app's own Android App Functions, through the PICO CLI.
// `pico-cli app-function list` reads the device registry. The CLI has no generic
// invoke subcommand (its other app-function subcommands wrap com.pico.assistant
// system functions), so `invoke` sends the platform's own
// `cmd app_function execute-app-function` through `pico-cli shell --command-file`.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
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

// android.app.appfunctions shipped in Android 16.
export const MIN_SDK = 36;
export const DECLARED_ASSET = 'example/android/app/src/pico/assets/pico_app_functions.xml';
export const RETURN_VALUE = 'androidAppfunctionsReturnValue';
const FUNCTION_ID = /^[A-Za-z][A-Za-z0-9_.#-]{0,127}$/;
const NO_SERVICE =
  /app_function|Can't find service|No shell command implementation|Unknown command/i;
const first = (value) => (Array.isArray(value) ? value[0] : value);
const quote = (value) => `'${String(value).replaceAll("'", "'\\''")}'`;

const unsupported = (message, details) =>
  new PicoError(EXIT.UNSUPPORTED, 'unsupported-on-this-rom', message, details);

const SPATIAL_ONLY = {
  agent:
    "Calling another app's functions as an agent (`AppFunctionManager.executeAppFunction`) needs the EXECUTE_APP_FUNCTIONS permission, which the platform grants to system or allowlisted agent apps only",
  system:
    '`pico-cli app-function system|view|clipboard|input|screenshot|record` call com.pico.assistant, not this app. Run them through `yarn pico:cli app-function ...` on a physical headset',
};

function functionId(value) {
  if (!value) throw usageError('--function ID is required');
  if (!FUNCTION_ID.test(value)) throw usageError(`Invalid --function: ${value}`);
  return value;
}

// PICO OS 5 headsets run an Android release without the App Functions service.
function requireApi(ctx, serial) {
  const info = ctx.cli(['device', 'info', '--device', serial, '--format', 'json']);
  if (info.dry) return null;
  const sdk = Number(info.data?.sdk);
  if (!(sdk >= MIN_SDK))
    throw unsupported(
      `App Functions need Android 16 (API ${MIN_SDK}). ${serial} reports API ${info.data?.sdk ?? 'unknown'}, so the platform has no App Functions service to register or call them.`,
      { sdk: info.data?.sdk ?? null, minSdk: MIN_SDK }
    );
  return sdk;
}

export function registered(data, app) {
  return (Array.isArray(data?.[app]) ? data[app] : [])
    .map((entry) => entry?.[`AppFunctionStaticMetadata-${app}`])
    .filter((meta) => meta && typeof first(meta.functionId) === 'string')
    .map((meta) => ({
      id: first(meta.functionId),
      enabledByDefault: first(meta.enabledByDefault) ?? null,
    }));
}

function list(ctx, serial, app) {
  const result = ctx.cli(['app-function', 'list', app, '--device', serial, '--format', 'json'], {
    allowFail: true,
  });
  if (result.dry) return [];
  if (result.ok) return registered(result.data, app);
  const code = result.errors[0]?.code;
  if (code === 'DEVICE_NOT_FOUND')
    throw new PicoError(EXIT.DEVICE, 'device-not-found', `${serial} is not online`);
  if (NO_SERVICE.test(result.message))
    throw unsupported(`${serial} has no \`cmd app_function\` shell service: ${result.message}`, {
      cliErrors: result.errors,
    });
  throw new PicoError(
    EXIT.CLI_FAILED,
    'cli-failed',
    `pico-cli app-function list failed: ${result.message}`,
    {
      cliErrors: result.errors,
    }
  );
}

// The ids the config plugin wrote at prebuild.
export function declaredIds(file) {
  if (!existsSync(file))
    throw usageError(
      `${file} does not exist. Declare functions with the @expo-pico/core "appFunctions" option and run: yarn example:prebuild:android. Or pass --expect ID.`
    );
  return [...readFileSync(file, 'utf8').matchAll(/<function_id>([^<]+)<\/function_id>/g)].map(
    (match) => match[1].trim()
  );
}

function parameters(args, ctx) {
  if (args.params && args['params-file'])
    throw usageError('Pass --params or --params-file, not both');
  let text = args.params ?? '{}';
  if (args['params-file']) {
    const file = path.resolve(ctx.cwd, args['params-file']);
    if (!existsSync(file)) throw usageError(`--params-file not found: ${file}`);
    text = readFileSync(file, 'utf8');
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw usageError(`The parameters are not JSON: ${error.message}`);
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    throw usageError('The parameters must be a JSON object');
  return JSON.stringify(value);
}

// The shell prints the response document as JSON, or one error line.
export function parseExecution(stdout) {
  const text = String(stdout ?? '').trim();
  const start = text.indexOf('{');
  if (start === -1) return { error: text || 'the shell printed nothing' };
  let document;
  try {
    document = JSON.parse(text.slice(start));
  } catch {
    return { error: text };
  }
  const raw = first(document[RETURN_VALUE]);
  if (typeof raw !== 'string') return { value: raw ?? null };
  try {
    return { value: JSON.parse(raw) };
  } catch {
    return { value: raw };
  }
}

function invoke(ctx, args, serial, app) {
  const id = functionId(args.function);
  const json = parameters(args, ctx);
  const timeout = integer(args['timeout-s'], '--timeout-s', { min: 1, max: 600, fallback: 30 });
  requireApi(ctx, serial);
  const known = list(ctx, serial, app);
  if (!ctx.dryRun && !known.some((entry) => entry.id === id))
    return failed(
      'function-not-registered',
      [
        `${app} has not registered ${id} on ${serial}. Registered: ${known.map((e) => e.id).join(', ') || 'none'}`,
      ],
      { serial, package: app, function: id, registered: known }
    );
  const script = `cmd app_function execute-app-function --package ${quote(app)} --function ${quote(id)} --parameters ${quote(json)} --timeout-duration ${timeout}\n`;
  const dir = ctx.dryRun ? null : mkdtempSync(path.join(os.tmpdir(), 'pico-app-function-'));
  const file = dir ? path.join(dir, 'invoke.sh') : '<script>';
  let result;
  try {
    if (dir) writeFileSync(file, script);
    result = ctx.cli(['shell', '--device', serial, '--command-file', file, '--format', 'json'], {
      timeout: (timeout + 30) * 1000,
      allowFail: true,
    });
  } finally {
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
  if (result.dry) return ok([], {});
  const data = { serial, package: app, function: id, parameters: JSON.parse(json) };
  if (!result.payload)
    throw new PicoError(EXIT.CLI_FAILED, 'cli-failed', `pico-cli shell failed: ${result.message}`);
  const stdout = result.data?.stdout ?? '';
  const outcome = parseExecution(stdout);
  if (result.data?.exitCode || outcome.error) {
    const message = outcome.error ?? (result.data?.stderr || result.message);
    if (NO_SERVICE.test(message) && !/Error executing app function/.test(message))
      throw unsupported(`${serial} has no \`cmd app_function\` shell service: ${message}`);
    const status = /Timed out/i.test(message) ? 'app-function-timeout' : 'app-function-error';
    return failed(status, [`${id} failed on ${serial}: ${message}`], { ...data, error: message });
  }
  return ok([`${id} returned ${JSON.stringify(outcome.value)}`], {
    ...data,
    result: outcome.value,
  });
}

export const appFunction = {
  summary: "List, invoke and validate this app's Android App Functions on a device",
  positionals: true,
  options: {
    device: { type: 'string' },
    package: { type: 'string' },
    function: { type: 'string' },
    params: { type: 'string' },
    'params-file': { type: 'string' },
    'timeout-s': { type: 'string' },
    expect: { type: 'string', multiple: true },
    declared: { type: 'string' },
  },
  usage: `  list --device SERIAL [--package ID]
        Functions the package has registered with the platform
  invoke --device SERIAL --function ID [--params JSON | --params-file FILE] [--timeout-s N]
        Run one function and print its return value. Exit 1 when it fails or times out.
  validate --device SERIAL [--expect ID ...] [--declared FILE]
        Every declared function must be registered. Declared ids come from --expect, or
        from the asset the config plugin writes (${DECLARED_ASSET}).
  agent | system
        Not available to this app: exit 6, unsupported-for-expo-viro.
The target must run Android 16 (API ${MIN_SDK}) or later; older ROMs exit 6, unsupported-on-this-rom.`,
  run(args, ctx) {
    const [action] = args._;
    if (SPATIAL_ONLY[action])
      throw new PicoError(
        EXIT.UNSUPPORTED,
        'unsupported-for-expo-viro',
        `${SPATIAL_ONLY[action]}. See docs/PICO-CLI-AUTOMATION.md.`,
        { feature: `app-function ${action}` }
      );
    if (!['list', 'invoke', 'validate'].includes(action))
      throw usageError('app-function takes one of: list, invoke, validate');
    const serial = deviceSerial(args.device);
    const app = packageId(args.package);
    if (action === 'invoke') return invoke(ctx, args, serial, app);
    const expected =
      action === 'validate'
        ? args.expect?.length
          ? args.expect.map(functionId)
          : declaredIds(
              path.resolve(args.declared ? ctx.cwd : ROOT, args.declared ?? DECLARED_ASSET)
            )
        : [];
    requireApi(ctx, serial);
    const found = list(ctx, serial, app);
    if (ctx.dryRun) return ok([], {});
    const data = { serial, package: app, registered: found };
    if (action === 'list')
      return ok(
        [
          `${app} has ${found.length} registered function(s): ${found.map((e) => e.id).join(', ') || 'none'}`,
        ],
        data
      );
    if (expected.length === 0)
      return failed(
        'nothing-declared',
        ['no function is declared, so there is nothing to validate'],
        data
      );
    const missing = expected.filter((id) => !found.some((entry) => entry.id === id));
    Object.assign(data, { declared: expected, missing });
    return missing.length
      ? failed(
          'not-registered',
          [`declared but not registered on ${serial}: ${missing.join(', ')}`],
          data
        )
      : ok([`all ${expected.length} declared function(s) are registered on ${serial}`], data);
  },
};
