const entitlement = { sku: 'premium_monthly', status: 'grace-period', outerId: 'plan-1' };
const getSubscriptions = jest.fn(() => Promise.resolve([entitlement]));

jest.mock('react-native-nitro-modules', () => ({
  NitroModules: {
    getHybridClass: jest.fn(
      () =>
        class {
          available = true;
          sdkVersion = '1.1.2';
          getSubscriptions = getSubscriptions;
        }
    ),
  },
}));

import * as api from '../index';

describe('getSubscriptions', () => {
  it('returns what native reports, with no fields added', async () => {
    await expect(api.getSubscriptions()).resolves.toEqual([entitlement]);
  });

  it('no longer exports getActiveSubscriptions', () => {
    expect(api).not.toHaveProperty('getActiveSubscriptions');
  });
});
