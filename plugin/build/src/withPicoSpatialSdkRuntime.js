"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.withPicoSpatialSdkRuntime = exports.SPATIAL_SDK_VERSION = void 0;
exports.renderSpatialSdkRuntimeBlock = renderSpatialSdkRuntimeBlock;
exports.applySpatialSdkRuntimeBlock = applySpatialSdkRuntimeBlock;
const config_plugins_1 = require("@expo/config-plugins");
exports.SPATIAL_SDK_VERSION = '6.3.4';
const SPATIAL_SDK_RUNTIME_MARKER = '// expo-pico-spatial: PICO Spatial SDK runtime';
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
function renderSpatialSdkRuntimeBlock(version = exports.SPATIAL_SDK_VERSION) {
    return `
${SPATIAL_SDK_RUNTIME_MARKER}
//
// Linking this marks the app as a spatial app on PICO OS 6 (the core AAR's
// manifest sets pico.spatial.isspatial=1). On PICO OS 5 the bridge sees
// SpatialBuild.isSpatialPlatform() == false and every call returns false.
repositories {
    maven {
        url "https://artifact.bytedance.com/repository/Volcengine/"
        content {
            includeGroup "com.pico.spatial.core"
            includeGroup "com.pico.spatial.foundation"
            includeGroup "com.pico.spatial.tracking"
        }
    }
}

def picoSpatialSdkConfigurations = ["picoImplementation", "dualImplementation"].findAll {
    project.configurations.findByName(it) != null
}
if (picoSpatialSdkConfigurations.isEmpty()) {
    logger.warn("[expo-pico-spatial] enableSpatialSdk is set but there is no pico or dual flavor; the PICO Spatial SDK was not added.")
}
dependencies {
    picoSpatialSdkConfigurations.each { configuration ->
        add(configuration, "com.pico.spatial.core:core:${version}")
        add(configuration, "com.pico.spatial.tracking:tracking:${version}")
    }
}
`;
}
const SPATIAL_SDK_COORDINATE = /"com\.pico\.spatial\.(core:core|tracking:tracking):[^"]+"/g;
const FOUNDATION_GROUP_LINE = /^([ \t]*)includeGroup "com\.pico\.spatial\.foundation"$/m;
const CORE_DEPENDENCY_LINE = /^([ \t]*)add\(configuration, "com\.pico\.spatial\.core:core:[^"]+"\)$/m;
/**
 * Appends the runtime block to app/build.gradle, or brings an existing block
 * up to date. A block written by an earlier release keeps its marker, so
 * without the rewrite an android/ tree that is not prebuilt with --clean
 * would stay on the old SDK, and a block from before the tracking artifact
 * was linked would leave eye and body tracking reporting `sdk-not-linked`.
 */
function applySpatialSdkRuntimeBlock(contents, version = exports.SPATIAL_SDK_VERSION) {
    const start = contents.indexOf(SPATIAL_SDK_RUNTIME_MARKER);
    if (start === -1)
        return contents + renderSpatialSdkRuntimeBlock(version);
    let block = contents
        .slice(start)
        .replace(SPATIAL_SDK_COORDINATE, (_match, artifact) => `"com.pico.spatial.${artifact}:${version}"`);
    if (!block.includes('"com.pico.spatial.tracking:tracking:')) {
        block = block
            .replace(FOUNDATION_GROUP_LINE, '$&\n$1includeGroup "com.pico.spatial.tracking"')
            .replace(CORE_DEPENDENCY_LINE, `$&\n$1add(configuration, "com.pico.spatial.tracking:tracking:${version}")`);
    }
    return contents.slice(0, start) + block;
}
const withPicoSpatialSdkRuntime = (config) => (0, config_plugins_1.withAppBuildGradle)(config, (config) => {
    config.modResults.contents = applySpatialSdkRuntimeBlock(config.modResults.contents);
    return config;
});
exports.withPicoSpatialSdkRuntime = withPicoSpatialSdkRuntime;
//# sourceMappingURL=withPicoSpatialSdkRuntime.js.map