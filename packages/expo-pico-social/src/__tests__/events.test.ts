// Event wiring for @expo-pico/social against PPS 1.x.
//
// PPS 1.x pushes launch-intent changes only (ISocialClient.
// setLaunchIntentChangeCallback), so addLaunchDetailsListener is the one
// listener this package has.
//
// The generated `#nitro/PicoSocial` module caches the class getHybridClass
// returns, so the mock hands out one constructor for the whole file and each
// test swaps the instance it produces through `__setHybrid`.
jest.mock('react-native-nitro-modules', () => {
  let current: object | null = null;
  function PicoSocial() {
    if (current === null) throw new Error('HybridObject not available in test environment');
    return current;
  }
  return {
    __setHybrid: (hybrid: object | null) => {
      current = hybrid;
    },
    NitroModules: { getHybridClass: jest.fn(() => PicoSocial) },
  };
});

import { __resetHybridCache } from '@expo-pico/platform-service-common';
import { addLaunchDetailsListener, getLaunchDetails, type PicoLaunchDetails } from '../index';

const { __setHybrid } = jest.requireMock('react-native-nitro-modules') as {
  __setHybrid(hybrid: object | null): void;
};

const INVITE_LAUNCH: PicoLaunchDetails = {
  launchType: 'invite',
  launchResult: 'success',
  launchSource: 'invite_panel',
  deepLinkMessage: '',
  destinationApiName: 'lobby_main',
  trackingId: 'trk-1',
  lobbySessionId: 'lobby-1',
  matchSessionId: '',
  extra: '',
  clientAction: '',
};

// Stands in for the HybridObject that `new PicoSocial()` returns.
function mockHybrid(overrides: Record<string, unknown> = {}) {
  const hybrid = {
    available: true,
    sdkVersion: '1.0.0',
    addLaunchDetailsListener: jest.fn((_listener: (d: PicoLaunchDetails) => void) => 7),
    removeListener: jest.fn(),
    ...overrides,
  };
  __setHybrid(hybrid);
  return hybrid;
}

beforeEach(() => {
  __resetHybridCache();
  __setHybrid(null);
});

describe('addLaunchDetailsListener', () => {
  it('registers on the HybridObject and removes by id', () => {
    const hybrid = mockHybrid();
    const listener = jest.fn();

    const sub = addLaunchDetailsListener(listener);

    expect(hybrid.addLaunchDetailsListener).toHaveBeenCalledTimes(1);
    expect(hybrid.addLaunchDetailsListener).toHaveBeenCalledWith(listener);
    sub.remove();
    expect(hybrid.removeListener).toHaveBeenCalledWith(7);
  });

  it('delivers the payload native emits', () => {
    const hybrid = mockHybrid();
    const listener = jest.fn();
    addLaunchDetailsListener(listener);

    const [registered] = hybrid.addLaunchDetailsListener.mock.calls[0];
    registered(INVITE_LAUNCH);

    expect(listener).toHaveBeenCalledWith(INVITE_LAUNCH);
  });

  it('returns a no-op subscription when PPS is absent', () => {
    const hybrid = mockHybrid({ available: false });
    const sub = addLaunchDetailsListener(() => {});
    expect(hybrid.addLaunchDetailsListener).not.toHaveBeenCalled();
    expect(() => sub.remove()).not.toThrow();
  });

  it('returns a no-op subscription when the native library is missing', () => {
    const sub = addLaunchDetailsListener(() => {});
    expect(() => sub.remove()).not.toThrow();
  });
});

describe('getLaunchDetails', () => {
  it('returns what the HybridObject reports', () => {
    const getNative = jest.fn(() => INVITE_LAUNCH);
    mockHybrid({ getLaunchDetails: getNative });

    expect(getLaunchDetails()).toEqual(INVITE_LAUNCH);
    expect(getNative).toHaveBeenCalledTimes(1);
  });

  it('reports a normal launch when the native library is missing', () => {
    expect(getLaunchDetails()).toMatchObject({ launchType: 'normal', launchResult: 'unknown' });
  });
});
