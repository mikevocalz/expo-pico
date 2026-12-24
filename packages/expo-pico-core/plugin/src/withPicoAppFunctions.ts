import { AndroidConfig, type ConfigPlugin, withDangerousMod } from '@expo/config-plugins';
import fs from 'fs';
import path from 'path';

/**
 * One Android App Function the app exposes, declared in the `appFunctions`
 * plugin option and answered in JS with `addAppFunctionHandlers`.
 */
export interface PicoAppFunctionDeclaration {
  /**
   * The id callers use, unique within the app. Starts with a letter, then
   * letters, digits, `_`, `.`, `#` or `-`, up to 128 characters.
   */
  id: string;
  /**
   * Whether the function is callable without the app enabling it first with
   * `AppFunctionManager.setAppFunctionEnabled`.
   * @default true
   */
  enabledByDefault?: boolean;
}

export interface ResolvedPicoAppFunction {
  id: string;
  enabledByDefault: boolean;
}

/** The asset the platform indexer reads, named by the service's manifest property. */
export const APP_FUNCTIONS_ASSET = 'pico_app_functions.xml';
export const APP_FUNCTION_SERVICE = 'expo.modules.pico.appfunctions.PicoAppFunctionService';
const SERVICE_ACTION = 'android.app.appfunctions.AppFunctionService';
const SERVICE_PERMISSION = 'android.permission.BIND_APP_FUNCTION_SERVICE';
const ASSET_PROPERTY = 'android.app.appfunctions';
const FUNCTION_ID = /^[A-Za-z][A-Za-z0-9_.#-]{0,127}$/;
// The platform indexer stops reading a package's functions past its limit.
const MAX_FUNCTIONS = 100;

/** Validates the `appFunctions` option. Throws with the offending entry named. */
export function resolveAppFunctions(raw: unknown): ResolvedPicoAppFunction[] {
  if (raw === undefined || raw === null) return [];
  const fail = (message: string): never => {
    throw new Error(`[expo-pico-core] appFunctions ${message}`);
  };
  if (!Array.isArray(raw)) return fail('must be an array of { id, enabledByDefault? }.');
  if (raw.length > MAX_FUNCTIONS) {
    return fail(`declares ${raw.length} functions; the limit is ${MAX_FUNCTIONS}.`);
  }
  const seen = new Set<string>();
  return raw.map((entry: unknown, index: number) => {
    const where = `[${index}]`;
    if (entry === null || typeof entry !== 'object') return fail(`${where} must be an object.`);
    const { id, enabledByDefault, ...rest } = entry as Record<string, unknown>;
    const unknown = Object.keys(rest);
    if (unknown.length > 0) return fail(`${where} has unknown keys: ${unknown.join(', ')}.`);
    if (typeof id !== 'string' || !FUNCTION_ID.test(id)) {
      return fail(
        `${where}.id must start with a letter and use only letters, digits, "_", ".", "#" or "-" ` +
          `(at most 128 characters): ${JSON.stringify(id)}.`
      );
    }
    if (seen.has(id)) return fail(`${where}.id repeats "${id}".`);
    seen.add(id);
    if (enabledByDefault !== undefined && typeof enabledByDefault !== 'boolean') {
      return fail(`${where}.enabledByDefault must be a boolean.`);
    }
    return { id, enabledByDefault: enabledByDefault !== false };
  });
}

/**
 * The metadata asset. Each function carries two spellings of the same two
 * fields: `function_id` / `enabled_by_default` are what the Android 16
 * indexer reads, `id` / `enabledByDefault` are the names in the API 37
 * reference. Each parser skips the tags it does not know.
 */
export function buildAppFunctionsXml(functions: readonly ResolvedPicoAppFunction[]): string {
  const entries = functions.map(
    ({ id, enabledByDefault }) =>
      `  <appfunction>\n` +
      `    <function_id>${id}</function_id>\n` +
      `    <enabled_by_default>${enabledByDefault}</enabled_by_default>\n` +
      `    <id>${id}</id>\n` +
      `    <enabledByDefault>${enabledByDefault}</enabledByDefault>\n` +
      `  </appfunction>\n`
  );
  return `<?xml version="1.0" encoding="utf-8"?>\n<appfunctions>\n${entries.join('')}</appfunctions>\n`;
}

/**
 * Declares the app's one `AppFunctionService` in the PICO flavor manifest, or
 * removes the entry when no function is declared. Only the system can bind it.
 */
export function applyAppFunctionsContract(
  manifest: AndroidConfig.Manifest.AndroidManifest,
  functions: readonly ResolvedPicoAppFunction[]
): void {
  const applications = manifest.manifest.application as unknown as Record<string, unknown>[];
  if (applications.length === 0) applications.push({ $: {} });
  const application = applications[0];
  const others = ((application.service as Record<string, any>[] | undefined) ?? []).filter(
    (service) => service.$?.['android:name'] !== APP_FUNCTION_SERVICE
  );
  if (functions.length === 0) {
    if (others.length > 0) application.service = others;
    else delete application.service;
    return;
  }
  application.service = [
    ...others,
    {
      $: {
        'android:name': APP_FUNCTION_SERVICE,
        'android:exported': 'true',
        'android:permission': SERVICE_PERMISSION,
      },
      property: [{ $: { 'android:name': ASSET_PROPERTY, 'android:value': APP_FUNCTIONS_ASSET } }],
      'intent-filter': [{ action: [{ $: { 'android:name': SERVICE_ACTION } }] }],
    },
  ];
}

/** Writes or removes the asset in one flavor source set. Returns the asset path. */
export function syncAppFunctionsAsset(
  flavorDir: string,
  functions: readonly ResolvedPicoAppFunction[]
): string {
  const file = path.join(flavorDir, 'assets', APP_FUNCTIONS_ASSET);
  if (functions.length === 0) {
    fs.rmSync(file, { force: true });
    return file;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buildAppFunctionsXml(functions));
  return file;
}

/** Writes the metadata asset next to each flavor manifest that names it. */
export const withPicoAppFunctions: ConfigPlugin<{
  appFunctions: readonly ResolvedPicoAppFunction[];
  buildVariant: 'mobile' | 'pico' | 'dual';
}> = (config, options) =>
  withDangerousMod(config, [
    'android',
    (modConfig) => {
      const sourceSets = path.join(modConfig.modRequest.projectRoot, 'android', 'app', 'src');
      syncAppFunctionsAsset(path.join(sourceSets, 'pico'), options.appFunctions);
      if (options.buildVariant === 'dual') {
        syncAppFunctionsAsset(path.join(sourceSets, 'dual'), options.appFunctions);
      }
      return modConfig;
    },
  ]);
