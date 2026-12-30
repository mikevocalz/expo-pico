import { attachPersonaSplat, detachPersonaSplat, resolveSplatSourceUri } from '../personaSplat';

const envUrl = 'https://cdn.test/persona.spz';

describe('resolveSplatSourceUri', () => {
  it('prefers the env override over the bundled asset', async () => {
    const loadBundled = jest.fn(async () => 'file:///bundled.spz');
    await expect(resolveSplatSourceUri(loadBundled, envUrl)).resolves.toBe(envUrl);
    expect(loadBundled).not.toHaveBeenCalled();
  });

  it('falls back to the bundled asset when no override is set', async () => {
    await expect(
      resolveSplatSourceUri(async () => 'file:///bundled.spz', null)
    ).resolves.toBe('file:///bundled.spz');
  });

  it('returns null when the bundled asset cannot be materialized', async () => {
    await expect(
      resolveSplatSourceUri(async () => {
        throw new Error('no asset');
      }, null)
    ).resolves.toBeNull();
  });
});

describe('attachPersonaSplat', () => {
  const deps = (over: Partial<Parameters<typeof attachPersonaSplat>[0]> = {}) => ({
    isAvailable: () => true,
    navTag: 42,
    splatUrl: envUrl,
    register: jest.fn(async () => ({
      id: 'p1',
      splatCount: () => 37000,
      release: jest.fn(async () => {}),
    })),
    ...over,
  });

  it('reports unavailable without the native module', async () => {
    const r = await attachPersonaSplat(deps({ isAvailable: () => false }));
    expect(r.status).toBe('unavailable');
  });

  it('reports unavailable without a navigator tag', async () => {
    const r = await attachPersonaSplat(deps({ navTag: null }));
    expect(r.status).toBe('unavailable');
  });

  it('reports no-source when neither env nor bundled URI resolve', async () => {
    const r = await attachPersonaSplat(
      deps({ splatUrl: null, loadBundledUri: async () => null })
    );
    expect(r.status).toBe('no-source');
  });

  it('registers the pass with the navigator tag and resolves live', async () => {
    const d = deps();
    const r = await attachPersonaSplat(d);
    expect(r.status).toBe('live');
    expect(d.register).toHaveBeenCalledWith(
      expect.objectContaining({
        sceneNavTag: 42,
        source: { uri: envUrl, format: 'spz' },
      })
    );
    await detachPersonaSplat();
  });

  it('reports failed when native registration throws', async () => {
    const r = await attachPersonaSplat(
      deps({ register: jest.fn(async () => Promise.reject(new Error('jni boom'))) })
    );
    expect(r.status).toBe('failed');
    expect((r as { detail: string }).detail).toContain('jni boom');
  });
});
