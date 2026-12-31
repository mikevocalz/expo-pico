// Dependency and native-build invariants that an upgrade can break without
// failing a build on the machine that made it. docs/DEPENDENCY-AUDIT.md lists
// the versions these checks hold in place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import semver from 'semver';
import { ROOT, read, readJson, workspaces } from './lib/workspaces.mjs';

const example = workspaces.find(({ dir }) => dir === 'example');
const fromExample = createRequire(join(ROOT, 'example/package.json'));
const installed = (name) => readJson(fromExample.resolve(`${name}/package.json`)).version;
const internal = new Set(workspaces.map(({ manifest }) => manifest.name));
const externalDeps = ({ manifest }) =>
  Object.entries({ ...manifest.dependencies, ...manifest.devDependencies }).filter(
    ([name]) => !internal.has(name)
  );

// Two copies of any of these in one app means two native modules, two React
// renderers or two Nitro registries.
const SINGLE_VERSION = [
  'react',
  'react-native',
  'expo',
  'expo-modules-core',
  'react-native-nitro-modules',
  'nitro-core',
  'nitrogen',
  'react-native-get-random-values',
];

test('yarn.lock resolves one version of each package that must be single', () => {
  const versions = new Map();
  for (const block of read('yarn.lock').split(/\n{2,}/)) {
    const [header, ...body] = block.split('\n');
    const version = /^ {2}version "([^"]+)"/m.exec(body.join('\n'))?.[1];
    if (!version || header.startsWith('#')) continue;
    for (const spec of header.replace(/:$/, '').split(', ')) {
      const name = spec.replace(/^"|"$/g, '').replace(/(.)@.*$/, '$1');
      versions.set(name, (versions.get(name) ?? new Set()).add(version));
    }
  }
  for (const name of SINGLE_VERSION) {
    assert.deepEqual(
      [...(versions.get(name) ?? [])].length,
      1,
      `${name}: ${[...(versions.get(name) ?? [])].join(', ') || 'not in yarn.lock'}`
    );
  }
});

test('every workspace is on the same Expo SDK major', () => {
  const sdk = semver.major(installed('expo'));
  const isExpo = (name) => name === 'expo' || name.startsWith('expo-') || name.startsWith('@expo/');
  for (const workspace of workspaces) {
    for (const [name, range] of externalDeps(workspace).filter(([name]) => isExpo(name))) {
      assert.equal(semver.minVersion(range).major, sdk, `${workspace.dir}: ${name}@${range}`);
    }
  }
});

test('workspaces agree on the version of each external dependency', () => {
  const versions = new Map();
  for (const workspace of workspaces) {
    for (const [name, range] of externalDeps(workspace)) {
      // A git commit or a tarball URL is one exact version: itself.
      const version = semver.validRange(range) ? semver.minVersion(range).version : range;
      versions.set(name, (versions.get(name) ?? new Map()).set(version, workspace.dir));
    }
  }
  const split = [...versions]
    .filter(([, seen]) => seen.size > 1)
    .map(([name, seen]) => `${name}: ${[...seen].map(([v, dir]) => `${v} (${dir})`).join(', ')}`);
  assert.deepEqual(split, []);
});

test('the example satisfies every peer range of the @expo-pico packages it installs', () => {
  const options = { includePrerelease: true };
  const used = workspaces.filter(({ manifest }) => manifest.name in example.manifest.dependencies);
  assert.ok(used.length > 0, 'the example installs no workspace package');
  for (const { manifest } of used) {
    for (const [peer, range] of Object.entries(manifest.peerDependencies ?? {})) {
      let version;
      try {
        version = installed(peer);
      } catch {
        assert.ok(
          manifest.peerDependenciesMeta?.[peer]?.optional,
          `${manifest.name}: ${peer} is not installed`
        );
        continue;
      }
      assert.ok(
        semver.satisfies(version, range, options),
        `${manifest.name}: ${peer}@${version} is outside ${range}`
      );
    }
  }
});

test('each Android patch targets the installed version of its package', () => {
  for (const file of readdirSync(join(ROOT, 'scripts/patches/android'))) {
    const [, name, version] = /^(.+)@([^@]+)\.patch$/.exec(file);
    assert.equal(installed(name), version, file);
  }
});

