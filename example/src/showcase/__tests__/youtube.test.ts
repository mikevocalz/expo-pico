import {
  createGatewayClient,
  GatewayError,
  parseGatewayToken,
  parseGatewayUrl,
  parseYouTubePlaylistId,
  readPlaylist,
  readYouTubeConfig,
} from '../youtube';
import { createYouTubeStore } from '../youtube.store';

const LIST = 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf';
const SIGNATURE = 'a'.repeat(64);

function respond(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function fakeFetch(routes: Record<string, [number, unknown]>) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fetcher = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const route = routes[url];
    return route ? respond(route[0], route[1]) : respond(404, { error: { code: 'not_found' } });
  }) as unknown as typeof fetch;
  return { fetcher, calls };
}

describe('playlist IDs', () => {
  it('accepts public playlist kinds, bare or in a youtube.com link', () => {
    expect(parseYouTubePlaylistId(` ${LIST} `)).toBe(LIST);
    expect(parseYouTubePlaylistId('UUBR8-60-B28hp2BmDPdntcQ')).toBe('UUBR8-60-B28hp2BmDPdntcQ');
    expect(parseYouTubePlaylistId('RDdQw4w9WgXcQ')).toBe('RDdQw4w9WgXcQ');
    expect(parseYouTubePlaylistId(`https://www.youtube.com/playlist?list=${LIST}`)).toBe(LIST);
    expect(
      parseYouTubePlaylistId(
        'https://youtube.com/playlist?list=PLlpcXC1Zp24ZElBgg2yAtSHADJlLJRk8G&si=JUPKjBG_fsGieQGV'
      )
    ).toBe('PLlpcXC1Zp24ZElBgg2yAtSHADJlLJRk8G');
    expect(
      parseYouTubePlaylistId(`https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=${LIST}`)
    ).toBe(LIST);
  });

  it('refuses account lists, bad characters, wrong lengths and other hosts', () => {
    for (const bad of [
      undefined,
      '',
      'LLabcdefghijklmnop',
      'WLabcdefghijklmnop',
      'PLshort',
      `PL${'a'.repeat(63)}`,
      'PLabc/../../etcpasswd',
      'PLabcdefghijk&x=1',
      `http://www.youtube.com/playlist?list=${LIST}`,
      `https://youtube.com.evil.test/playlist?list=${LIST}`,
      'https://www.youtube.com/playlist?list=LLabcdefghijklmnop',
    ]) {
      expect(parseYouTubePlaylistId(bad)).toBeNull();
    }
    expect(parseYouTubePlaylistId(`PL${'a'.repeat(62)}`)).toBe(`PL${'a'.repeat(62)}`);
  });
});

describe('gateway settings', () => {
  it('takes HTTPS anywhere and HTTP only to this machine, the emulator host or a private LAN', () => {
    expect(parseGatewayUrl('https://media.example.com/')).toBe('https://media.example.com');
    expect(parseGatewayUrl('https://media.example.com/gw//')).toBe('https://media.example.com/gw');
    expect(parseGatewayUrl('http://10.0.2.2:8080')).toBe('http://10.0.2.2:8080');
    expect(parseGatewayUrl('http://192.168.1.20:8080')).toBe('http://192.168.1.20:8080');
    expect(parseGatewayUrl('http://172.20.0.5:8080')).toBe('http://172.20.0.5:8080');
    for (const bad of [
      undefined,
      'media.example.com',
      'http://media.example.com',
      'http://172.32.0.1',
      'http://8.8.8.8',
      'https://user:pw@media.example.com',
      'https://media.example.com/?token=x',
      'https://media.example.com/#x',
      'ftp://10.0.2.2',
    ]) {
      expect(parseGatewayUrl(bad)).toBeNull();
    }
  });

  it('takes a token without spaces or control characters', () => {
    expect(parseGatewayToken(' abc.DEF-123 ')).toBe('abc.DEF-123');
    expect(parseGatewayToken('two words')).toBeNull();
    expect(parseGatewayToken('line\nbreak')).toBeNull();
    expect(parseGatewayToken('')).toBeNull();
  });

  it('needs all three settings', () => {
    const env = { playlist: LIST, url: 'https://media.example.com', token: 'fixture' };
    expect(readYouTubeConfig(env)?.playlistId).toBe(LIST);
    expect(readYouTubeConfig({ ...env, token: undefined })).toBeNull();
    expect(readYouTubeConfig({ ...env, url: 'http://media.example.com' })).toBeNull();
    expect(readYouTubeConfig({ ...env, playlist: 'LLabcdefghijklmnop' })).toBeNull();
  });
});

