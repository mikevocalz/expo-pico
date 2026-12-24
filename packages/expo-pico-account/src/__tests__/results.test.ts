// The native object is replaced so the JS wrapper's handling of resolved and
// rejected native promises can be checked without a PICO runtime.
const native = {
  available: true,
  sdkVersion: '1.1.2',
  sdkStatus: 'READY',
  login: jest.fn(),
  getIDTokenInfo: jest.fn(),
};

jest.mock('react-native-nitro-modules', () => ({
  NitroModules: { getHybridClass: jest.fn(() => jest.fn(() => native)) },
}));

import { PicoErrorCode } from '@expo-pico/platform-service-common';
import { getIDTokenInfo, login } from '../index';

describe('login', () => {
  it('rejects with CANCELLED when the user dismisses the sign-in', async () => {
    native.login.mockRejectedValueOnce(
      new Error('CANCELLED: login was cancelled by the user or the system')
    );
    await expect(login()).rejects.toMatchObject({ code: PicoErrorCode.CANCELLED });
  });
});

describe('getIDTokenInfo', () => {
  it('passes the token and region to native and resolves the claims unchanged', async () => {
    const claims = { subject: 'open-uid-1', issuer: 'https://platform-us.picovr.com' };
    native.getIDTokenInfo.mockResolvedValueOnce(claims);
    await expect(getIDTokenInfo('token', true)).resolves.toEqual(claims);
    expect(native.getIDTokenInfo).toHaveBeenCalledWith('token', true);
  });
});
