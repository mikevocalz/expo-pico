const calls: string[] = [];

jest.mock('@expo-pico/core', () => ({
  addAppFunctionHandlers: jest.fn(),
  getPicoRuntimeInfo: jest.fn(),
  isHapticsAvailable: () => true,
  isPassthroughAvailable: () => true,
  setPassthrough: async (enabled: boolean) => {
    calls.push(`passthrough:${enabled}`);
  },
  pulseHaptic: async () => {
    throw new Error(
      'SERVICE_UNAVAILABLE: no immersive Viro view right now.\n\tat ViroXrSession.current'
    );
  },
  capabilities: {
    display: {
      isPassthroughActive: async () => true,
      setFoveationLevel: async (level: string) => {
        calls.push(`foveation:${level}`);
        return true;
      },
    },
  },
}));

import { APP_FUNCTION_HANDLERS } from '../appFunctions';

describe('runXrChecks', () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it('runs every check, reports each result, and keeps one failure from stopping the rest', async () => {
    const result = await APP_FUNCTION_HANDLERS.runXrChecks({ foveation: 'dynamic' });
    expect(calls).toEqual(['passthrough:true', 'foveation:dynamic']);
    expect(result).toEqual({
      available: { passthrough: true, haptics: true },
      passthrough: { ok: true },
      passthroughActive: { ok: true, value: true },
      // The Java stack after the first line is dropped.
      haptics: { ok: false, error: 'SERVICE_UNAVAILABLE: no immersive Viro view right now.' },
      foveation: { ok: true, value: true },
    });
  });

  it('defaults to passthrough on and high foveation, and turns passthrough off on request', async () => {
    await APP_FUNCTION_HANDLERS.runXrChecks({});
    await APP_FUNCTION_HANDLERS.runXrChecks({ passthrough: false });
    expect(calls).toEqual([
      'passthrough:true',
      'foveation:high',
      'passthrough:false',
      'foveation:high',
    ]);
  });

  it('rejects an unknown foveation level as INVALID_ARGUMENT', async () => {
    await expect(APP_FUNCTION_HANDLERS.runXrChecks({ foveation: 'max' })).rejects.toThrow(
      /^INVALID_ARGUMENT:/
    );
  });
});
