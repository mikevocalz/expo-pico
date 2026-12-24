// Paging and pass-through results for @expo-pico/social.
//
// The mock hands out one constructor for the whole file and each test swaps
// the instance it produces through `__setHybrid`, as events.test.ts does.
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
import {
  getFriendList,
  getNextDestinations,
  getNextFriendList,
  getNextInvitableUsers,
  getNextSentInvites,
  sendFriendRequest,
  type SocialPageCursor,
} from '../index';

const { __setHybrid } = jest.requireMock('react-native-nitro-modules') as {
  __setHybrid(hybrid: object | null): void;
};

const CURSOR: SocialPageCursor = { nextId: '9007199254740993', bodyParams: '{"size":20}' };

function mockHybrid<T extends Record<string, unknown>>(overrides: T) {
  const hybrid = { available: true, sdkVersion: '1.1.2', ...overrides };
  __setHybrid(hybrid);
  return hybrid;
}

beforeEach(() => {
  __resetHybridCache();
  __setHybrid(null);
});

describe('paged lists', () => {
  it('getFriendList takes no arguments and returns the native page unchanged', async () => {
    const page = { friends: [{ userId: 'u-1' }], nextCursor: CURSOR };
    const hybrid = mockHybrid({ getFriendList: jest.fn(async () => page) });

    await expect(getFriendList()).resolves.toBe(page);
    expect(hybrid.getFriendList).toHaveBeenCalledWith();
  });

  it.each([
    ['getNextFriendList', getNextFriendList],
    ['getNextInvitableUsers', getNextInvitableUsers],
    ['getNextSentInvites', getNextSentInvites],
    ['getNextDestinations', getNextDestinations],
  ] as const)('%s passes the cursor to native unchanged', async (name, call) => {
    const hybrid = mockHybrid({ [name]: jest.fn(async () => ({})) });

    await call(CURSOR);

    expect(hybrid[name]).toHaveBeenCalledWith(CURSOR);
  });
});

describe('sendFriendRequest', () => {
  it('resolves with the boolean the native flow returns', async () => {
    mockHybrid({ sendFriendRequest: jest.fn(async () => false) });

    await expect(sendFriendRequest('u-2')).resolves.toBe(false);
  });
});
