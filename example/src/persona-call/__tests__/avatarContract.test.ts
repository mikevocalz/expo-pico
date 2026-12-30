import {
  checkPersonaManifest,
  createFixtureAnimator,
  describeAsset,
  recordedFrames,
} from '../avatarContract';

const validManifest = () => ({
  version: 1,
  format: 'ply',
  upAxis: 'y-up',
  splatCount: 120000,
  shDegree: 1,
  splats: { bytes: 12_000_000, sha256: 'a'.repeat(64) },
  rig: { bytes: 400_000, sha256: 'b'.repeat(64) },
  alignment: { scale: 1, rotation: [0, 0, 0, 1], translation: [0, 0, 0] },
  targets: { androidXR: { backend: 'openxr-vulkan', splatBudget: 300000, shDegree: 1 } },
});

it('accepts a well-formed persona manifest', () => {
  expect(checkPersonaManifest(validManifest()).ok).toBe(true);
});

it.each([
  ['non-object', 42],
  ['bad version', { ...validManifest(), version: 2 }],
  ['bad format', { ...validManifest(), format: 'obj' }],
  ['no splats', { ...validManifest(), splatCount: 0 }],
  ['bad splats hash', { ...validManifest(), splats: { bytes: 1, sha256: 'nope' } }],
  ['missing rig', { ...validManifest(), rig: undefined }],
  ['non-unit rotation', { ...validManifest(), alignment: { rotation: [1, 1, 1, 1] } }],
  ['no androidXR target', { ...validManifest(), targets: {} }],
])('rejects %s', (_label, manifest) => {
  expect(checkPersonaManifest(manifest).ok).toBe(false);
});

it('labels the missing-asset state honestly', () => {
  expect(describeAsset('missing')).toBe('Awaiting avatar asset');
  expect(describeAsset('invalid', 'bad rig payload')).toBe('Avatar rejected: bad rig payload');
  expect(describeAsset('loaded')).toBe('Avatar live');
});

it('the fixture records frames and gates non-monotonic time', () => {
  const a = createFixtureAnimator();
  expect(a.visual).toBe('none');
  expect(a.apply({ seconds: 1 })).toBe(true);
  expect(a.apply({ seconds: 0.5 })).toBe(false); // went backwards — dropped
  expect(a.apply({ seconds: 2 })).toBe(true);
  expect(recordedFrames(a).map((f) => f.seconds)).toEqual([1, 2]);
});

it('the fixture survives tracking loss and disposal', () => {
  const a = createFixtureAnimator();
  a.apply({ seconds: 1 });
  a.trackingLost();
  expect(a.apply({ seconds: 2 })).toBe(true);
  a.dispose();
  expect(a.apply({ seconds: 3 })).toBe(false);
});
