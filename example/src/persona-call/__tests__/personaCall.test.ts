import { createAudioTimeline } from '../mediaClock';
import {
  demoSeatsOf,
  fixtureSession,
  usePersonaCall,
  PERSONA_PCM_RATE,
} from '../personaCall.store';
import { writeHeadPose } from '../tracking';
import type { ControlHandlers, ControlMessage } from '../callTransport';
import type { PersonaAudio } from '../personaAudio';

const initial = usePersonaCall.getState();
const state = () => usePersonaCall.getState();

/** Int16 PCM buffer, `seconds` long at the persona rate. */
const pcm = (seconds: number, amp = 8000): ArrayBuffer =>
  new Int16Array(Math.floor(seconds * PERSONA_PCM_RATE)).fill(amp).buffer;

const makeDeps = () => {
  let now = 0;
  const clock = { now: () => now };
  const timeline = createAudioTimeline(clock);
  const audio: PersonaAudio = {
    available: true,
    pushPcm: jest.fn((bytes: ArrayBuffer, rate: number) =>
      timeline.feed(new Int16Array(bytes).length / rate)
    ),
    setEmitter: jest.fn(),
    setListener: jest.fn(),
    interrupt: jest.fn(() => timeline.interrupt()),
    position: () => timeline.position(),
    dispose: jest.fn(),
  };
  const session = fixtureSession();
  const send = jest.fn(() => true);
  let handlers: ControlHandlers | null = null;
  const controlSocket = jest.fn((_url: string, h: ControlHandlers) => {
    handlers = h;
    return { open: true, send, close: jest.fn() };
  });
  const fetchTicket = jest.fn(async () => ({
    url: 'wss://fishjam.test/connect',
    peerToken: 'peer-token',
    control: 'wss://relay.test/control',
  }));
  return {
    deps: { session, audio, clock, timeline, fetchTicket, controlSocket, sessionUrl: 'https://x' },
    audio,
    session,
    send,
    handlers: () => handlers!,
    advance: (s: number) => (now += s),
  };
};

beforeEach(async () => {
  await usePersonaCall.getState().endCall(); // clears the module runtime
  usePersonaCall.setState(initial, true);
});

it('starts idle, muted off, persona at the home placement', () => {
  expect(state().phase).toBe('idle');
  expect(state().persona.position[2]).toBeCloseTo(-1.5);
  expect(state().remoteAsset).toBe('missing');
});

it('fails honestly with no session endpoint configured', async () => {
  await state().startCall({ sessionUrl: null });
  expect(state().phase).toBe('failed');
  expect(state().error).toMatch(/SESSION_URL/);
});

it('runs the full call lifecycle with a fixture session', async () => {
  const { deps } = makeDeps();
  await state().startCall(deps);
  expect(state().phase).toBe('connected');
  expect(state().ai).toBe('listening'); // the persona peer joined
  expect(state().caps.fishjam).toBe(true);
  expect(state().caps.control).toBe(true);
  await state().endCall();
  expect(state().phase).toBe('ended');
  expect(state().ai).toBe('offline');
});

it('rejects a bad ticket instead of joining', async () => {
  const { deps } = makeDeps();
  deps.fetchTicket = jest.fn(async () => {
    throw new Error('session endpoint answered 503');
  });
  await state().startCall(deps);
  expect(state().phase).toBe('failed');
  expect(state().error).toMatch('503');
});

it('persona PCM feeds audio + speech, and driveFrame reports speaking', async () => {
  const { deps, audio, handlers, advance } = makeDeps();
  await state().startCall(deps);
  handlers().onPcm(pcm(0.3));
  expect(audio.pushPcm).toHaveBeenCalled();
  advance(0.05);
  state().driveFrame();
  expect(state().remoteSpeaking).toBe(true);
  expect(audio.setEmitter).toHaveBeenCalled();
});

it('a relay interrupt stops voice + face on the spot', async () => {
  const { deps, audio, handlers, advance } = makeDeps();
  await state().startCall(deps);
  handlers().onPcm(pcm(0.3));
  advance(0.05);
  state().driveFrame();
  handlers().onMessage({ type: 'interrupt' } as ControlMessage);
  expect(audio.interrupt).toHaveBeenCalled();
  expect(state().remoteSpeaking).toBe(false);
  expect(state().ai).toBe('listening');
});

it('a local barge-in tells the relay and flushes playback', async () => {
  const { deps, audio, send } = makeDeps();
  await state().startCall(deps);
  state().interrupt();
  expect(send).toHaveBeenCalledWith({ type: 'interrupt' });
  expect(audio.interrupt).toHaveBeenCalled();
});

