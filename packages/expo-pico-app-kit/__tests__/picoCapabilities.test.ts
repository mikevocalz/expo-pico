// handTracking and passthrough come from @expo-pico/core's capability check,
// haptics from its live haptics probe. None of them is a constant.
const isCapabilityAvailable = jest.fn();
const isHapticsAvailable = jest.fn();
jest.mock('@expo-pico/core', () => ({ isCapabilityAvailable, isHapticsAvailable }));

type Kit = typeof import('../src/picoCapabilities');

function loadKit(): Kit {
  let kit: Kit | undefined;
  jest.isolateModules(() => {
    kit = require('../src/picoCapabilities');
  });
  return kit as Kit;
}

describe('getPicoCapabilities', () => {
  beforeEach(() => {
    isCapabilityAvailable.mockReset();
    isHapticsAvailable.mockReset().mockReturnValue(false);
  });

  it('reports what @expo-pico/core answers for handTracking and passthrough', async () => {
    isCapabilityAvailable.mockImplementation(async (name: string) => name === 'handTracking');
    const kit = loadKit();

    // Before the asynchronous check has answered, neither is claimed.
    expect(kit.getPicoCapabilities()).toMatchObject({ handTracking: false, passthrough: false });

    const caps = await kit.loadPicoCapabilities();
    expect(caps).toMatchObject({ handTracking: true, passthrough: false, haptics: false });
    expect(kit.getPicoCapabilities()).toBe(caps);
    expect(isCapabilityAvailable.mock.calls.map(([name]) => name).sort()).toEqual([
      'handTracking',
      'passthrough',
    ]);
    expect(Object.keys(caps)).not.toEqual(expect.arrayContaining(['spatialAudio', 'controllers']));
  });

  it('keeps both false when the capability check rejects', async () => {
    isCapabilityAvailable.mockRejectedValue(new Error('PICO native library not present'));
    const caps = await loadKit().loadPicoCapabilities();
    expect(caps).toMatchObject({ handTracking: false, passthrough: false });
  });
});
