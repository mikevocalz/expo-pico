import type { AppFunctionInvocation } from '../AppFunctionInvocation';

type Listener = (invocation: AppFunctionInvocation) => void;
const listeners = new Set<Listener>();
let nativePresent = true;

jest.mock('../PicoAppFunctions.nitro', () => ({
  PicoAppFunctions: class {
    constructor() {
      if (!nativePresent) throw new Error('not registered');
    }
    addOnInvocationListener(listener: Listener) {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    }
  },
}));

import { addAppFunctionHandlers } from '../appFunctionHandlers';

async function call(functionId: string, parameters: unknown = {}) {
  const outcome = new Promise<unknown[]>((resolve) => {
    for (const listener of listeners)
      listener({
        functionId,
        parametersJson: JSON.stringify(parameters),
        callingPackage: 'com.android.shell',
        respond: (resultJson) => resolve(['respond', JSON.parse(resultJson)]),
        fail: (code, message) => resolve(['fail', code, message]),
      });
  });
  return outcome;
}

describe('addAppFunctionHandlers', () => {
  beforeEach(() => {
    listeners.clear();
    nativePresent = true;
  });

  it('answers a declared function with the handler result, sync or async', async () => {
    addAppFunctionHandlers({
      echo: (parameters) => ({ got: parameters.value }),
      later: async () => 7,
      nothing: () => undefined,
    });
    expect(await call('echo', { value: 'x' })).toEqual(['respond', { got: 'x' }]);
    expect(await call('later')).toEqual(['respond', 7]);
    expect(await call('nothing')).toEqual(['respond', null]);
  });

  it('fails with a typed code for an unknown id, bad arguments and a thrown error', async () => {
    addAppFunctionHandlers({
      strict: () => {
        throw new Error('INVALID_ARGUMENT: value is required');
      },
      broken: () => {
        throw new Error('boom');
      },
    });
    expect(await call('toString')).toEqual([
      'fail',
      'NOT_FOUND',
      'NOT_FOUND: no handler for toString.',
    ]);
    expect(await call('strict')).toEqual([
      'fail',
      'INVALID_ARGUMENT',
      'INVALID_ARGUMENT: value is required',
    ]);
    expect(await call('broken')).toEqual(['fail', 'UNKNOWN', 'boom']);
  });

  it('stops answering after remove, and does nothing where the native library is absent', () => {
    addAppFunctionHandlers({ a: () => 1 }).remove();
    expect(listeners.size).toBe(0);
    nativePresent = false;
    expect(() => addAppFunctionHandlers({ a: () => 1 }).remove()).not.toThrow();
    expect(listeners.size).toBe(0);
  });
});
