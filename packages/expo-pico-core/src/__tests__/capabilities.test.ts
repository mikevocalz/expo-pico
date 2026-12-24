/**
 * Capability runtime TS layer.
 *
 * Verifies the `capabilities.*` umbrella + per-domain helpers forward to the
 * native module, pass its coded rejections through, and degrade to the
 * documented null / empty shapes when the native reports absence.
 *
 * The native object here is a fake. The Kotlin side is covered by the JVM
 * tests under android/src/test and compiled by the example builds in CI.
 */

const mockModule = {
  declaredCapabilities: {
    handTracking: true,
    passthrough: true,
    sceneUnderstanding: false,
    eyeTracking: false,
    faceTracking: false,
    bodyTracking: false,
    spatialAudio: false,
    foveatedRendering: false,
    highSamplingRateSensors: true,
    boundary: false,
    sceneMesh: false,
    picoSenseController: false,
    motionTracker: false,
    controllerHaptics: false,
    openXrLoader: true,
    ndkAbiFilters: true,
    developerTools: false,
    entitlementCheck: false,
  },
  declaredRefreshRates: [72, 90],
  declaredTargetDevices: ['pico-4-ultra', 'swan'],

  getCapabilitySnapshot: jest.fn(async () => [
    {
      name: 'eyeTracking',
      declared: true,
      systemFeature: 'pico.hardware.eyetracking',
      systemFeatureAvailable: false,
      sdkClassFound: null,
      sdkAvailable: false,
      fullyAvailable: false,
    },
  ]),
  isCapabilityAvailable: jest.fn(async () => false),

  getSupportedRefreshRates: jest.fn(async () => [72, 90, 120]),
  setFoveationLevel: jest.fn(async (_level: string) => true),
  setPassthroughEnabled: jest.fn(async () => true),
  isPassthroughActive: jest.fn(async () => false),

  enableHandTracking: jest.fn(async () => true),
  disableHandTracking: jest.fn(async () => true),

  triggerHaptic: jest.fn(async () => true),

  getHighRateSensors: jest.fn(async () => [
    {
      type: 'gyroscope',
      vendor: 'STMicro',
      name: 'LSM6DSO',
      maxHz: 500,
      minDelayMicros: 2000,
    },
  ]),
};

jest.mock('react-native-nitro-modules', () => ({
  NitroModules: {
    // Nitro V1: `new PicoCore()` / `new PicoRuntime()` resolve the class
    // through getHybridClass; a constructor returning the mock stands in.
    getHybridClass: jest.fn(
      () =>
        function () {
          return mockModule;
        }
    ),
  },
}));

import {
  capabilities,
  getCapabilitySnapshot,
  getDeclaredCapabilities,
  getDeclaredRefreshRates,
  getDeclaredTargetDevices,
  isCapabilityAvailable,
} from '../index';

describe('declared capabilities mirror', () => {
  it('returns the prebuild-declared flags', () => {
    const caps = getDeclaredCapabilities();
    expect(caps.handTracking).toBe(true);
    expect(caps.passthrough).toBe(true);
    expect(caps.eyeTracking).toBe(false);
    expect(caps.highSamplingRateSensors).toBe(true);
    expect(caps.ndkAbiFilters).toBe(true);
  });

  it('returns declared refresh rates in order', () => {
    expect(getDeclaredRefreshRates()).toEqual([72, 90]);
  });

  it('returns declared target devices in order', () => {
    expect(getDeclaredTargetDevices()).toEqual(['pico-4-ultra', 'swan']);
  });

  it('gracefully handles a missing declaredCapabilities field', () => {
    const saved = mockModule.declaredCapabilities;
    mockModule.declaredCapabilities = undefined as never;
    const caps = getDeclaredCapabilities();
    // Every key must still be present + false so consumers can destructure.
    expect(caps.handTracking).toBe(false);
    expect(caps.eyeTracking).toBe(false);
    expect(caps.openXrLoader).toBe(false);
    mockModule.declaredCapabilities = saved;
  });
});

describe('getCapabilitySnapshot', () => {
  it('forwards the native snapshot', async () => {
    const snap = await getCapabilitySnapshot();
    expect(snap).toHaveLength(1);
    expect(snap[0].name).toBe('eyeTracking');
    expect(snap[0].fullyAvailable).toBe(false);
  });

  it('returns empty when native returns null', async () => {
    mockModule.getCapabilitySnapshot.mockResolvedValueOnce(
      null as unknown as ReturnType<typeof mockModule.getCapabilitySnapshot> extends Promise<
        infer T
      >
        ? T
        : never
    );
    const snap = await getCapabilitySnapshot();
    expect(snap).toEqual([]);
  });
});