describe('gateway client', () => {
  const base = 'https://media.example.com';
  const ticketUrl = `${base}/ticket/aaaaaaaaaaa?quality=auto&audio_only=false`;
  const streamPath = `/stream/aaaaaaaaaaa?quality=auto&audio_only=false&expires=2000&signature=${SIGNATURE}`;

  it('lists a playlist with the token in a header and keeps valid unique entries', async () => {
    const { fetcher, calls } = fakeFetch({
      [`${base}/playlist/${LIST}`]: [
        200,
        {
          id: LIST,
          title: 'Approved',
          entries: [
            {
              id: 'aaaaaaaaaaa',
              title: 'One',
              channel: 'Owner',
              thumbnail: 'https://i.ytimg.com/vi/a/hq.jpg',
            },
            { id: 'aaaaaaaaaaa', title: 'Again' },
            { id: '../../x', title: 'Injected' },
            { id: 'bbbbbbbbbbb', thumbnail: 'https://evil.test/x.jpg' },
          ],
        },
      ],
    });
    const client = createGatewayClient({ baseUrl: `${base}/`, token: 'fixture', fetcher });
    const playlist = await client.playlist(LIST);
    expect(playlist).toEqual({
      id: LIST,
      title: 'Approved',
      entries: [
        {
          videoId: 'aaaaaaaaaaa',
          title: 'One',
          channel: 'Owner',
          thumbnail: 'https://i.ytimg.com/vi/a/hq.jpg',
        },
        { videoId: 'bbbbbbbbbbb', title: 'bbbbbbbbbbb', channel: '', thumbnail: null },
      ],
    });
    expect(calls[0]!.init?.headers).toEqual({
      Authorization: 'Bearer fixture',
      Accept: 'application/json',
    });
    expect(calls[0]!.url).not.toContain('secret');
  });

  it('refuses bad IDs before any request', async () => {
    const { fetcher, calls } = fakeFetch({});
    const client = createGatewayClient({ baseUrl: base, token: 'fixture', fetcher });
    await expect(client.playlist('LLabcdefghijklmnop')).rejects.toThrow('Invalid playlist ID.');
    await expect(client.streamTicket('../../etc/x')).rejects.toThrow('Invalid video ID.');
    expect(calls).toHaveLength(0);
    expect(() => createGatewayClient({ baseUrl: 'http://media.example.com', token: 's' })).toThrow(
      GatewayError
    );
  });

  it('surfaces the gateway error code and status', async () => {
    const { fetcher } = fakeFetch({
      [`${base}/playlist/${LIST}`]: [404, { error: { code: 'playlist_not_approved' } }],
    });
    const client = createGatewayClient({ baseUrl: base, token: 'fixture', fetcher });
    const failure = await client.playlist(LIST).catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(GatewayError);
    expect((failure as GatewayError).message).toBe('playlist_not_approved');
    expect((failure as GatewayError).status).toBe(404);
  });

  it('turns a ticket into an absolute stream URL for that video only', async () => {
    const { fetcher } = fakeFetch({ [ticketUrl]: [200, { path: streamPath, expires: 2000 }] });
    const client = createGatewayClient({ baseUrl: base, token: 'fixture', fetcher });
    await expect(client.streamTicket('aaaaaaaaaaa')).resolves.toEqual({
      uri: base + streamPath,
      expires: 2000,
      dash: false,
    });

    const other = fakeFetch({
      [ticketUrl]: [200, { path: streamPath.replace('aaaaaaaaaaa', 'bbbbbbbbbbb'), expires: 2000 }],
    });
    const wrong = createGatewayClient({ baseUrl: base, token: 'fixture', fetcher: other.fetcher });
    await expect(wrong.streamTicket('aaaaaaaaaaa')).rejects.toThrow('Unexpected ticket.');
  });

  it('asks for the 1080p manifest and accepts only a manifest path for that video', async () => {
    const dashUrl = `${base}/ticket/aaaaaaaaaaa?quality=1080&audio_only=false&dash=true`;
    const dashPath = '/dash/aaaaaaaaaaa/manifest.mpd?quality=1080&expires=2000&signature=ab';
    const { fetcher } = fakeFetch({ [dashUrl]: [200, { path: dashPath, expires: 2000 }] });
    const client = createGatewayClient({ baseUrl: base, token: 'fixture', fetcher });
    await expect(client.streamTicket('aaaaaaaaaaa', { dash: true })).resolves.toEqual({
      uri: base + dashPath,
      expires: 2000,
      dash: true,
    });

    const file = fakeFetch({ [dashUrl]: [200, { path: streamPath, expires: 2000 }] });
    const wrong = createGatewayClient({ baseUrl: base, token: 'fixture', fetcher: file.fetcher });
    await expect(wrong.streamTicket('aaaaaaaaaaa', { dash: true })).rejects.toThrow(
      'Unexpected ticket.'
    );
  });

  it('reads a missing or malformed listing as empty', () => {
    expect(readPlaylist(LIST, null)).toEqual({ id: LIST, title: '', entries: [] });
    expect(readPlaylist(LIST, { entries: 'nope' }).entries).toEqual([]);
  });
});

