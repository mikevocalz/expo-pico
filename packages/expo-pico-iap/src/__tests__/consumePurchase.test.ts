const consumePurchase = jest.fn(() => Promise.resolve());

jest.mock('react-native-nitro-modules', () => ({
  NitroModules: {
    getHybridClass: jest.fn(
      () =>
        class {
          available = true;
          sdkVersion = '1.1.2';
          consumePurchase = consumePurchase;
        }
    ),
  },
}));

import * as api from '../index';

describe('consumePurchase', () => {
  it('passes the SKU to native and resolves with nothing', async () => {
    await expect(api.consumePurchase('gold_1000')).resolves.toBeUndefined();
    expect(consumePurchase).toHaveBeenCalledWith('gold_1000');
  });
});
