"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.withPicoOpenXrLoader = void 0;
const config_plugins_1 = require("@expo/config-plugins");
const withPicoFlavorEntries_1 = require("../withPicoFlavorEntries");
/**
 * Opt-in config plugin that adds the Khronos OpenXR loader declarations to
 * the **main** AndroidManifest, so every flavor that runs an OpenXR session
 * inherits them. They are vendor-neutral: the Quest build loads the same
 * Khronos loader. The one PICO-specific entry, `pvr.app.type=vr`, is routed
 * through `withPicoFlavorMetaData` and never reaches the quest flavor.
 *
 * Why this exists:
 * `withPico` writes the Pico-flavor manifest at
 * `android/app/src/pico/AndroidManifest.xml`. When an app pairs `expo-pico-core`
 * with a renderer that ships its OWN Android source set — Viro's `quest`
 * flavor manifest at `android/app/src/quest/AndroidManifest.xml` is the
 * motivating example — that other flavor doesn't inherit Pico-flavor entries
 * because Android source sets are sibling, not parents.
 *
 * For OpenXR loader linkage on PICO OS to work from inside Viro's `ViroViewOpenXR`,
 * the host APK must declare three things at the *main* manifest level:
 *
 *   1. `<uses-native-library android:name="libopenxr_loader.so" android:required="false"/>`
 *      — required since `targetSdkVersion >= 31` for `System.loadLibrary("openxr_loader")`
 *        inside any native lib (Khronos loader spec).
 *
 *   2. `<uses-permission android:name="org.khronos.openxr.permission.OPENXR"/>` and
 *      `<uses-permission android:name="org.khronos.openxr.permission.OPENXR_SYSTEM"/>`
 *      — required to query PICO's runtime broker. Without them the loader logs:
 *        "Permission Denial ... requires org.khronos.openxr.permission.OPENXR_SYSTEM"
 *
 *   3. `<queries><provider android:authorities="org.khronos.openxr.runtime_broker;
 *      org.khronos.openxr.system_runtime_broker"/></queries>`
 *      — for `targetSdkVersion >= 30` package-visibility, so the loader can
 *        resolve the broker ContentProvider.
 *
 * These entries are necessary, not sufficient. This plugin only closes the
 * manifest-level gap; whether the session then opens depends on the renderer
 * build. See `docs/VIRO-PICO-INTEGRATION.md`, and `docs/FAQ.md` ("Nothing
 * renders in the headset") for the failures that look alike.
 *
 * Idempotent and merge-safe — re-running prebuild won't duplicate entries.
 *
 * Usage:
 *   ```ts
 *   import { withPicoOpenXrLoader } from 'expo-pico-core/plugin/viro';
 *
 *   export default {
 *     expo: {
 *       plugins: [
 *         ['@reactvision/react-viro', { android: { xRMode: ['QUEST'] } }],
 *         withPicoOpenXrLoader,  // after Viro so the merged manifest carries both
 *       ]
 *     }
 *   };
 *   ```
 */
const withPicoOpenXrLoader = (config) => {
    config = (0, config_plugins_1.withAndroidManifest)(config, (config) => {
        config.modResults = applyOpenXrLoader(config.modResults);
        return config;
    });
    // pvr.app.type=vr is PICO meta-data. PICO's runtime gates xrCreateInstance
    // on it (XR_ERROR_VALIDATION_FAILURE without it; see docs/FAQ.md, "Nothing renders").
    // Routed by withPicoFlavorMetaData: with a pico flavor, core's launcher
    // contract always writes pvr.app.type from appType there and that value
    // wins; the mobile flavor does not get it. With no pico flavor but a quest
    // flavor (expo-horizon-core) it goes to the mobile flavor manifest; in a
    // single-variant app, to main. The quest flavor never sees it.
    return (0, withPicoFlavorEntries_1.withPicoFlavorMetaData)(config, { name: 'pvr.app.type', value: 'vr' });
};
exports.withPicoOpenXrLoader = withPicoOpenXrLoader;
const OPENXR_PERMISSIONS = [
    'org.khronos.openxr.permission.OPENXR',
    'org.khronos.openxr.permission.OPENXR_SYSTEM',
];
const OPENXR_BROKER_AUTHORITIES = 'org.khronos.openxr.runtime_broker;org.khronos.openxr.system_runtime_broker';
const OPENXR_SERVICE_ACTIONS = [
    'org.khronos.openxr.OpenXRRuntimeService',
    'org.khronos.openxr.OpenXRApiLayerService',
];
function applyOpenXrLoader(manifest) {
    var _a, _b, _c;
    const root = manifest.manifest;
    // 1. uses-permission entries — additive, deduped by android:name.
    const existing = (root['uses-permission'] ?? (root['uses-permission'] = []));
    for (const name of OPENXR_PERMISSIONS) {
        const found = existing.some((p) => p.$?.['android:name'] === name);
        if (!found)
            existing.push({ $: { 'android:name': name } });
    }
    // 2. queries -> provider entry, additive on authorities string.
    const queriesArr = (root.queries ?? (root.queries = [{}]));
    const queries = queriesArr[0] ?? {};
    queriesArr[0] = queries;
    const providers = ((_a = queries).provider ?? (_a.provider = []));
    const hasBroker = providers.some((p) => p.$?.['android:authorities']?.includes('org.khronos.openxr.runtime_broker'));
    if (!hasBroker) {
        providers.push({
            $: { 'android:authorities': OPENXR_BROKER_AUTHORITIES },
        });
    }
    // The intents the loader's client side uses to reach the runtime and API
    // layer services. Same entries as the OpenXR loader AAR's manifest
    // (KhronosGroup/OpenXR-SDK-Source, src/tests/hello_xr/AndroidManifest.xml).
    const intents = ((_b = queries).intent ?? (_b.intent = []));
    for (const name of OPENXR_SERVICE_ACTIONS) {
        const found = intents.some((i) => i.action?.some((a) => a.$?.['android:name'] === name));
        if (!found)
            intents.push({ action: [{ $: { 'android:name': name } }] });
    }
    // 3. uses-native-library inside <application> — additive, deduped by name.
    const application = root.application?.[0];
    if (application) {
        const usesNative = ((_c = application)['uses-native-library'] ?? (_c['uses-native-library'] = []));
        const found = usesNative.some((entry) => entry.$?.['android:name'] === 'libopenxr_loader.so');
        if (!found) {
            usesNative.push({
                $: {
                    'android:name': 'libopenxr_loader.so',
                    'android:required': 'false',
                },
            });
        }
    }
    return manifest;
}
exports.default = exports.withPicoOpenXrLoader;
//# sourceMappingURL=withPicoOpenXrLoader.js.map