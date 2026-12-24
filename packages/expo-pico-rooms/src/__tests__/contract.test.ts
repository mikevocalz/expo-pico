// Simulates a build with no PICO native library present.
jest.mock('react-native-nitro-modules', () => ({
  NitroModules: {
    // Nitro V1: the generated spec class resolves through getHybridClass.
    getHybridClass: jest.fn(() => {
      throw new Error('HybridObject not available in test environment');
    }),
  },
}));

// Ensure @expo-pico/platform-service-common uses real implementations
jest.unmock('@expo-pico/platform-service-common');

import * as api from '../index';
import { runPackageContractTests } from '@expo-pico/platform-service-common/testing';

runPackageContractTests({
  packageName: '@expo-pico/rooms',
  api: api as unknown as Record<string, unknown>,
  availabilityMethod: 'isRoomsAvailable',
  versionMethod: 'getRoomsSdkVersion',
  asyncMethods: [
    'getFriendsAndRooms',
    ['getNextFriendsAndRooms', { nextId: '42', bodyParams: '' }],
    ['getRoomInfo', 'room-id-123'],
  ],
  listenerMethods: [],
});

describe('native module resolution', () => {
  it('exports only the calls the PICO friend service backs', () => {
    expect(Object.keys(api).sort()).toEqual([
      'getFriendsAndRooms',
      'getNextFriendsAndRooms',
      'getRoomInfo',
      'getRoomsSdkVersion',
      'isRoomsAvailable',
    ]);
  });

  it('resolves the PicoRooms Nitro hybrid class', () => {
    const { NitroModules } = jest.requireMock('react-native-nitro-modules');
    expect(NitroModules.getHybridClass).toHaveBeenCalledWith('expopico.rooms.PicoRooms');
  });
});