// React Native's version catalog is what Expo's Gradle plugin puts on
// rootProject.ext, so it is what every app build really uses. The fallbacks in
// the packages' build.gradle apply to an app that sets none of them.
const catalog = Object.fromEntries(
  [
    ...read('node_modules/react-native/gradle/libs.versions.toml').matchAll(
      /^(\w+) = "([^"]+)"$/gm
    ),
  ].map(([, key, value]) => [key, value])
);
const gradleFiles = workspaces
  .map(({ dir }) => `${dir}/android/build.gradle`)
  .filter((file) => {
    try {
      return read(file).includes('safeExtGet');
    } catch {
      return false;
    }
  });

test('Gradle fallbacks in every package match the React Native version catalog', () => {
  assert.equal(gradleFiles.length, 11);
  const expected = {
    agpVersion: catalog.agp,
    kotlinVersion: catalog.kotlin,
    compileSdkVersion: catalog.compileSdk,
    minSdkVersion: catalog.minSdk,
    ndkVersion: catalog.ndkVersion,
  };
  for (const file of gradleFiles) {
    const gradle = read(file);
    for (const [key, value] of Object.entries(expected)) {
      const fallbacks = [
        ...gradle.matchAll(new RegExp(`safeExtGet\\('${key}', '?([^')]+)'?\\)`, 'g')),
      ];
      assert.ok(fallbacks.length > 0, `${file}: no ${key} fallback`);
      for (const [, fallback] of fallbacks) assert.equal(fallback, value, `${file}: ${key}`);
    }
    assert.match(
      gradle,
      /-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON/,
      `${file}: 16 KB page-size flag`
    );
  }
});

// A directory under android/src that Gradle does not know about is compiled
// into nothing, and the package still builds.
test('every Android source directory belongs to a source set Gradle compiles', () => {
  for (const file of gradleFiles) {
    const gradle = read(file);
    const listed = [...gradle.matchAll(/java\.srcDirs = \[([^\]]+)\]/g)].flatMap(([, dirs]) =>
      [...dirs.matchAll(/"src\/([^"]+)"/g)].map(([, dir]) => dir)
    );
    const flavors = /productFlavors \{([\s\S]*?)\n {4}\}/.exec(gradle)?.[1] ?? '';
    const known = new Set([
      'main',
      ...listed,
      ...[...flavors.matchAll(/^ {8}(\w+) \{/gm)].map(([, n]) => n),
    ]);
    for (const dir of readdirSync(join(ROOT, file, '../src'))) {
      assert.ok(known.has(dir), `${file}: src/${dir} is in no source set`);
    }
  }
});

// android.app.appfunctions (packages/expo-pico-core/android/src/appfunctions)
// is an API 36 package: it compiles only at compileSdk 36 or later, and runs
// behind an SDK_INT check because minSdk is 24.
test('compileSdk is high enough for the App Function service', () => {
  assert.ok(Number(catalog.compileSdk) >= 36, `compileSdk ${catalog.compileSdk}`);
  const service = read(
    'packages/expo-pico-core/android/src/appfunctions/PicoAppFunctionService.kt'
  );
  assert.match(service, /@RequiresApi\(36\)/);
});

test('CI installs the NDK the React Native version catalog names', () => {
  const ndks = [...read('.github/workflows/ci.yml').matchAll(/"ndk;([^"]+)"/g)].map(([, v]) => v);
  assert.ok(ndks.length > 0);
  assert.deepEqual([...new Set(ndks)], [catalog.ndkVersion]);
});

test('compileOnly SDK versions match the versions the config plugins add to the app', () => {
  const pps = read('packages/expo-pico-core/plugin/src/ppsArtifacts.ts');
  const base = /export const PPS_VERSION = '([^']+)'/.exec(pps)[1];
  const table = /PPS_SERVICE_VERSIONS[^=]*= \{([^}]+)\}/.exec(pps)[1];
  const services = Object.fromEntries(
    [...table.matchAll(/(\w+): '([^']+)'/g)].map(([, k, v]) => [k, v])
  );
  const spatial = /SPATIAL_SDK_VERSION = '([^']+)'/.exec(
    read('packages/expo-pico-spatial/plugin/src/withPicoSpatialSdkRuntime.ts')
  )[1];
  let checked = 0;
  for (const file of gradleFiles) {
    for (const [, group, artifact, version] of read(file).matchAll(
      /compileOnly "(com\.pico\.[\w.]+):([\w.-]+):([^"]+)"/g
    )) {
      const service = /^platform-service-(\w+)$/.exec(artifact)?.[1];
      const expected = group.startsWith('com.pico.spatial')
        ? spatial
        : service
          ? services[service]
          : base;
      assert.equal(version, expected, `${file}: ${group}:${artifact}`);
      checked++;
    }
  }
  assert.ok(checked >= 20, `only ${checked} compileOnly coordinates found`);
});
