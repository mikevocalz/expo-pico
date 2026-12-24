// Simulates a build with no PICO native library: the generated `#nitro/*`
// module asks getHybridClass for the class, and it is not registered.
jest.mock('react-native-nitro-modules', () => ({
  NitroModules: {
    getHybridClass: jest.fn(() => {
      throw new Error('HybridObject not available in test environment');
    }),
  },
}));
import * as api from '../index';
import { runPackageContractTests } from '@expo-pico/platform-service-common/testing';

runPackageContractTests({
  packageName: '@expo-pico/leaderboards',
  api: api as unknown as Record<string, unknown>,
  availabilityMethod: 'isLeaderboardsAvailable',
  versionMethod: 'getLeaderboardsSdkVersion',
  asyncMethods: [
    'getAllLeaderboards',
    ['getEntries', 'board_1'],
    ['getEntriesAfterRank', 'board_1', 10],
    ['getEntriesByIds', 'board_1', ['user_1']],
    ['writeScore', 'board_1', 1000],
  ],
  listenerMethods: [],
});

describe('native module resolution', () => {
  it('resolves the PicoLeaderboards Nitro hybrid class', () => {
    expect(api.isLeaderboardsAvailable()).toBe(false);
    const { NitroModules } = jest.requireMock('react-native-nitro-modules');
    expect(NitroModules.getHybridClass).toHaveBeenCalledWith(
      'expopico.leaderboards.PicoLeaderboards'
    );
  });
});

describe('public surface', () => {
  it('exports only what ILeaderboardClient backs', () => {
    expect(Object.keys(api).sort()).toEqual([
      'getAllLeaderboards',
      'getEntries',
      'getEntriesAfterRank',
      'getEntriesByIds',
      'getLeaderboardsSdkVersion',
      'isLeaderboardsAvailable',
      'writeScore',
    ]);
  });
});
