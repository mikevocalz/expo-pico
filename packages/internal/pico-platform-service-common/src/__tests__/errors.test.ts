import {
  PicoErrorCode,
  PicoServiceError,
  isPicoServiceError,
  serviceUnavailableError,
  notImplementedError,
  notSupportedError,
  invalidArgumentError,
  nativeRejectionError,
  guardService,
  wrapNativeCall,
} from '../errors';

describe('PicoServiceError', () => {
  it('is an instance of Error', () => {
    const e = serviceUnavailableError('pkg', 'method');
    expect(e instanceof Error).toBe(true);
  });

  it('has name PicoServiceError', () => {
    expect(serviceUnavailableError('pkg', 'method').name).toBe('PicoServiceError');
  });

  it('preserves code, packageName, methodName', () => {
    const e = new PicoServiceError({
      code: PicoErrorCode.TIMEOUT,
      packageName: 'expo-pico-test',
      methodName: 'doSomething',
      message: 'timed out',
    });
    expect(e.code).toBe(PicoErrorCode.TIMEOUT);
    expect(e.packageName).toBe('expo-pico-test');
    expect(e.methodName).toBe('doSomething');
    expect(e.message).toBe('timed out');
  });

  it('instanceof check works across module boundaries', () => {
    const e = serviceUnavailableError('pkg', 'method');
    expect(e instanceof PicoServiceError).toBe(true);
  });
});

describe('isPicoServiceError', () => {
  it('returns true for PicoServiceError', () => {
    expect(isPicoServiceError(serviceUnavailableError('p', 'm'))).toBe(true);
  });

  it('returns false for plain Error', () => {
    expect(isPicoServiceError(new Error('plain'))).toBe(false);
  });

  it('returns false for null', () => {
    expect(isPicoServiceError(null)).toBe(false);
  });

  it('returns false for string', () => {
    expect(isPicoServiceError('error string')).toBe(false);
  });

  it('returns false for undefined', () => {
    expect(isPicoServiceError(undefined)).toBe(false);
  });
});

describe('error factories', () => {
  describe('serviceUnavailableError', () => {
    it('produces SERVICE_UNAVAILABLE code', () => {
      expect(serviceUnavailableError('pkg', 'method').code).toBe('SERVICE_UNAVAILABLE');
    });
    it('includes package and method in message', () => {
      const e = serviceUnavailableError('@expo-pico/rooms', 'createRoom');
      expect(e.message).toContain('@expo-pico/rooms');
      expect(e.message).toContain('createRoom');
    });
  });

  describe('notImplementedError', () => {
    it('produces NOT_IMPLEMENTED code', () => {
      expect(notImplementedError('pkg', 'method', 'https://docs.example.com').code).toBe(
        'NOT_IMPLEMENTED'
      );
    });
    it('includes docUrl in message', () => {
      const e = notImplementedError('pkg', 'method', 'https://docs.picoxr.com');
      expect(e.message).toContain('https://docs.picoxr.com');
    });
  });

  describe('notSupportedError', () => {
    it('produces NOT_SUPPORTED code', () => {
      expect(notSupportedError('pkg', 'method', 'OS too old').code).toBe('NOT_SUPPORTED');
    });
    it('includes reason in message', () => {
      const e = notSupportedError('pkg', 'method', 'requires PICO OS 6');
      expect(e.message).toContain('requires PICO OS 6');
    });
  });

  describe('invalidArgumentError', () => {
    it('produces INVALID_ARGUMENT code', () => {
      expect(invalidArgumentError('pkg', 'method', 'score must be >= 0').code).toBe(
        'INVALID_ARGUMENT'
      );
    });
  });

  describe('nativeRejectionError', () => {
    it('maps known code from PicoErrorCode', () => {
      const e = nativeRejectionError('pkg', 'method', 'PERMISSION_DENIED', 'no permission');
      expect(e.code).toBe('PERMISSION_DENIED');
    });

    it('maps BILLING_UNAVAILABLE', () => {
      const e = nativeRejectionError('pkg', 'method', 'BILLING_UNAVAILABLE', 'billing not ready');
      expect(e.code).toBe('BILLING_UNAVAILABLE');
    });

    it('falls back to UNKNOWN for unrecognized codes', () => {
      const e = nativeRejectionError('pkg', 'method', 'SOME_PICO_SPECIFIC_CODE_99', 'msg');
      expect(e.code).toBe('UNKNOWN');
    });

    it('includes nativeMessage in message', () => {
      const e = nativeRejectionError('pkg', 'method', 'UNKNOWN', 'something went wrong');
      expect(e.message).toContain('something went wrong');
    });
  });
});

