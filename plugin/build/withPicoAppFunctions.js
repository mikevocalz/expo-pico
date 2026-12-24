"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.withPicoAppFunctions = exports.APP_FUNCTION_SERVICE = exports.APP_FUNCTIONS_ASSET = void 0;
exports.resolveAppFunctions = resolveAppFunctions;
exports.buildAppFunctionsXml = buildAppFunctionsXml;
exports.applyAppFunctionsContract = applyAppFunctionsContract;
exports.syncAppFunctionsAsset = syncAppFunctionsAsset;
const config_plugins_1 = require("@expo/config-plugins");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
/** The asset the platform indexer reads, named by the service's manifest property. */
exports.APP_FUNCTIONS_ASSET = 'pico_app_functions.xml';
exports.APP_FUNCTION_SERVICE = 'expo.modules.pico.appfunctions.PicoAppFunctionService';
const SERVICE_ACTION = 'android.app.appfunctions.AppFunctionService';
const SERVICE_PERMISSION = 'android.permission.BIND_APP_FUNCTION_SERVICE';
const ASSET_PROPERTY = 'android.app.appfunctions';
const FUNCTION_ID = /^[A-Za-z][A-Za-z0-9_.#-]{0,127}$/;
// The platform indexer stops reading a package's functions past its limit.
const MAX_FUNCTIONS = 100;
/** Validates the `appFunctions` option. Throws with the offending entry named. */
function resolveAppFunctions(raw) {
    if (raw === undefined || raw === null)
        return [];
    const fail = (message) => {
        throw new Error(`[expo-pico-core] appFunctions ${message}`);
    };
    if (!Array.isArray(raw))
        return fail('must be an array of { id, enabledByDefault? }.');
    if (raw.length > MAX_FUNCTIONS) {
        return fail(`declares ${raw.length} functions; the limit is ${MAX_FUNCTIONS}.`);
    }
    const seen = new Set();
    return raw.map((entry, index) => {
        const where = `[${index}]`;
        if (entry === null || typeof entry !== 'object')
            return fail(`${where} must be an object.`);
        const { id, enabledByDefault, ...rest } = entry;
        const unknown = Object.keys(rest);
        if (unknown.length > 0)
            return fail(`${where} has unknown keys: ${unknown.join(', ')}.`);
        if (typeof id !== 'string' || !FUNCTION_ID.test(id)) {
            return fail(`${where}.id must start with a letter and use only letters, digits, "_", ".", "#" or "-" ` +
                `(at most 128 characters): ${JSON.stringify(id)}.`);
        }
        if (seen.has(id))
            return fail(`${where}.id repeats "${id}".`);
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
function buildAppFunctionsXml(functions) {
    const entries = functions.map(({ id, enabledByDefault }) => `  <appfunction>\n` +
        `    <function_id>${id}</function_id>\n` +
        `    <enabled_by_default>${enabledByDefault}</enabled_by_default>\n` +
        `    <id>${id}</id>\n` +
        `    <enabledByDefault>${enabledByDefault}</enabledByDefault>\n` +
        `  </appfunction>\n`);
    return `<?xml version="1.0" encoding="utf-8"?>\n<appfunctions>\n${entries.join('')}</appfunctions>\n`;
}
/**
 * Declares the app's one `AppFunctionService` in the PICO flavor manifest, or
 * removes the entry when no function is declared. Only the system can bind it.
 */
function applyAppFunctionsContract(manifest, functions) {
    const applications = manifest.manifest.application;
    if (applications.length === 0)
        applications.push({ $: {} });
    const application = applications[0];
    const others = (application.service ?? []).filter((service) => service.$?.['android:name'] !== exports.APP_FUNCTION_SERVICE);
    if (functions.length === 0) {
        if (others.length > 0)
            application.service = others;
        else
            delete application.service;
        return;
    }
    application.service = [
        ...others,
        {
            $: {
                'android:name': exports.APP_FUNCTION_SERVICE,
                'android:exported': 'true',
                'android:permission': SERVICE_PERMISSION,
            },
            property: [{ $: { 'android:name': ASSET_PROPERTY, 'android:value': exports.APP_FUNCTIONS_ASSET } }],
            'intent-filter': [{ action: [{ $: { 'android:name': SERVICE_ACTION } }] }],
        },
    ];
}
/** Writes or removes the asset in one flavor source set. Returns the asset path. */
function syncAppFunctionsAsset(flavorDir, functions) {
    const file = path_1.default.join(flavorDir, 'assets', exports.APP_FUNCTIONS_ASSET);
    if (functions.length === 0) {
        fs_1.default.rmSync(file, { force: true });
        return file;
    }
    fs_1.default.mkdirSync(path_1.default.dirname(file), { recursive: true });
    fs_1.default.writeFileSync(file, buildAppFunctionsXml(functions));
    return file;
}
/** Writes the metadata asset next to each flavor manifest that names it. */
const withPicoAppFunctions = (config, options) => (0, config_plugins_1.withDangerousMod)(config, [
    'android',
    (modConfig) => {
        const sourceSets = path_1.default.join(modConfig.modRequest.projectRoot, 'android', 'app', 'src');
        syncAppFunctionsAsset(path_1.default.join(sourceSets, 'pico'), options.appFunctions);
        if (options.buildVariant === 'dual') {
            syncAppFunctionsAsset(path_1.default.join(sourceSets, 'dual'), options.appFunctions);
        }
        return modConfig;
    },
]);
exports.withPicoAppFunctions = withPicoAppFunctions;
//# sourceMappingURL=withPicoAppFunctions.js.map