it('mute + volume round-trip through the session', async () => {
  const { deps, session } = makeDeps();
  const setMuted = jest.spyOn(session, 'setMuted');
  const setVolume = jest.spyOn(session, 'setVolume');
  await state().startCall(deps);
  await state().toggleMute();
  expect(state().muted).toBe(true);
  expect(setMuted).toHaveBeenCalledWith(true);
  await state().setVolume(1.4);
  expect(state().volume).toBe(1); // clamped
  expect(setVolume).toHaveBeenCalledWith(1);
});

it('dragging clamps to comfort limits and recenter returns to the viewer', async () => {
  writeHeadPose([0, 1.6, 0], [0, 0, -1], [0, 1, 0]);
  state().movePersona([5, 3, 5]);
  expect(Math.hypot(state().persona.position[0], state().persona.position[2])).toBeLessThanOrEqual(
    3.0
  );
  state().recenter();
  expect(Math.hypot(state().persona.position[0], state().persona.position[2])).toBeCloseTo(1.5);
  expect(state().persona.position[1]).toBeCloseTo(1.6);
});

it('self-preview is off by default and toggles', () => {
  expect(state().selfPreview).toBe(false);
  state().toggleSelfPreview();
  expect(state().selfPreview).toBe(true);
});

it('chrome auto-hides after the idle window while connected', async () => {
  const { deps } = makeDeps();
  jest.useFakeTimers();
  try {
    await state().startCall(deps);
    expect(state().chrome).toBe(true);
    jest.setSystemTime(Date.now() + 7000);
    state().tickChrome(6000);
    expect(state().chrome).toBe(false);
  } finally {
    jest.useRealTimers();
  }
});

it('accepts a valid manifest, rejects a broken one, keeps missing otherwise', () => {
  expect(state().remoteAsset).toBe('missing');
  state().reportRemoteManifest({ version: 2 });
  expect(state().remoteAsset).toBe('invalid');
  expect(state().remoteAssetDetail).toBeTruthy();
  state().reportRemoteManifest({
    version: 1,
    format: 'ply',
    splatCount: 50000,
    splats: { bytes: 100, sha256: 'a'.repeat(64) },
    rig: { bytes: 100, sha256: 'b'.repeat(64) },
    alignment: { rotation: [0, 0, 0, 1] },
    targets: { androidXR: {} },
  });
  expect(state().remoteAsset).toBe('loaded');
});

it('endCall with nothing running is safe', async () => {
  await expect(state().endCall()).resolves.toBeUndefined();
});

it('preloads the remote manifest into a loaded verdict', async () => {
  const fetchManifest = jest.fn(async () => ({
    version: 1,
    format: 'ply',
    splatCount: 50000,
    splats: { bytes: 100, sha256: 'a'.repeat(64) },
    rig: { bytes: 100, sha256: 'b'.repeat(64) },
    alignment: { rotation: [0, 0, 0, 1] },
    targets: { androidXR: {} },
  }));
  await state().preloadRemoteAsset('https://cdn.test/persona.json', fetchManifest);
  expect(fetchManifest).toHaveBeenCalledWith('https://cdn.test/persona.json');
  expect(state().remoteAsset).toBe('loaded');
  // a settled verdict is not re-fetched
  await state().preloadRemoteAsset('https://cdn.test/persona.json', fetchManifest);
  expect(fetchManifest).toHaveBeenCalledTimes(1);
});

it('reports a failed manifest fetch instead of hanging', async () => {
  await state().preloadRemoteAsset('https://cdn.test/down.json', async () => {
    throw new Error('manifest fetch failed: HTTP 404');
  });
  expect(state().remoteAsset).toBe('invalid');
  expect(state().remoteAssetDetail).toContain('HTTP 404');
});

it('stays missing without a manifest URL', async () => {
  const fetchManifest = jest.fn();
  await state().preloadRemoteAsset(null, fetchManifest);
  expect(fetchManifest).not.toHaveBeenCalled();
  expect(state().remoteAsset).toBe('missing');
});

it('demo seats fill the last empty seats and give them back to people', () => {
  expect(demoSeatsOf([], 0)).toEqual([]);
  expect(demoSeatsOf([], 1)).toEqual(['remote3']);
  expect(demoSeatsOf([], 2)).toEqual(['remote2', 'remote3']);
  expect(demoSeatsOf([{ id: 'remote2' }], 2)).toEqual(['remote3']);
  expect(demoSeatsOf([{ id: 'remote2' }, { id: 'remote3' }], 2)).toEqual([]);
});