describe('guardService', () => {
  it('throws PicoServiceError when isAvailable is false', () => {
    expect(() => guardService(false, '@expo-pico/rooms', 'createRoom')).toThrow(PicoServiceError);
  });

  it('throws with SERVICE_UNAVAILABLE code', () => {
    try {
      guardService(false, 'pkg', 'method');
    } catch (e) {
      expect(isPicoServiceError(e)).toBe(true);
      expect((e as PicoServiceError).code).toBe('SERVICE_UNAVAILABLE');
    }
  });

  it('does not throw when isAvailable is true', () => {
    expect(() => guardService(true, 'pkg', 'method')).not.toThrow();
  });
});

describe('wrapNativeCall', () => {
  it('passes through resolved value unchanged', async () => {
    const result = await wrapNativeCall('pkg', 'method', Promise.resolve('hello'));
    expect(result).toBe('hello');
  });

  it('wraps rejection with known code into PicoServiceError', async () => {
    const rejection = Promise.reject({ code: 'NETWORK_ERROR', message: 'connection failed' });
    await expect(wrapNativeCall('pkg', 'method', rejection)).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
    await expect(
      wrapNativeCall('pkg', 'method', Promise.reject({ code: 'NETWORK_ERROR', message: '' }))
    ).rejects.toBeInstanceOf(PicoServiceError);
  });

  it('wraps rejection without code as UNKNOWN', async () => {
    const rejection = Promise.reject({ message: 'mystery' });
    await expect(wrapNativeCall('pkg', 'method', rejection)).rejects.toMatchObject({
      code: 'UNKNOWN',
    });
  });

  it.each([
    'NOT_IMPLEMENTED: createSpatialAnchor has no native implementation',
    'java.lang.IllegalStateException: NOT_IMPLEMENTED: getSceneMesh has no native implementation',
  ])('preserves an unfinished native method rejection: %s', async (message) => {
    await expect(
      wrapNativeCall('@expo-pico/spatial', 'getSceneMesh', Promise.reject(new Error(message)))
    ).rejects.toMatchObject({
      name: 'PicoServiceError',
      code: PicoErrorCode.NOT_IMPLEMENTED,
      packageName: '@expo-pico/spatial',
      methodName: 'getSceneMesh',
    });
  });

  it.each([
    [
      'java.lang.IllegalStateException: NOT_IMPLEMENTED: no native implementation',
      'NOT_IMPLEMENTED',
    ],
    ['java.lang.IllegalStateException: SERVICE_UNAVAILABLE: no PPS runtime', 'SERVICE_UNAVAILABLE'],
    ['java.lang.UnsupportedOperationException: NOT_SUPPORTED: no triggerHaptic', 'NOT_SUPPORTED'],
    ['java.lang.IllegalArgumentException: INVALID_ARGUMENT: durationMs', 'INVALID_ARGUMENT'],
    ['java.lang.UnsupportedOperationException: NOT_IN_PPS_1_0: no RTC service', 'NOT_SUPPORTED'],
    ['java.lang.IllegalArgumentException: UNSUPPORTED_FILTER: viewer-and-friends', 'NOT_SUPPORTED'],
    [
      'java.lang.IllegalStateException: PPS_ENUM_UNAVAILABLE: could not read',
      'SERVICE_UNAVAILABLE',
    ],
    ['java.lang.IllegalStateException: NOT_IN_FULL_SPACE: eye tracking', 'NOT_SUPPORTED'],
    ['java.lang.IllegalStateException: DEVICE_NOT_SUPPORTED: eye tracking', 'NOT_SUPPORTED'],
    ['java.lang.IllegalStateException: NOT_SPATIAL_PLATFORM: eye tracking', 'NOT_SUPPORTED'],
    ['java.lang.IllegalStateException: WITHOUT_PERMISSION: eye tracking', 'PERMISSION_DENIED'],
    ['java.lang.IllegalStateException: SDK_NOT_LINKED: eye tracking', 'SERVICE_UNAVAILABLE'],
    ['com.margelo.nitro.expopico.account.PicoCancelledException: CANCELLED: login', 'CANCELLED'],
    [
      'com.margelo.nitro.expopico.iap.PicoPurchaseCancelledException: PURCHASE_CANCELLED: purchase',
      'PURCHASE_CANCELLED',
    ],
    ['java.lang.IllegalStateException: NOT_SIGNED_IN: no user', 'NOT_SIGNED_IN'],
    ['java.lang.IllegalArgumentException: UNKNOWN_SKU: no product', 'PRODUCT_NOT_FOUND'],
    ['java.util.NoSuchElementException: ROOM_NOT_FOUND: no friend in room', 'NOT_FOUND'],
    [
      'java.lang.IllegalStateException: NO_CONTEXT: React context not ready',
      'INITIALIZATION_FAILED',
    ],
    [
      'java.lang.IllegalStateException: NO_ACTIVITY: needs a foreground activity',
      'INITIALIZATION_FAILED',
    ],
    [
      'java.lang.IllegalStateException: PICO_APP_ID_MISSING: no pvr.app.id',
      'INITIALIZATION_FAILED',
    ],
    ['NOT_SIGNED_IN: message without a class name', 'NOT_SIGNED_IN'],
    ['java.lang.IllegalStateException: push registration failed (101): appId is empty!', 'UNKNOWN'],
    ['java.lang.IllegalStateException: SOME_OTHER_PREFIX: detail', 'UNKNOWN'],
    ['java.lang.IllegalStateException: constructor: detail', 'UNKNOWN'],
  ])('maps the native rejection %s to %s', async (message, code) => {
    await expect(
      wrapNativeCall('pkg', 'method', Promise.reject(new Error(message)))
    ).rejects.toMatchObject({ name: 'PicoServiceError', code });
  });

  it('keeps a recognized structured code ahead of message classification', async () => {
    await expect(
      wrapNativeCall(
        'pkg',
        'method',
        Promise.reject({
          code: 'PERMISSION_DENIED',
          message: 'NOT_IMPLEMENTED: nested diagnostic',
        })
      )
    ).rejects.toMatchObject({ code: PicoErrorCode.PERMISSION_DENIED });
  });

  it('does not classify incidental NOT_IMPLEMENTED text as an error code', async () => {
    await expect(
      wrapNativeCall('pkg', 'method', Promise.reject(new Error('unexpected NOT_IMPLEMENTED: text')))
    ).rejects.toMatchObject({ code: PicoErrorCode.UNKNOWN });
  });

  it('wraps rejection from null as UNKNOWN', async () => {
    const rejection = Promise.reject(null);
    await expect(wrapNativeCall('pkg', 'method', rejection)).rejects.toMatchObject({
      code: 'UNKNOWN',
    });
  });

  it('result is always a PicoServiceError', async () => {
    const rejection = Promise.reject({ code: 'NOT_FOUND', message: 'oops' });
    try {
      await wrapNativeCall('pkg', 'method', rejection);
    } catch (e) {
      expect(e instanceof PicoServiceError).toBe(true);
    }
  });
});
