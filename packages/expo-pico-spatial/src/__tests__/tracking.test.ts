// Eye gaze and body tracking through a fake PicoSpatial HybridObject that
// keeps listeners by id and fires frames on demand, the way the Kotlin
// tracking bridge does. Each test loads a fresh module copy; see
// windowContainer.test.ts for why.

import { PicoErrorCode } from '@expo-pico/platform-service-common';

type Api = typeof import('../index');
type Listener = (...args: unknown[]) => void;

function loadWithNative(native: Record<string, unknown>): Api {
  let api: Api | undefined;
  jest.isolateModules(() => {
    jest.doMock('react-native-nitro-modules', () => ({
      NitroModules: {
        getHybridClass: () =>
          function PicoSpatial() {
            return native;
          },
      },
    }));
    api = require('../index');
  });
  return api!;
}

function fakeNative(overrides: Record<string, unknown> = {}) {
  const listeners = new Map<number, Listener>();
  let nextId = 0;
  const add = (listener: Listener) => {
    nextId += 1;
    listeners.set(nextId, listener);
    return nextId;
  };
  return {
    native: {
      getEyeGazeSupportState: () => 'supported',
      getBodyTrackingSupportState: () => 'supported',
      getGazeSnapshot: () => Promise.resolve(undefined),
      addGazeListener: add,
      addBodyListener: add,
      removeListener: (id: number) => listeners.delete(id),
      ...overrides,
    },
    fire: (...frame: unknown[]) => listeners.forEach((listener) => listener(...frame)),
    listenerCount: () => listeners.size,
  };
}

const GAZE = {
  position: { x: 0, y: 1.6, z: 0 },
  rotation: { x: 0, y: 0, z: 0, w: 1 },
  direction: { x: 0, y: 0, z: -1 },
  timestamp: 42,
};

afterEach(() => {
  jest.dontMock('react-native-nitro-modules');
});

describe('eye gaze', () => {
  it('delivers frames to a gaze listener until it is removed', () => {
    const fake = fakeNative();
    const api = loadWithNative(fake.native);
    const frames: unknown[] = [];

    const subscription = api.addGazeListener((gaze) => frames.push(gaze));
    fake.fire(GAZE);
    expect(frames).toEqual([GAZE]);

    subscription.remove();
    fake.fire(GAZE);
    expect(frames).toHaveLength(1);
    expect(fake.listenerCount()).toBe(0);
  });

  it('removes only the listener whose subscription was removed', () => {
    const fake = fakeNative();
    const api = loadWithNative(fake.native);
    const first = jest.fn();
    const second = jest.fn();

    api.addGazeListener(first).remove();
    api.addGazeListener(second);
    fake.fire(GAZE);

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('returns the latest frame from getGazeSnapshot when supported', async () => {
    const fake = fakeNative({ getGazeSnapshot: () => Promise.resolve(GAZE) });
    await expect(loadWithNative(fake.native).getGazeSnapshot()).resolves.toEqual(GAZE);
  });

  it.each([
    ['without-permission', PicoErrorCode.PERMISSION_DENIED],
    ['not-in-full-space', PicoErrorCode.NOT_SUPPORTED],
    ['device-not-supported', PicoErrorCode.NOT_SUPPORTED],
    ['sdk-not-linked', PicoErrorCode.SERVICE_UNAVAILABLE],
  ])('rejects getGazeSnapshot with the support state when it is %s', async (state, code) => {
    const getGazeSnapshot = jest.fn();
    const fake = fakeNative({ getEyeGazeSupportState: () => state, getGazeSnapshot });
    const api = loadWithNative(fake.native);

    expect(api.getEyeGazeSupportState()).toBe(state);
    expect(api.isEyeGazeAvailable()).toBe(false);
    const error = await api.getGazeSnapshot().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(api.TrackingUnavailableError);
    expect(error).toMatchObject({ supportState: state, code });
    expect(getGazeSnapshot).not.toHaveBeenCalled();
  });

  it('reports a binary without the support-state call as native-module-unavailable', () => {
    const fake = fakeNative({ getEyeGazeSupportState: undefined });
    const api = loadWithNative(fake.native);
    expect(api.getEyeGazeSupportState()).toBe('native-module-unavailable');
    expect(api.isEyeGazeAvailable()).toBe(false);
  });
});

describe('body tracking', () => {
  it('delivers named joints and the timestamp until the listener is removed', () => {
    const fake = fakeNative();
    const api = loadWithNative(fake.native);
    const frames: unknown[] = [];
    const joint = {
      name: 'left-wrist',
      position: { x: 1, y: 2, z: 3 },
      rotation: { x: 0, y: 0, z: 0, w: 1 },
    };

    const subscription = api.addBodyListener((joints, timestamp) =>
      frames.push({ joints, timestamp })
    );
    fake.fire([joint], 7);
    expect(frames).toEqual([
      {
        joints: [{ name: 'left-wrist', position: [1, 2, 3], rotation: [0, 0, 0, 1] }],
        timestamp: 7,
      },
    ]);

    subscription.remove();
    fake.fire([joint], 8);
    expect(frames).toHaveLength(1);
  });

  it('is available only while the provider reports supported', () => {
    const supported = loadWithNative(fakeNative().native);
    expect(supported.isBodyTrackingAvailable()).toBe(true);

    const blocked = loadWithNative(
      fakeNative({ getBodyTrackingSupportState: () => 'device-not-supported' }).native
    );
    expect(blocked.getBodyTrackingSupportState()).toBe('device-not-supported');
    expect(blocked.isBodyTrackingAvailable()).toBe(false);
  });
});
