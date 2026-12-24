// Full Space, the space-state listener and window properties through a fake
// PicoSpatial HybridObject. Each test loads a fresh module copy; see
// windowContainer.test.ts for why.

import { PicoErrorCode } from '@expo-pico/platform-service-common';

type Api = typeof import('../index');
type StateListener = (state: string) => void;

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

const LIMITS = { minWidthDp: 320, maxWidthDp: 2560, minHeightDp: 240, maxHeightDp: 1440 };

function fakeNative(overrides: Record<string, unknown> = {}) {
  const listeners = new Map<number, StateListener>();
  let nextId = 0;
  return {
    native: {
      getSpaceState: () => 'shared-space',
      addSpaceStateListener: (listener: StateListener) => {
        nextId += 1;
        listeners.set(nextId, listener);
        return nextId;
      },
      removeListener: (id: number) => listeners.delete(id),
      requestFullSpace: jest.fn(() => Promise.resolve()),
      exitFullSpace: jest.fn(() => Promise.resolve()),
      getWindowContainerConstraints: jest.fn(() => LIMITS),
      setWindowContainerProperties: jest.fn(() => Promise.resolve()),
      ...overrides,
    },
    emit: (state: string) => listeners.forEach((listener) => listener(state)),
  };
}

// Nitro rejects a Kotlin Promise with the throwable's toString().
const rejection = (message: string) => () =>
  Promise.reject(new Error(`java.lang.IllegalStateException: ${message}`));

afterEach(() => {
  jest.dontMock('react-native-nitro-modules');
});

describe('requestFullSpace', () => {
  it('resolves when the native request does', async () => {
    const fake = fakeNative();
    await expect(loadWithNative(fake.native).requestFullSpace()).resolves.toBeUndefined();
    expect(fake.native.requestFullSpace).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['PERMISSION_DENIED: the OS answered OpenResult.NotAllowed', PicoErrorCode.PERMISSION_DENIED],
    ['UNKNOWN: the OS answered OpenResult.Failure, result code 2.', PicoErrorCode.UNKNOWN],
    ['CANCELLED: a newer requestFullSpace call replaced this one', PicoErrorCode.CANCELLED],
    ['NOT_SPATIAL_PLATFORM: cannot run here', PicoErrorCode.NOT_SUPPORTED],
    ['SDK_NOT_LINKED: cannot run here', PicoErrorCode.SERVICE_UNAVAILABLE],
    ['NO_ACTIVITY: needs a foreground activity', PicoErrorCode.INITIALIZATION_FAILED],
  ])('maps the native rejection "%s"', async (message, code) => {
    const api = loadWithNative(fakeNative({ requestFullSpace: rejection(message) }).native);
    await expect(api.requestFullSpace()).rejects.toMatchObject({ code });
  });
});

describe('exitFullSpace', () => {
  it('rejects with the mapped code when the SDK refuses to close the Stage', async () => {
    const api = loadWithNative(
      fakeNative({ exitFullSpace: rejection('UNKNOWN: closeSpatialContainer returned false') })
        .native
    );
    await expect(api.exitFullSpace()).rejects.toMatchObject({ code: PicoErrorCode.UNKNOWN });
  });
});

describe('space state', () => {
  it('reads the live native value', () => {
    const api = loadWithNative(fakeNative({ getSpaceState: () => 'full-space' }).native);
    expect(api.getSpaceState()).toBe('full-space');
  });

  it('delivers changes until the subscription is removed', () => {
    const fake = fakeNative();
    const states: string[] = [];
    const subscription = loadWithNative(fake.native).addSpaceStateListener((s) => states.push(s));

    fake.emit('full-space');
    subscription.remove();
    fake.emit('shared-space');

    expect(states).toEqual(['full-space']);
  });
});

describe('setWindowContainerProperties', () => {
  it('passes a size inside the OS limits to native', async () => {
    const fake = fakeNative();
    const props = { widthDp: 960, heightDp: 720, minimized: false };
    await loadWithNative(fake.native).setWindowContainerProperties(props);
    expect(fake.native.setWindowContainerProperties).toHaveBeenCalledWith(props);
  });

  it.each([
    ['nothing to change', {}],
    ['a width without a height', { widthDp: 960 }],
    ['a fractional size', { widthDp: 960.5, heightDp: 720 }],
    ['a width above the OS maximum', { widthDp: 4000, heightDp: 720 }],
    ['a height below the OS minimum', { widthDp: 960, heightDp: 100 }],
  ])('rejects %s without calling native', async (_what, props) => {
    const fake = fakeNative();
    await expect(
      loadWithNative(fake.native).setWindowContainerProperties(props)
    ).rejects.toMatchObject({ code: PicoErrorCode.INVALID_ARGUMENT });
    expect(fake.native.setWindowContainerProperties).not.toHaveBeenCalled();
  });

  it('maps the native rejection when the SDK holds no container', async () => {
    const api = loadWithNative(
      fakeNative({
        getWindowContainerConstraints: () => undefined,
        setWindowContainerProperties: rejection('NOT_FOUND: Cannot find a SpatialContainer'),
      }).native
    );
    await expect(api.setWindowContainerProperties({ minimized: true })).rejects.toMatchObject({
      code: PicoErrorCode.NOT_FOUND,
    });
  });
});