describe('isCapabilityAvailable', () => {
  it('forwards the native boolean result', async () => {
    mockModule.isCapabilityAvailable.mockResolvedValueOnce(true as unknown as false);
    expect(await isCapabilityAvailable('handTracking')).toBe(true);
  });

  it('returns null when native returns null (unknown capability name)', async () => {
    mockModule.isCapabilityAvailable.mockResolvedValueOnce(null as unknown as false);
    expect(await isCapabilityAvailable('eyeTracking')).toBeNull();
  });
});

describe('capabilities.display', () => {
  it('returns the declared refresh rates', async () => {
    expect(await capabilities.display.getSupportedRefreshRates()).toEqual([72, 90, 120]);
  });

  it('forwards foveation setter', async () => {
    expect(await capabilities.display.setFoveationLevel('high')).toBe(true);
    expect(mockModule.setFoveationLevel).toHaveBeenCalledWith('high');
  });

  it('passes through NOT_SUPPORTED from a renderer without setFoveationLevel', async () => {
    mockModule.setFoveationLevel.mockRejectedValueOnce(
      new Error(
        'java.lang.UnsupportedOperationException: NOT_SUPPORTED: this build of the Viro renderer has no ViroViewOpenXR.setFoveationLevel.'
      )
    );
    await expect(capabilities.display.setFoveationLevel('dynamic')).rejects.toThrow(
      /NOT_SUPPORTED: /
    );
  });

  it('forwards passthrough toggle', async () => {
    expect(await capabilities.display.setPassthroughEnabled(true)).toBe(true);
    expect(mockModule.setPassthroughEnabled).toHaveBeenCalledWith(true);
  });

  it('returns passthrough state', async () => {
    expect(await capabilities.display.isPassthroughActive()).toBe(false);
  });
});

describe('capabilities.hand', () => {
  it('enable turns the renderer hand tracking on', async () => {
    expect(await capabilities.hand.enable()).toBe(true);
    expect(mockModule.enableHandTracking).toHaveBeenCalledTimes(1);
  });

  it('disable turns it off', async () => {
    expect(await capabilities.hand.disable()).toBe(true);
    expect(mockModule.disableHandTracking).toHaveBeenCalledTimes(1);
  });

  it('enable passes through SERVICE_UNAVAILABLE outside the immersive scene', async () => {
    mockModule.enableHandTracking.mockRejectedValueOnce(
      new Error(
        'java.lang.IllegalStateException: SERVICE_UNAVAILABLE: no immersive Viro view right now.'
      )
    );
    await expect(capabilities.hand.enable()).rejects.toThrow(/SERVICE_UNAVAILABLE: /);
  });
});

describe('capabilities.controllers', () => {
  it('triggerHaptic forwards amplitude and duration', async () => {
    await capabilities.controllers.triggerHaptic('right', 0.8, 40);
    expect(mockModule.triggerHaptic).toHaveBeenCalledWith('right', 0.8, 40);
  });
});

describe('capabilities.sensors', () => {
  it('returns the high-rate sensor list', async () => {
    const list = await capabilities.sensors.getHighRate();
    expect(list).toHaveLength(1);
    expect(list[0].type).toBe('gyroscope');
    expect(list[0].maxHz).toBe(500);
  });

  it('returns empty when native returns null', async () => {
    mockModule.getHighRateSensors.mockResolvedValueOnce(
      null as unknown as Awaited<ReturnType<typeof mockModule.getHighRateSensors>>
    );
    expect(await capabilities.sensors.getHighRate()).toEqual([]);
  });
});

describe('capabilities umbrella', () => {
  it('exposes the implemented domains and nothing else', () => {
    expect(Object.keys(capabilities).sort()).toEqual([
      'controllers',
      'display',
      'getDeclared',
      'getDeclaredRefreshRates',
      'getDeclaredTargetDevices',
      'getSnapshot',
      'hand',
      'isAvailable',
      'sensors',
    ]);
    expect(Object.keys(capabilities.hand).sort()).toEqual(['disable', 'enable']);
    expect(Object.keys(capabilities.controllers)).toEqual(['triggerHaptic']);
    expect(Object.keys(capabilities.display).sort()).toEqual([
      'getSupportedRefreshRates',
      'isPassthroughActive',
      'setFoveationLevel',
      'setPassthroughEnabled',
    ]);
  });
});
