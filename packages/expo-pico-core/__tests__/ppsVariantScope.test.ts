import { PPS_GROUP, PPS_UNUSED_NATIVE_LIBRARIES } from '../plugin/src/ppsArtifacts';
import { renderAppGradle } from './support/appBuildGradle';

/**
 * `xrMode` and `buildVariant` are independent options. A `pico-os5` app
 * built as `dual` still produces `mobileDebug`, `mobileRelease` and the
 * `quest*` variants, and a plain `implementation` declaration lands on all
 * of them. The PICO Platform Service SDK belongs to the PICO flavors only.
 */

/** Drop the `constraints { }` sub-block, which is deliberately unscoped. */
function withoutConstraints(gradle: string): string {
  return gradle.replace(/ {4}constraints \{[\s\S]*?\n {4}\}\n/g, '');
}

function declarations(gradle: string): string[] {
  return withoutConstraints(gradle)
    .split('\n')
    .filter((line) => line.includes(`"${PPS_GROUP}:`) || line.includes('fileTree('))
    .map((line) => line.trim());
}

describe('PICO Platform Service SDK is scoped to the PICO flavors', () => {
  it('declares nothing on the bare implementation configuration for a dual build', async () => {
    const out = await renderAppGradle({ xrMode: 'pico-os5', buildVariant: 'dual' });
    for (const line of declarations(out)) {
      expect(line.startsWith('implementation ')).toBe(false);
    }
  });

  it('declares every service and the libs fileTree on both PICO flavors for a dual build', async () => {
    const out = await renderAppGradle({ xrMode: 'pico-os5', buildVariant: 'dual' });
    for (const configuration of ['picoImplementation', 'dualImplementation']) {
      expect(out).toContain(`    ${configuration} "${PPS_GROUP}:platform-service-auth:`);
      expect(out).toContain(`    ${configuration} fileTree(`);
    }
  });

  it('omits dualImplementation for a pico build, where the dual flavor does not exist', async () => {
    const out = await renderAppGradle({ xrMode: 'pico-os5', buildVariant: 'pico' });
    expect(out).toContain(`    picoImplementation "${PPS_GROUP}:platform-service-auth:`);
    expect(out).not.toContain('dualImplementation');
    for (const line of declarations(out)) {
      expect(line.startsWith('implementation ')).toBe(false);
    }
  });

  it('falls back to implementation when no device flavors are generated', async () => {
    // `buildVariant: 'mobile'` emits `missingDimensionStrategy` instead of
    // productFlavors, so `picoImplementation` would not resolve.
    const out = await renderAppGradle({ xrMode: 'pico-os5', buildVariant: 'mobile' });
    expect(out).not.toContain('picoImplementation');
    expect(out).toContain(`    implementation "${PPS_GROUP}:platform-service-auth:`);
  });

  it('keeps the version constraints unscoped so the pin covers every variant', async () => {
    const out = await renderAppGradle({ xrMode: 'pico-os5', buildVariant: 'dual' });
    expect(out).toMatch(
      / {4}constraints \{\n(?: {8}implementation "com\.pico\.pps:[^\n]*\n)+ {4}\}/
    );
  });
});

describe('the PPS loader that nothing loads stays out of the APK', () => {
  const EXCLUDE = 'variant.packaging.jniLibs.excludes.addAll(["**/libpxrplatformloader.so"])';
  const PICO_VARIANTS =
    'if (variant.productFlavors.any { it.first == "device" && it.second in ["pico", "dual"] })';

  it('excludes only the loader without JNI exports, never the one PicoJNI loads', () => {
    expect(PPS_UNUSED_NATIVE_LIBRARIES).toEqual(['libpxrplatformloader.so']);
  });

  it.each(['pico', 'dual'] as const)('scopes the exclude to PICO variants for %s', async (v) => {
    const out = await renderAppGradle({ xrMode: 'pico-os5', buildVariant: v });
    expect(out).toContain(`${PICO_VARIANTS} {\n            ${EXCLUDE}`);
    expect(out).not.toContain('libpxrplatformloader4j');
  });

  it('applies to every variant when no device flavors are generated', async () => {
    const out = await renderAppGradle({ xrMode: 'pico-os5', buildVariant: 'mobile' });
    expect(out).toContain(EXCLUDE);
    expect(out).not.toContain(PICO_VARIANTS);
  });

  it('writes nothing for a mobile app, which has no PPS dependencies', async () => {
    const out = await renderAppGradle({ xrMode: 'mobile', buildVariant: 'mobile' });
    expect(out).not.toContain('libpxrplatformloader');
  });

  it('is written once across repeated prebuilds', async () => {
    const once = await renderAppGradle({ xrMode: 'pico-os5', buildVariant: 'pico' });
    const twice = await renderAppGradle({ xrMode: 'pico-os5', buildVariant: 'pico' }, once);
    expect(twice.split(EXCLUDE).length - 1).toBe(1);
  });
});
