const mockModule: { picoOsVersion?: string } = {};

jest.mock('react-native-nitro-modules', () => ({
  NitroModules: {
    getHybridClass: jest.fn(
      () =>
        function () {
          return mockModule;
        }
    ),
  },
}));

import { getPicoOsVersion, isPicoOsVersionAtLeast } from '../osVersion';

describe('getPicoOsVersion', () => {
  it.each([
    ['5.15.7', { major: 5, minor: 15, patch: 7 }],
    ['5.15.7.U', { major: 5, minor: 15, patch: 7 }],
    ['6.0', { major: 6, minor: 0, patch: 0 }],
    ['PICO OS 6.2.8', { major: 6, minor: 2, patch: 8 }],
    ['PUI 5.14.0', { major: 5, minor: 14, patch: 0 }],
  ])('parses %s', (raw, expected) => {
    mockModule.picoOsVersion = raw;
    expect(getPicoOsVersion()).toEqual(expected);
  });

  it.each([undefined, '', 'UKQ1.240227.001', '20240227.001', 'userdebug'])(
    'returns null for %s',
    (raw) => {
      mockModule.picoOsVersion = raw;
      expect(getPicoOsVersion()).toBeNull();
      expect(isPicoOsVersionAtLeast('1')).toBe(false);
    }
  );
});

describe('isPicoOsVersionAtLeast', () => {
  it.each([
    ['5', true],
    ['5.9', true], // numeric, not alphabetical
    ['5.15', true],
    ['5.15.7', true],
    ['5.15.8', false],
    ['5.16', false],
    ['6', false],
  ])('5.15.7 >= %s is %s', (wanted, expected) => {
    mockModule.picoOsVersion = '5.15.7';
    expect(isPicoOsVersionAtLeast(wanted)).toBe(expected);
  });

  it.each(['', '5.x', 'v5', '5.', '1.2.3.4'])('throws for %j', (wanted) => {
    expect(() => isPicoOsVersionAtLeast(wanted)).toThrow(TypeError);
  });
});
