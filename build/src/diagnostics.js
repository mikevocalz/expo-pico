"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readBuildTimeFacts = readBuildTimeFacts;
exports.readRuntimeFacts = readRuntimeFacts;
exports.buildDiagnosticsReport = buildDiagnosticsReport;
exports.getPicoDiagnostics = getPicoDiagnostics;
exports.formatDiagnostics = formatDiagnostics;
const ExpoPicoModule_1 = __importDefault(require("./ExpoPicoModule"));
/**
 * PICO system feature names we proactively probe at runtime so the
 * report can say "feature X was declared but the device doesn't have it"
 * without the caller having to enumerate them. Keep in sync with
 * `plugin/src/constants.ts` PICO_FEATURES — any entry added there
 * should be added here (or dropped when we switch to purely
 * declared-feature-driven probing, which is the current design).
 *
 * Note: we do not hardcode the *complete* feature list; we derive the
 * probe set from the merged manifest's `<uses-feature>` entries. This
 * set exists only as a fallback probe for features the compositor
 * advertises outside of the app's own manifest (e.g. headtracking
 * built into PICO OS that the app may want to verify even if its own
 * manifest doesn't name it).
 */
const AMBIENT_FEATURE_PROBES = [
    'android.hardware.vr.headtracking',
    'pico.hardware.handtracking',
    'pico.hardware.passthrough',
    'pico.hardware.eyetracking',
    'pico.hardware.facetracking',
    'pico.hardware.boundary',
    'pico.software.scene',
    'pico.software.scenemesh',
    'pico.software.spatialanchor',
];
/**
 * Assemble build-time facts from the native module constants. Kept as
 * a separate function so the core reducer can be unit-tested with
 * synthetic input (the native module is not available in the jest
 * environment — see `__jest_stubs__/expo.js`).
 */
function readBuildTimeFacts() {
    return {
        xrMode: normalizeXrMode(ExpoPicoModule_1.default.xrMode),
        appType: normalizeAppType(ExpoPicoModule_1.default.appType),
        isPicoDevice: Boolean(ExpoPicoModule_1.default.isPicoDevice),
        isPicoBuild: Boolean(ExpoPicoModule_1.default.isPicoBuild),
        hasPlatformIdentity: Boolean(ExpoPicoModule_1.default.hasPlatformIdentity),
        hasIapIdentity: Boolean(ExpoPicoModule_1.default.hasIapIdentity),
        swanRuntimeInitialized: Boolean(ExpoPicoModule_1.default.swanRuntimeInitialized),
        os5RuntimeInitialized: Boolean(ExpoPicoModule_1.default.os5RuntimeInitialized),
        picoAppId: ExpoPicoModule_1.default.picoAppId ?? null,
        picoAppKey: ExpoPicoModule_1.default.picoAppKey ?? null,
        deviceModel: ExpoPicoModule_1.default.deviceModel ?? null,
    };
}
/**
 * Fetch runtime facts from PackageManager. Probes `hasSystemFeature`
 * for every feature in the merged manifest plus the ambient fallback
 * set, so the reducer can build a full declared-vs-available diff.
 */
async function readRuntimeFacts() {
    const [declaredFeatures, declaredPermissions] = await Promise.all([
        ExpoPicoModule_1.default.getDeclaredFeatures().catch(() => []),
        ExpoPicoModule_1.default.getDeclaredPermissions().catch(() => []),
    ]);
    const probeNames = new Set([...AMBIENT_FEATURE_PROBES]);
    for (const f of declaredFeatures) {
        if (f.name)
            probeNames.add(f.name);
    }
    const probes = await Promise.all(Array.from(probeNames).map(async (name) => {
        try {
            return [name, await ExpoPicoModule_1.default.hasSystemFeature(name)];
        }
        catch {
            return [name, false];
        }
    }));
    const systemFeatureHits = {};
    for (const [name, hit] of probes)
        systemFeatureHits[name] = hit;
    return { declaredFeatures, declaredPermissions, systemFeatureHits };
}
/**
 * Pure reducer. Given build-time and runtime facts, produce a
 * {@link PicoDiagnosticsReport}. Exported so tests can assert on the
 * classification without spinning up the native bridge.
 */
