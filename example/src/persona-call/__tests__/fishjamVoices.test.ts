/** Each person's track becomes their own PCM; none of them plays flat. */
import { createFishjamSession, type CallEvents } from '../callTransport';
import { trustedAvatar } from '../personaSplat';

function rig(extract: boolean) {
  const on = new Map<string, (...a: unknown[]) => void>();
  const client = {
    on: (name: string, fn: (...a: unknown[]) => void) => on.set(name, fn),
    connect: async () => {},
    addTrack: () => 'mine',
    removeTrack: jest.fn(),
    disconnect: jest.fn(),
    subscribeData: () => () => {},
    createDataChannels: async () => {},
  };
  const taps = new Map<string, (b: { data: ArrayBuffer; sampleRate: number }) => void>();
  const stopped: string[] = [];
  const mic = { id: 'mic', kind: 'audio', enabled: true, stop: jest.fn() };
  const session = createFishjamSession({
    leaveFlushMs: 0,
    driver: () => ({
      FishjamClient: function Client() {
        return client;
      },
      mediaDevices: {
        getUserMedia: async () => ({ getAudioTracks: () => [mic], getTracks: () => [mic] }),
      },
      startAudioExtraction: extract
        ? (track, _options, onData) => {
            taps.set(track.id, onData);
            return () => stopped.push(track.id);
          }
        : undefined,
    }),
  });
  const heard: string[] = [];
  const events: CallEvents = {
    peerJoined: () => {},
    peerLeft: () => {},
    remoteTrack: () => {},
    dropped: () => {},
    peerVoice: (peer, _pcm, rate) => heard.push(`${peer}@${rate}`),
    peerVoiceEnded: (peer) => heard.push(`${peer} ended`),
    micVoice: () => heard.push('mic'),
  };
  const track = (peer: string) => {
    const t = { id: `t-${peer}`, kind: 'audio', enabled: true };
    on.get('trackReady')?.({ track: t, peer: { id: peer } });
    return t;
  };
  return { session, events, on, taps, stopped, heard, track };
}
const ticket = { url: 'wss://x', peerToken: 't', control: null };

it('taps every voice and the mic, silences the flat copies and stops cleanly', async () => {
  const r = rig(true);
  expect(await r.session.join(ticket, r.events)).toBe(true);
  const a = r.track('ann');
  const b = r.track('bo');
  expect([a.enabled, b.enabled]).toEqual([false, false]);
  const batch = { data: new ArrayBuffer(8), sampleRate: 24000 };
  r.taps.get('t-bo')!(batch);
  r.taps.get('mic')!(batch);
  r.on.get('trackRemoved')!({ track: { id: 't-bo' }, peer: { id: 'bo' } });
  expect(r.heard).toEqual(['bo@24000', 'mic', 'bo ended']);
  await r.session.leave();
  expect(r.stopped.sort()).toEqual(['mic', 't-ann', 't-bo']);
});

it('lets a person be heard flat when the build cannot tap them', async () => {
  const r = rig(false);
  await r.session.join(ticket, r.events);
  expect(r.track('ann').enabled).toBe(true);
});

it('fetches a caller’s avatar only from a host we already trust', () => {
  const env = {
    remoteManifestUrl: 'https://cdn.mine.dev/mina/manifest.json',
    selfManifestUrl: null,
    avatarHosts: ['avatars.friend.dev'],
  };
  expect(trustedAvatar('https://cdn.mine.dev/ann/manifest.json', env)).toBeTruthy();
  expect(trustedAvatar('https://avatars.friend.dev/bo.json', env)).toBeTruthy();
  for (const bad of [
    'https://evil.dev/x.json',
    'http://avatars.friend.dev/bo.json',
    'https://cdn.mine.dev.evil.dev/x.json',
    'https://cdn.mine.dev@evil.dev/x.json',
    'file:///etc/passwd',
    null,
  ])
    expect(trustedAvatar(bad, env)).toBeNull();
});
