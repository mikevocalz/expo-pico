import { ConfigPlugin } from '@expo/config-plugins';
export declare const SPATIAL_SDK_VERSION = "6.3.4";
/**
 * Gradle appended to app/build.gradle when `enableSpatialSdk` is true.
 *
 * `core` and `tracking` are declared; their POMs bring `foundation` at the
 * same version, and `tracking` also brings kotlinx-coroutines-android 1.9.0.
 * They go on the pico and dual flavor configurations, whichever exist, so the
 * mobile and quest APKs never carry them. The repo filter covers just the
 * three Spatial groups, because the project-level Volcengine repo that
 * expo-pico-core registers is filtered to com.pico.pps and com.pico.
 */
export declare function renderSpatialSdkRuntimeBlock(version?: string): string;
/**
 * Appends the runtime block to app/build.gradle, or brings an existing block
 * up to date. A block written by an earlier release keeps its marker, so
 * without the rewrite an android/ tree that is not prebuilt with --clean
 * would stay on the old SDK, and a block from before the tracking artifact
 * was linked would leave eye and body tracking reporting `sdk-not-linked`.
 */
export declare function applySpatialSdkRuntimeBlock(contents: string, version?: string): string;
export declare const withPicoSpatialSdkRuntime: ConfigPlugin;
//# sourceMappingURL=withPicoSpatialSdkRuntime.d.ts.map