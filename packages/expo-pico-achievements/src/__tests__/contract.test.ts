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
  packageName: '@expo-pico/achievements',
  api: api as unknown as Record<string, unknown>,
  availabilityMethod: 'isAchievementsAvailable',
  versionMethod: 'getAchievementsSdkVersion',
  asyncMethods: [
    'getAllAchievements',
    'getUnlockedAchievements',
    ['getAchievementProgress', ['ach_1']],
    ['unlockAchievement', 'ach_1'],
    ['addAchievementCount', 'ach_1', 1],
    ['addAchievementBitfield', 'ach_1', '101'],
  ],
  listenerMethods: ['addAchievementUnlockedListener'],
});

describe('native module resolution', () => {
  it('resolves the PicoAchievements Nitro hybrid class', () => {
    expect(api.isAchievementsAvailable()).toBe(false);
    const { NitroModules } = jest.requireMock('react-native-nitro-modules');
    expect(NitroModules.getHybridClass).toHaveBeenCalledWith(
      'expopico.achievements.PicoAchievements'
    );
  });
});

describe('unlock results', () => {
  it('passes an unlock with no unlock time through without inventing one', async () => {
    jest.resetModules();
    jest.doMock('react-native-nitro-modules', () => ({
      NitroModules: {
        getHybridClass: () =>
          class {
            available = true;
            sdkVersion = '1.1.2';
            unlockAchievement = (apiName: string) =>
              Promise.resolve({ apiName, justUnlocked: true });
            addAchievementCount = () =>
              Promise.reject(new Error("java.lang.RuntimeException: NOT_FOUND: no row for 'a'"));
          },
      },
    }));
    const fresh = require('../index') as typeof api;

    const result = await fresh.unlockAchievement('a');
    expect(result).toEqual({ apiName: 'a', justUnlocked: true });
    expect('unlockedAtMs' in result).toBe(false);
    await expect(fresh.addAchievementCount('a', 1)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
