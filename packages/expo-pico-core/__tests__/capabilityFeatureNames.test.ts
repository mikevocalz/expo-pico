import * as fs from 'fs';
import * as path from 'path';

import { PICO_FEATURES } from '../plugin/src/constants';
import { PICO_EYE_TRACKING_FEATURES } from '../src/eyeTrackingPermission';

// The plugin writes these uses-feature names and the Kotlin snapshot asks the
// device for them. The two lists live in different languages, so read the
// Kotlin source and compare.

const nitro = (file: string) =>
  fs.readFileSync(path.join(__dirname, '..', 'android', 'src', 'nitro', file), 'utf8');

const FEATURES = nitro('PicoCapabilityName+systemFeatures.kt');
const IMPLEMENTED = nitro('PicoCapabilityName+isImplemented.kt');

function kotlinFeatures(capability: string): string[] {
  const list = new RegExp(`\\.${capability} ->\\s*listOf\\(([^)]*)\\)`).exec(FEATURES);
  return [...(list?.[1] ?? '').matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

describe('capability feature names', () => {
  it.each([
    ['HANDTRACKING', PICO_FEATURES.HAND_TRACKING],
    ['PASSTHROUGH', PICO_FEATURES.PASSTHROUGH],
    ['SCENEUNDERSTANDING', PICO_FEATURES.SCENE_UNDERSTANDING],
    ['EYETRACKING', PICO_FEATURES.EYE_TRACKING],
    ['FACETRACKING', PICO_FEATURES.FACE_TRACKING],
    ['BODYTRACKING', PICO_FEATURES.BODY_TRACKING],
    ['BOUNDARY', PICO_FEATURES.BOUNDARY],
    ['SCENEMESH', PICO_FEATURES.SCENE_MESH],
    ['PICOSENSECONTROLLER', PICO_FEATURES.CONTROLLER],
    ['MOTIONTRACKER', PICO_FEATURES.CONTROLLER_MOTION_TRACKER],
    ['SPATIALAUDIO', PICO_FEATURES.SPATIAL_AUDIO],
    ['FOVEATEDRENDERING', PICO_FEATURES.FOVEATION],
    ['CONTROLLERHAPTICS', PICO_FEATURES.CONTROLLER_HAPTIC],
  ])('%s checks the name the plugin writes, first', (capability, feature) => {
    expect(kotlinFeatures(capability)[0]).toBe(feature);
  });

  it('eye tracking accepts the same names in Kotlin and TypeScript', () => {
    expect(kotlinFeatures('EYETRACKING')).toEqual([...PICO_EYE_TRACKING_FEATURES]);
  });
});

describe('capabilities without native code', () => {
  it('only these capabilities can be reported as fully available', () => {
    const branches = [
      ...IMPLEMENTED.matchAll(/((?:PicoCapabilityName\.\w+,?\s*)+)-> (true|false)/g),
    ];
    const named = (value: string) =>
      branches
        .filter((branch) => branch[2] === value)
        .flatMap((branch) => [...branch[1].matchAll(/\.(\w+)/g)].map((m) => m[1]));

    expect(named('true').sort()).toEqual([
      'CONTROLLERHAPTICS',
      'DEVELOPERTOOLS',
      'ENTITLEMENTCHECK',
      'FOVEATEDRENDERING',
      'HANDTRACKING',
      'HIGHSAMPLINGRATESENSORS',
      'OPENXRLOADER',
      'PASSTHROUGH',
    ]);
    expect(named('false')).toHaveLength(9);
  });

  it('every Viro-backed capability reads the linked renderer build', () => {
    const viro = nitro('PicoCapabilityName+viroMethod.kt');
    for (const name of ['PASSTHROUGH', 'CONTROLLERHAPTICS', 'HANDTRACKING', 'FOVEATEDRENDERING']) {
      expect(viro).toMatch(new RegExp(`PicoCapabilityName\\.${name} -> ViroXrMethod\\.\\w+`));
    }
    expect(nitro('HybridPicoCore.kt')).toMatch(
      /name\.viroMethod\?\.let \{ ViroXrSession\.has\(it\) \}/
    );
  });

  it('the runtime has no method that rejects as unimplemented', () => {
    expect(nitro('HybridPicoRuntime.kt')).not.toMatch(/NOT_IMPLEMENTED/);
  });

  it('the snapshot gates fullyAvailable on it', () => {
    expect(nitro('HybridPicoCore.kt')).toMatch(/fullyAvailable = name\.isImplemented && declared/);
  });
});
