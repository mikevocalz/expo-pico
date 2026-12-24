import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findUnbackedSurface } from './lib/unbacked-surface.mjs';

const KT = 'packages/expo-pico-social/android/src/nitro/HybridPicoSocial.kt';
const TS = 'packages/expo-pico-social/src/index.ts';

test('a rejection path in a service package is a finding', () => {
  const kotlin = 'fun blockUser() = Promise.rejected(Error("NOT_IN_PPS_1_0: blockUser"))';
  assert.equal(findUnbackedSurface(KT, kotlin).length, 1);
  assert.equal(findUnbackedSurface(TS, "throw notImplemented('NOT_IMPLEMENTED')").length, 1);
});

test('a listener that never subscribes is a finding, a native-absent fallback is not', () => {
  const dead = 'export function addInviteReceivedListener(_l) {\n  return NULL_SUBSCRIPTION;\n}';
  const real =
    'export function addLaunchDetailsListener(l) {\n' +
    '  if (!hybrid?.available) return NULL_SUBSCRIPTION;\n' +
    '  return subscribe(hybrid, l);\n}';
  assert.equal(findUnbackedSurface(TS, dead).length, 1);
  assert.deepEqual(findUnbackedSurface(TS, real), []);
});

test('expo-pico-core is held to the rule', () => {
  const kotlin = 'fun getEyePose() = Promise.rejected(Error("NOT_IMPLEMENTED: getEyePose"))';
  const file = 'packages/expo-pico-core/android/src/nitro/HybridPicoRuntime.kt';
  assert.equal(findUnbackedSurface(file, kotlin).length, 1);
});

test('comments, tests and out-of-scope packages are ignored', () => {
  assert.deepEqual(findUnbackedSurface(KT, '// was NOT_IN_PPS_1_0 before 3.0'), []);
  const rejecting = 'throw new Error("NOT_IMPLEMENTED")';
  assert.deepEqual(
    findUnbackedSurface('packages/expo-pico-social/src/__tests__/x.test.ts', rejecting),
    []
  );
  assert.deepEqual(findUnbackedSurface('packages/expo-pico-template/src/index.ts', rejecting), []);
});

test('app-kit is held to the rule, with its NULL_SUB spelling', () => {
  const file = 'packages/expo-pico-app-kit/src/picoSpatial.ts';
  const dead = 'export function onFace(_cb) {\n  return NULL_SUB;\n}';
  const real =
    'export function onGaze(cb) {\n' +
    '  const sub = spatial()?.addEyeGazeListener?.(cb);\n' +
    '  return sub ? sub : NULL_SUB;\n}';
  assert.equal(findUnbackedSurface(file, dead).length, 1);
  assert.deepEqual(findUnbackedSurface(file, real), []);
});
