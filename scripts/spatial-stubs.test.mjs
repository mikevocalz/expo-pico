// @expo-pico/spatial ships no stubs: every export calls PICO Spatial SDK 6 or
// reads the runtime. A NOT_IMPLEMENTED rejection in its sources means one came
// back.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const SOURCE_DIRS = [
  'packages/expo-pico-spatial/android/src/nitro',
  'packages/expo-pico-spatial/src',
];

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return /\.(kt|java|ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

test('@expo-pico/spatial sources contain no NOT_IMPLEMENTED stub', () => {
  const files = SOURCE_DIRS.flatMap((dir) => sourceFiles(join(root, dir)));
  assert.ok(files.length > 0, 'no spatial sources found; the paths in this test are stale');
  const offenders = files.filter((file) => readFileSync(file, 'utf8').includes('NOT_IMPLEMENTED'));
  assert.deepEqual(
    offenders.map((file) => relative(root, file)),
    []
  );
});