function buildDiagnosticsReport(build, runtime) {
    const findings = [];
    // ── Identity / platform ──────────────────────────────────────────
    // PICO identity only applies to PICO runtimes; the Meta `quest` flavor
    // never initializes the PICO Platform SDK.
    const isPicoRuntime = build.xrMode === 'pico-os5' || build.xrMode === 'pico-swan';
    if (isPicoRuntime && build.appType !== '2d' && !build.hasPlatformIdentity) {
        findings.push({
            id: 'identity.missing',
            // Same severity as the doctor's finding of this id. A report is only
            // ever built by an app that launched, so the missing identity did not
            // stop it; what it costs is the platform-service calls.
            severity: 'info',
            message: `Immersive build (xrMode=${build.xrMode}) has no platform identity. Account, achievements, IAP and the other platform-service calls will fail.`,
            hint: 'Set platformService.picoAppId (and picoAppKey) in your app.config plugin options.',
        });
    }
    if (build.xrMode === 'pico-swan' && !build.swanRuntimeInitialized) {
        findings.push({
            id: 'swan.uninitialized',
            severity: 'info',
            message: 'xrMode=pico-swan but PicoSwanRuntime.initialize has not run yet.',
            hint: 'Normal if you are reading diagnostics before MainApplication.onCreate resolves. ' +
                'If this persists, check that @expo-pico/core is autolinked (npx expo-modules-autolinking verify).',
        });
    }
    if (build.xrMode === 'pico-os5' && !build.os5RuntimeInitialized) {
        findings.push({
            id: 'os5.uninitialized',
            severity: 'info',
            message: 'xrMode=pico-os5 but PicoOs5Runtime.initialize has not run yet.',
        });
    }
    // ── Device / build match ─────────────────────────────────────────
    if (build.isPicoBuild && !build.isPicoDevice) {
        findings.push({
            id: 'build-device-mismatch',
            severity: 'warning',
            message: 'This is a PICO-flavor build running on a non-PICO device. ' +
                'System features will be absent; most PICO modules will return "SDK unavailable".',
        });
    }
    if (!build.isPicoBuild && build.isPicoDevice) {
        findings.push({
            id: 'mobile-on-pico-device',
            severity: 'warning',
            message: 'This is the mobile-flavor build running on PICO hardware. ' +
                'Consider building the pico flavor to get immersive features.',
        });
    }
    // ── Declared features vs. system feature availability ────────────
    const missing = [];
    for (const f of runtime.declaredFeatures) {
        const hit = runtime.systemFeatureHits[f.name];
        if (hit === false && f.required) {
            missing.push(f.name);
        }
    }
    for (const name of missing) {
        findings.push({
            id: `feature.missing:${name}`,
            severity: 'error',
            message: `Manifest requires feature "${name}" but the device does not report it.`,
            hint: 'Either flip the uses-feature declaration to android:required="false" in the plugin ' +
                'option for this feature, or drop the option if the app does not actually use it.',
        });
    }
    // Optional features declared but missing — warn (not error).
    for (const f of runtime.declaredFeatures) {
        if (f.required)
            continue;
        const hit = runtime.systemFeatureHits[f.name];
        if (hit === false) {
            findings.push({
                id: `feature.optional-missing:${f.name}`,
                severity: 'info',
                message: `Optional feature "${f.name}" declared but not reported by device.`,
                hint: 'Guard runtime usage of this feature with hasSystemFeature().',
            });
        }
    }
    // ── Permissions ──────────────────────────────────────────────────
    for (const p of runtime.declaredPermissions) {
        if (p.granted)
            continue;
        // Skip permissions that carry tools:node="remove" semantics — those
        // can appear in the declared list as ungranted but were explicitly
        // stripped by the PICO-flavor manifest.
        if (p.name.includes('READ_PHONE_STATE') || p.name.includes('CALL_'))
            continue;
        findings.push({
            id: `permission.ungranted:${p.name}`,
            severity: 'info',
            message: `Permission "${p.name}" declared but not yet granted.`,
            hint: 'Normal for runtime (dangerous) permissions. Call requestPermissionsAsync at the ' +
                'feature-use site before attempting to exercise the API that needs it.',
        });
    }
    // Stable ordering: severity (error > warning > info > ok), then id.
    findings.sort((a, b) => {
        const rank = (s) => s === 'error' ? 0 : s === 'warning' ? 1 : s === 'info' ? 2 : 3;
        const d = rank(a.severity) - rank(b.severity);
        return d !== 0 ? d : a.id.localeCompare(b.id);
    });
    return {
        summary: {
            hasError: findings.some((f) => f.severity === 'error'),
            hasWarning: findings.some((f) => f.severity === 'warning'),
            declaredFeatureCount: runtime.declaredFeatures.length,
            declaredPermissionCount: runtime.declaredPermissions.length,
            missingSystemFeatureCount: missing.length,
        },
        findings,
        raw: runtime,
    };
}
/**
 * End-to-end entry point. Reads build-time facts synchronously and
 * runtime facts asynchronously, then runs the pure reducer.
 */
async function getPicoDiagnostics() {
    const build = readBuildTimeFacts();
    const runtime = await readRuntimeFacts();
    return buildDiagnosticsReport(build, runtime);
}
/**
 * Pretty-print a report for logs. Single-line per finding, severity
 * prefixed, hint rendered on a follow-up line. Useful in a
 * `console.log` during development or as the body of a diagnostics UI
 * panel.
 */
function formatDiagnostics(report) {
    if (report.findings.length === 0) {
        return ('PICO diagnostics: no issues.\n' +
            `  declared features: ${report.summary.declaredFeatureCount}\n` +
            `  declared permissions: ${report.summary.declaredPermissionCount}`);
    }
    const lines = ['PICO diagnostics:'];
    for (const f of report.findings) {
        const prefix = f.severity === 'error'
            ? 'ERROR'
            : f.severity === 'warning'
                ? 'WARN '
                : f.severity === 'info'
                    ? 'info '
                    : 'ok   ';
        lines.push(`  [${prefix}] ${f.id} — ${f.message}`);
        if (f.hint)
            lines.push(`           ${f.hint}`);
    }
    return lines.join('\n');
}
function normalizeXrMode(value) {
    if (value === 'pico-os5' || value === 'pico-swan' || value === 'quest')
        return value;
    return 'mobile';
}
function normalizeAppType(value) {
    if (value === 'vr' || value === 'mr')
        return value;
    return '2d';
}
//# sourceMappingURL=diagnostics.js.map