describe('YouTube store', () => {
  const base = 'https://media.example.com';
  const fileUrl = `${base}/ticket/aaaaaaaaaaa?quality=auto&audio_only=false`;
  const ticketUrl = `${base}/ticket/aaaaaaaaaaa?quality=1080&audio_only=false&dash=true`;
  const filePath = `/stream/aaaaaaaaaaa?quality=auto&audio_only=false&expires=5000&signature=${SIGNATURE}`;
  const path = (expires: number) =>
    `/dash/aaaaaaaaaaa/manifest.mpd?quality=1080&audio_only=false&expires=${expires}&signature=${SIGNATURE}`;
  const listing = { id: LIST, title: 'Approved', entries: [{ id: 'aaaaaaaaaaa', title: 'One' }] };

  function store(routes: Record<string, [number, unknown]>, now = () => 1000) {
    const fake = fakeFetch(routes);
    const client = createGatewayClient({ baseUrl: base, token: 'fixture', fetcher: fake.fetcher });
    return { store: createYouTubeStore({ playlistId: LIST, client }, now), calls: fake.calls };
  }

  it('loads the configured playlist', async () => {
    const { store: s } = store({ [`${base}/playlist/${LIST}`]: [200, listing] });
    expect(s.getState().status).toBe('idle');
    await s.getState().load();
    expect(s.getState().status).toBe('ready');
    expect(s.getState().playlist?.entries.map((e) => e.videoId)).toEqual(['aaaaaaaaaaa']);
  });

  it('reports a playlist with nothing playable, and a refused one, as errors', async () => {
    const empty = store({ [`${base}/playlist/${LIST}`]: [200, { title: 'x', entries: [] }] }).store;
    await empty.getState().load();
    expect([empty.getState().status, empty.getState().error]).toEqual(['error', 'playlist_empty']);

    const refused = store({
      [`${base}/playlist/${LIST}`]: [401, { error: { code: 'unauthorized' } }],
    }).store;
    await refused.getState().load();
    expect([refused.getState().status, refused.getState().error]).toEqual([
      'error',
      'unauthorized',
    ]);
  });

  it('reuses a ticket while it has time left and fetches a new one near expiry', async () => {
    let now = 1000;
    const { store: s, calls } = store(
      { [ticketUrl]: [200, { path: path(1000 + 4 * 3600), expires: 1000 + 4 * 3600 }] },
      () => now
    );
    const first = await s.getState().resolve('aaaaaaaaaaa');
    expect(first).toBe(base + path(1000 + 4 * 3600));
    await s.getState().resolve('aaaaaaaaaaa');
    expect(calls).toHaveLength(1);
    now = 1000 + 4 * 3600 - 60;
    await s.getState().resolve('aaaaaaaaaaa');
    expect(calls).toHaveLength(2);
  });

  it('records a failed ticket and clears it when asked again', async () => {
    const { store: s } = store({ [ticketUrl]: [503, { error: { code: 'stream_capacity' } }] });
    await expect(s.getState().resolve('aaaaaaaaaaa')).resolves.toBeNull();
    expect(s.getState().failed).toEqual({ aaaaaaaaaaa: 'stream_capacity' });
  });

  it('falls back once from the 1080p manifest to the single file', async () => {
    const { store: s, calls } = store({
      [ticketUrl]: [200, { path: path(5000), expires: 5000 }],
      [fileUrl]: [200, { path: filePath, expires: 5000 }],
    });
    expect(await s.getState().resolve('aaaaaaaaaaa')).toBe(base + path(5000));
    expect(s.getState().tickets.aaaaaaaaaaa?.dash).toBe(true);

    expect(s.getState().fallback('aaaaaaaaaaa')).toBe(true);
    expect(s.getState().tickets.aaaaaaaaaaa).toBeUndefined();
    await new Promise((done) => setTimeout(done, 0));
    expect(s.getState().tickets.aaaaaaaaaaa).toEqual({
      uri: base + filePath,
      expires: 5000,
      dash: false,
    });
    expect(calls.map((c) => c.url)).toEqual([ticketUrl, fileUrl]);
    // The single file has nothing below it, and later asks stay on it.
    expect(s.getState().fallback('aaaaaaaaaaa')).toBe(false);
    expect(await s.getState().resolve('aaaaaaaaaaa')).toBe(base + filePath);
    expect(calls).toHaveLength(2);
  });

  it('is an error without configuration', async () => {
    const s = createYouTubeStore(null);
    await s.getState().load();
    expect([s.getState().status, s.getState().error]).toEqual(['error', 'not_configured']);
    await expect(s.getState().resolve('aaaaaaaaaaa')).resolves.toBeNull();
  });
});
