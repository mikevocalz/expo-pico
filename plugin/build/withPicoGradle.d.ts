import { ConfigPlugin } from '@expo/config-plugins';
import type { ResolvedPicoOptions } from './types';
/** Removes the repository entry that older plugin versions wrote. */
export declare function removeDeadPicoMavenRepo(contents: string): string;
/**
 * Render the `productFlavors { ... }` block injected into `app/build.gradle`.
 *
 * Extracted from the plugin so unit tests can verify the string shape
 * (ABI filter presence, dual-flavor suffix, SDK version interpolation)
 * without spinning up the full @expo/config-plugins mod pipeline.
 *
 * The `pico` (and `dual`) flavors get `ndk { abiFilters 'arm64-v8a' }`
 * when `options.ndkAbiFilters` is true. PICO 4 / 4 Ultra / Swan are all
 * 64-bit ARM. Renderer-agnostic — same filter whether the app renders
 * with `@reactvision/react-viro`, Unity-as-a-Library, or any other
 * Android-side renderer.
 *
 * The `mobile` flavor is deliberately never ABI-filtered so phone /
 * tablet builds keep whatever abiFilters the consuming app already set.
 */
export declare function renderFlavorBlock(options: ResolvedPicoOptions): string;
/**
 * Render the per-flavor `PICO_XR_MODE` / `PICO_APP_TYPE` overrides.
 *
 * `android.defaultConfig` carries the configured `xrMode` / `appType`, and
 * every flavor inherits it. Without these overrides the `quest` and `mobile`
 * APKs report `pico-os5` at runtime. A flavor's `buildConfigField` replaces
 * the defaultConfig field of the same name, so:
 *   - `pico` / `dual`: keep the configured values from defaultConfig
 *   - `quest`: `PICO_XR_MODE = "quest"`, `PICO_APP_TYPE` = configured appType,
 *     read from gradle.properties (`picoAppType`) at build time so a changed
 *     appType applies on the next prebuild even though this block is not
 *     rewritten
 *   - `mobile`: `PICO_XR_MODE = "mobile"`, `PICO_APP_TYPE = "2d"`
 *
 * Only emitted when the app has flavors (`buildVariant` `pico` or `dual`);
 * a `mobile` buildVariant app has a single variant that keeps the configured
 * values. The library module applies the same mapping to its own BuildConfig
 * (see `android/build.gradle`), which is the one `PicoCoreV2` reads.
 */
export declare function renderFlavorXrModeBlock(options: ResolvedPicoOptions): string;
/**
 * `buildVariant: 'mobile'` adds no flavors, but the core library has a
 * `device` dimension, so an app without one must say which variant it wants.
 *
 * Only when the app has no `device` dimension of its own. expo-horizon-core
 * gives the app `mobile` and `quest` flavors in that dimension, and a
 * defaultConfig `missingDimensionStrategy` overrides the flavor's own value:
 * questDebug then requested `device=mobile` and packaged expo-horizon-core's
 * mobile variant (`isHorizonBuild == false`), so a Quest build ran the phone
 * layout. The check runs in `finalizeDsl`, after every plugin's flavors are
 * declared, so plugin order does not matter. It calls the getter on purpose:
 * expo-horizon-core skips writing its flavors when the file already holds
 * both the property's name and `productFlavors`.
 */
export declare function renderMissingDimensionBlock(): string;
/**
 * Removes the identity gate an earlier plugin version wrote into
 * app/build.gradle. The pico flavor no longer depends on a picoAppId, so
 * there is nothing to gate.
 */
export declare function removeIdentityGate(contents: string): string;
/**
 * Let the overlay copies win over the AAR's in the variants that get them:
 * pico/dual take both libraries, quest takes only the renderer (see
 * `syncPicoOverlays`). Mobile gets neither. Also removes our old global rule.
 */
export declare function updateOverlayPackaging(contents: string, options: ResolvedPicoOptions): string;
/**
 * Keeps the PPS native libraries that nothing loads out of the APK
 * (`PPS_UNUSED_NATIVE_LIBRARIES`). Scoped like the PPS dependencies: the
 * pico and dual variants, or every variant of a `buildVariant: 'mobile'`
 * app, which has no device flavors. Rewritten on every prebuild.
 */
export declare function updatePpsNativeLibraryExcludes(contents: string, options: ResolvedPicoOptions): string;
export declare const withPicoAppBuildGradle: ConfigPlugin<ResolvedPicoOptions>;
export declare const withPicoProjectBuildGradle: ConfigPlugin<ResolvedPicoOptions>;
declare const _default: {
    withPicoAppBuildGradle: ConfigPlugin<ResolvedPicoOptions>;
    withPicoProjectBuildGradle: ConfigPlugin<ResolvedPicoOptions>;
};
export default _default;
//# sourceMappingURL=withPicoGradle.d.ts.map