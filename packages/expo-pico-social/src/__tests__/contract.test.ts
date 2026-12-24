jest.mock('react-native-nitro-modules', () => ({
  NitroModules: {
    // Nitro V1: the generated spec class resolves through getHybridClass.
    getHybridClass: jest.fn(() => {
      throw new Error('HybridObject not available in test environment');
    }),
  },
}));
import * as api from '../index';
import { runPackageContractTests } from '@expo-pico/platform-service-common/testing';

runPackageContractTests({
  packageName: '@expo-pico/social',
  api: api as unknown as Record<string, unknown>,
  availabilityMethod: 'isSocialAvailable',
  versionMethod: 'getSocialSdkVersion',
  asyncMethods: [
    'getCurrentUser',
    'getFriendList',
    ['getFriendshipStatus', 'user-123'],
    ['sendFriendRequest', 'user-123'],
    ['setPresence', { status: 'online' }],
    'clearPresence',
    ['sendInvites', { destinationApiName: 'lobby', userIds: ['user-123'] }],
  ],
  listenerMethods: ['addLaunchDetailsListener'],
});

describe('surface without PPS backing', () => {
  it.each([
    'getPendingFriendRequests',
    'acceptFriendRequest',
    'declineFriendRequest',
    'removeFriend',
    'blockUser',
    'unblockUser',
    'addFriendPresenceChangedListener',
    'addFriendRequestReceivedListener',
    'addInviteReceivedListener',
  ])('%s is not exported', (name) => {
    expect((api as unknown as Record<string, unknown>)[name]).toBeUndefined();
  });
});

describe('native module resolution', () => {
  it('resolves the PicoSocial Nitro hybrid class', () => {
    const { NitroModules } = jest.requireMock('react-native-nitro-modules');
    expect(NitroModules.getHybridClass).toHaveBeenCalledWith('expopico.social.PicoSocial');
  });
});
