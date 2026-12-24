import { AndroidConfig, type ConfigPlugin } from '@expo/config-plugins';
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
export declare const APP_FUNCTIONS_ASSET = "pico_app_functions.xml";
export declare const APP_FUNCTION_SERVICE = "expo.modules.pico.appfunctions.PicoAppFunctionService";
/** Validates the `appFunctions` option. Throws with the offending entry named. */
export declare function resolveAppFunctions(raw: unknown): ResolvedPicoAppFunction[];
/**
 * The metadata asset. Each function carries two spellings of the same two
 * fields: `function_id` / `enabled_by_default` are what the Android 16
 * indexer reads, `id` / `enabledByDefault` are the names in the API 37
 * reference. Each parser skips the tags it does not know.
 */
export declare function buildAppFunctionsXml(functions: readonly ResolvedPicoAppFunction[]): string;
/**
 * Declares the app's one `AppFunctionService` in the PICO flavor manifest, or
 * removes the entry when no function is declared. Only the system can bind it.
 */
export declare function applyAppFunctionsContract(manifest: AndroidConfig.Manifest.AndroidManifest, functions: readonly ResolvedPicoAppFunction[]): void;
/** Writes or removes the asset in one flavor source set. Returns the asset path. */
export declare function syncAppFunctionsAsset(flavorDir: string, functions: readonly ResolvedPicoAppFunction[]): string;
/** Writes the metadata asset next to each flavor manifest that names it. */
export declare const withPicoAppFunctions: ConfigPlugin<{
    appFunctions: readonly ResolvedPicoAppFunction[];
    buildVariant: 'mobile' | 'pico' | 'dual';
}>;
//# sourceMappingURL=withPicoAppFunctions.d.ts.map