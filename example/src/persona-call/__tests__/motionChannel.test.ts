/* eslint-disable no-bitwise -- u32 ids and a seeded generator */
import { createFishjamSession, createFixtureSession } from '../callTransport';
import {
  createFixtureNetwork,
  createMotionLink,
  type LocalMotion,
  type MotionControlMessage,
  type MotionLink,
} from '../motionChannel';
import {
  FACE_CHANNELS,
  HAND_JOINTS,
  MOTION_PACKET_BYTES,
  WRIST,
  decode,
  encode,
  peerHash,
  type MotionFrame,
} from '../motionPacket';

const motion = (yaw = 0.3): LocalMotion => {
  const face = { weights: new Float32Array(FACE_CHANNELS), tracked: new Uint8Array(FACE_CHANNELS) };
  face.weights[24] = 0.6;
  face.tracked[24] = 1;
  return {
    face,
    head: { position: [0.01, -0.02, 0.03], rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] },
    left: null,
    right: {
      joints: Array.from({ length: HAND_JOINTS }, (_, j) =>
        j === WRIST ? ([0.2, -0.3, 0.4] as [number, number, number]) : null
      ),
      wristRotation: null,
    },
  };
};

function room(opts: { loss?: number; jitterMs?: number; latencyMs?: number } = {}) {
  let now = 1000;
  let seed = 7;
  const random = () => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return (seed >>> 8) / 0x1000000;
  };
  const network = createFixtureNetwork({ now: () => now, random, ...opts });
  const member = (peerId: string) => {
    const link = createMotionLink({
      publishBytes: network.transportFor(peerId),
      now: () => now,
      random,
    });
    const frames: { peerId: string; frame: MotionFrame; at: number }[] = [];
    const controls: { peerId: string; message: MotionControlMessage }[] = [];
    link.onFrame((id, frame, at) => frames.push({ peerId: id, frame, at }));
    link.onControl((id, message) => controls.push({ peerId: id, message }));
    return { link, frames, controls, join: () => network.join(peerId, link) };
  };
  return {
    network,
    member,
    pump: () => network.pump(),
    advance: (ms: number) => (now += ms),
    now: () => now,
  };
}

/** A packet as `link`'s peer would send it, with fields overridden. */
const forged = (link: MotionLink, over: Partial<MotionFrame>): Uint8Array =>
  encode({
    sender: link.local!.sender,
    session: link.local!.session,
    sequence: 1,
    senderTimeMs: 5,
    ...motion(),
    ...over,
  });

describe('motion link round trip', () => {
  it('carries motion on the lossy channel and control on the reliable one', () => {
    const r = room({ latencyMs: 20 });
    const a = r.member('peer-a');
    const b = r.member('peer-b');
    a.join();
    b.join();
    expect(a.link.publish(motion(0.3))).toBe(true);
    expect(a.link.send({ type: 'join' })).toBe(true);
    expect(a.link.send({ type: 'manifest', url: 'https://cdn.test/mike/manifest.json' })).toBe(
      true
    );
    r.pump();
    expect(b.frames).toHaveLength(0);
    r.advance(20);
    r.pump();

    expect(b.frames).toHaveLength(1);
    const got = b.frames[0];
    expect(got.peerId).toBe('peer-a');
    expect(got.at).toBe(r.now());
    expect(got.frame.sender).toBe(peerHash('peer-a'));
    expect(got.frame.session).toBe(a.link.local!.session);
    expect(got.frame.sequence).toBe(0);
    expect(got.frame.face.weights[24]).toBeCloseTo(0.6, 2);
    expect(got.frame.head!.rotation[1]).toBeCloseTo(Math.sin(0.15), 2);
    expect(got.frame.right!.joints[WRIST]).toEqual([0.2, -0.3, 0.4]);
    expect(b.controls).toEqual([
      { peerId: 'peer-a', message: { type: 'join', session: a.link.local!.session } },
      {
        peerId: 'peer-a',
        message: { type: 'manifest', url: 'https://cdn.test/mike/manifest.json' },
      },
    ]);
    expect(r.network.sent.filter((p) => p.channel === 'lossy').map((p) => p.bytes)).toEqual([
      MOTION_PACKET_BYTES,
    ]);
  });

  it('numbers packets and stamps them with the sender clock', () => {
    const r = room();
    const a = r.member('a');
    const b = r.member('b');
    a.join();
    b.join();
    a.link.publish(motion());
    r.advance(33);
    a.link.publish(motion());
    r.pump();
    expect(b.frames.map((f) => [f.frame.sequence, f.frame.senderTimeMs])).toEqual([
      [0, 1000],
      [1, 1033],
    ]);
  });

  it('draws a new session id on every join', () => {
    const r = room();
    const a = r.member('a');
    a.join();
    const first = a.link.local!.session;
    r.network.leave('a');
    expect(a.link.local).toBeNull();
    a.join();
    expect(a.link.local!.session).not.toBe(first);
  });

  it('drops, delays and reorders lossy packets but never reliable ones', () => {
    const r = room({ loss: 0.1, jitterMs: 80, latencyMs: 30 });
    const a = r.member('a');
    const b = r.member('b');
    a.join();
    b.join();
    for (let i = 0; i < 300; i += 1) {
      a.link.publish(motion());
      if (i % 30 === 0) a.link.send({ type: 'join' });
      r.advance(1000 / 30);
      r.pump();
    }
    r.advance(200);
    r.pump();
    const seqs = b.frames.map((f) => f.frame.sequence);
    expect(seqs.length).toBeGreaterThan(240);
    expect(seqs.length).toBeLessThan(300);
    expect(seqs.some((s, i) => i > 0 && s < seqs[i - 1])).toBe(true);
    expect(b.controls).toHaveLength(10);
  });

  it('queues control until the channels are ready, and refuses motion until then', () => {
    const sent: { channel: string }[] = [];
    const link = createMotionLink({
      publishBytes: (_d, channel) => sent.push({ channel }),
      now: () => 0,
    });
    expect(link.send({ type: 'join' })).toBe(false);
    link.joined('me', ['you']);
    expect(link.send({ type: 'join' })).toBe(true);
    expect(link.publish(motion())).toBe(false);
    expect(sent).toHaveLength(0);
    link.setReady(true);
    expect(sent).toEqual([{ channel: 'reliable' }]);
    expect(link.publish(motion())).toBe(true);
  });

  it('never throws when the data channel send throws or the frame cannot be encoded', () => {
    const link = createMotionLink({
      publishBytes: () => {
        throw new Error('channel not ready');
      },
      now: () => 0,
    });
    link.joined('me', []);
    link.setReady(true);
    expect(link.publish(motion())).toBe(false);
    const far = motion();
    far.head = { position: [40, 0, 0], rotation: [0, 0, 0, 1] };
    expect(() => link.publish(far)).not.toThrow();
    expect(link.send({ type: 'leave' })).toBe(true);
  });
});

describe('publish hygiene', () => {
  const ready = () => {
    const sent: Uint8Array[] = [];
    const link = createMotionLink({ publishBytes: (d) => sent.push(d), now: () => 0 });
    link.joined('me', ['you']);
    link.setReady(true);
    sent.length = 0;
    return { link, sent };
  };

  it('sends the rest of a frame when one weight or joint is not finite, and counts it', () => {
    const { link, sent } = ready();
    const m = motion();
    m.face.weights[24] = NaN;
    m.face.weights[30] = 0.4;
    m.face.tracked[30] = 1;
    m.right!.joints[10] = [NaN, 0, 0];
    expect(link.publish(m)).toBe(true);
    const frame = decode(sent[0])!;
    expect(frame.face.tracked[24]).toBe(0);
    expect(frame.face.weights[30]).toBeCloseTo(0.4, 2);
    expect(frame.right!.joints[10]).toBeNull();
    expect(frame.right!.joints[WRIST]).toEqual([0.2, -0.3, 0.4]);
    expect(frame.head).not.toBeNull();
    expect(link.repaired).toBe(2);
  });

  it('drops a head or hand it cannot place, keeping the rest', () => {
    const { link, sent } = ready();
    const m = motion();
    m.head = { position: [40, 0, 0], rotation: [0, 0, 0, 1] };
    expect(link.publish(m)).toBe(true);
    const frame = decode(sent[0])!;
    expect(frame.head).toBeNull();
    expect(frame.right).not.toBeNull();
    expect(link.repaired).toBe(1);
  });

  it('never lets the motion overwrite the stamped sender, session or sequence', () => {
    const { link, sent } = ready();
    const forgedMotion = { ...motion(), sender: 1, session: 2, sequence: 3 } as LocalMotion;
    link.publish(forgedMotion);
    const frame = decode(sent[0])!;
    expect(frame.sender).toBe(peerHash('me'));
    expect(frame.session).toBe(link.local!.session);
    expect(frame.sequence).toBe(0);
  });
});

describe('sender check', () => {
  const setup = () => {
    const r = room();
    const a = r.member('peer-a');
    const b = r.member('peer-b');
    a.join();
    b.join();
    return { r, a, b };
  };

  it('accepts a room peer and maps it to its peer id', () => {
    const { a, b } = setup();
    b.link.receive(forged(a.link, {}), 'lossy');
    expect(b.frames.map((f) => f.peerId)).toEqual(['peer-a']);
    expect(b.link.rejected).toBe(0);
  });

  it('rejects a sender that is not in the room', () => {
    const { a, b } = setup();
    b.link.receive(forged(a.link, { sender: peerHash('stranger') }), 'lossy');
    expect(b.frames).toHaveLength(0);
    expect(b.link.rejected).toBe(1);
  });

  it('rejects our own packets echoed back', () => {
    const { b } = setup();
    b.link.receive(forged(b.link, {}), 'lossy');
    expect(b.frames).toHaveLength(0);
    expect(b.link.rejected).toBe(1);
  });

  it('rejects a peer once it has left', () => {
    const { r, a, b } = setup();
    const packet = forged(a.link, {});
    r.network.leave('peer-a');
    b.link.receive(packet, 'lossy');
    expect(b.frames).toHaveLength(0);
  });

  it('rejects a room peer id used with another session than the one it announced', () => {
    const { r, a, b } = setup();
    a.link.send({ type: 'join' });
    r.pump();
    b.link.receive(forged(a.link, { session: (a.link.local!.session + 1) >>> 0 }), 'lossy');
    expect(b.frames).toHaveLength(0);
    b.link.receive(forged(a.link, {}), 'lossy');
    expect(b.frames).toHaveLength(1);
  });

  it('locks an unannounced peer to the first session it sent', () => {
    const { a, b } = setup();
    b.link.receive(forged(a.link, {}), 'lossy');
    b.link.receive(forged(a.link, { session: 99, sequence: 2 }), 'lossy');
    expect(b.frames).toHaveLength(1);
    expect(b.link.rejected).toBe(1);
  });

  it('rejects spoofed control and malformed bytes', () => {
    const { a, b } = setup();
    const json = (o: unknown) => Uint8Array.from(JSON.stringify(o), (c) => c.charCodeAt(0));
    b.link.receive(
      json({ v: 1, sender: peerHash('stranger'), type: 'join', session: 1 }),
      'reliable'
    );
    b.link.receive(
      json({ v: 1, sender: a.link.local!.sender, type: 'leave', session: 12345 }),
      'reliable'
    );
    b.link.receive(
      json({ v: 1, sender: a.link.local!.sender, type: 'manifest', url: 'ftp://cdn.test/x' }),
      'reliable'
    );
    b.link.receive(Uint8Array.from([1, 2, 3]), 'reliable');
    b.link.receive(new Uint8Array(MOTION_PACKET_BYTES), 'lossy');
    b.link.receive(new Uint8Array(12), 'lossy');
    expect(b.controls).toHaveLength(0);
    expect(b.frames).toHaveLength(0);
    expect(b.link.rejected).toBe(6);
  });

  it('rejects both peers when their ids collide on the same hash', () => {
    const link = createMotionLink({ publishBytes: () => {}, now: () => 0 });
    // FNV-1a over UTF-16 units: these two ids are different strings with one hash.
    const ids = findCollision();
    link.joined('me', ids);
    const frames: string[] = [];
    link.onFrame((id) => frames.push(id));
    link.receive(
      encode({ sender: peerHash(ids[0]), session: 1, sequence: 1, senderTimeMs: 0, ...motion() }),
      'lossy'
    );
    expect(frames).toHaveLength(0);
  });
});

describe('left sessions', () => {
  it('refuses packets of a session that sent leave until the peer joins again', () => {
    const r = room();
    const a = r.member('peer-a');
    const b = r.member('peer-b');
    a.join();
    b.join();
    a.link.send({ type: 'join' });
    a.link.send({ type: 'leave' });
    r.pump();
    expect(b.controls.map((c) => c.message.type)).toEqual(['join', 'leave']);
    b.link.receive(forged(a.link, {}), 'lossy');
    expect(b.frames).toHaveLength(0);
    a.link.send({ type: 'join' });
    r.pump();
    b.link.receive(forged(a.link, { sequence: 2 }), 'lossy');
    expect(b.frames).toHaveLength(1);
  });
});

describe('manifest messages', () => {
  it('accepts only https manifest URLs', () => {
    const r = room();
    const a = r.member('peer-a');
    const b = r.member('peer-b');
    a.join();
    b.join();
    a.link.send({ type: 'manifest', url: 'http://cdn.test/m.json' });
    a.link.send({ type: 'manifest', url: 'https://cdn.test/m.json' });
    r.pump();
    expect(b.controls.map((c) => c.message)).toEqual([
      { type: 'manifest', url: 'https://cdn.test/m.json' },
    ]);
    expect(b.link.rejected).toBe(1);
  });
});

/** Two short ids with the same 32-bit FNV-1a hash, found by birthday search. */
function findCollision(): [string, string] {
  const seen = new Map<number, string>();
  for (let i = 0; ; i += 1) {
    const id = `p${i.toString(36)}`;
    const h = peerHash(id);
    const other = seen.get(h);
    if (other) return [other, id];
    seen.set(h, id);
  }
}

describe('fixture session', () => {
  it('joins its network and lets tests inject raw packets', async () => {
    let now = 0;
    const network = createFixtureNetwork({ now: () => now });
    const local = createFixtureSession({ network, peerId: 'local', now: () => now });
    const remote = createMotionLink({
      publishBytes: network.transportFor('remote'),
      now: () => now,
    });
    network.join('remote', remote);
    const events = {
      peerJoined: jest.fn(),
      peerLeft: jest.fn(),
      remoteTrack: jest.fn(),
      dropped: jest.fn(),
    };
    const peers: string[][] = [];
    local.motion!.onPeers((ids) => peers.push([...ids]));
    const frames: string[] = [];
    local.motion!.onFrame((id) => frames.push(id));
    await local.join({ url: 'wss://x', peerToken: 't', control: null }, events);
    expect(peers).toEqual([['remote']]);
    expect(events.peerJoined).toHaveBeenCalledWith('persona');
    local.inject(
      encode({
        sender: peerHash('remote'),
        session: remote.local!.session,
        sequence: 0,
        senderTimeMs: 0,
        ...motion(),
      }),
      'lossy'
    );
    expect(frames).toEqual(['remote']);
    now += 10;
    await local.leave();
    expect(local.motion!.local).toBeNull();
  });
});

describe('Fishjam session motion channel', () => {
  type Handler = (...args: any[]) => void;
  const fakeDriver = (opts: { dataChannels: 'ok' | 'reject' | 'throw' }) => {
    const handlers = new Map<string, Handler>();
    const subscribers: { cb: (d: Uint8Array) => void; reliable: boolean }[] = [];
    const published: { data: Uint8Array; reliable: boolean }[] = [];
    const client = {
      connect: jest.fn(async () => {
        handlers.get('joined')?.('me', [{ id: 'persona-agent' }, { id: 'human-2' }], []);
      }),
      on: (event: string, h: Handler) => handlers.set(event, h),
      subscribeData: jest.fn((cb: (d: Uint8Array) => void, o: { reliable: boolean }) => {
        subscribers.push({ cb, reliable: o.reliable });
        return () => {};
      }),
      createDataChannels: jest.fn(() => {
        if (opts.dataChannels === 'throw') throw new Error('data channels disabled');
        return opts.dataChannels === 'ok'
          ? Promise.resolve()
          : Promise.reject(new Error('sctp failed'));
      }),
      getDataChannelsReadiness: () => opts.dataChannels === 'ok',
      getLocalTrackAudioLevel: jest.fn(async (trackId: string) =>
        trackId === 'track-1' ? { level: 0.05 } : null
      ),
      publishData: jest.fn((data: Uint8Array, o: { reliable: boolean }) =>
        published.push({ data, reliable: o.reliable })
      ),
      addTrack: jest.fn(() => 'track-1'),
      removeTrack: jest.fn(async () => {}),
      disconnect: jest.fn(),
    };
    const driver = () => ({
      FishjamClient: function FishjamClient() {
        return client;
      } as unknown as new () => typeof client,
      mediaDevices: {
        getUserMedia: async () => ({
          getAudioTracks: () => [{ kind: 'audio', enabled: true }],
          getTracks: () => [],
        }),
      },
    });
    return { driver, client, handlers, subscribers, published };
  };
  const events = () => ({
    peerJoined: jest.fn(),
    peerLeft: jest.fn(),
    remoteTrack: jest.fn(),
    dropped: jest.fn(),
  });
  const ticket = { url: 'wss://fishjam.test', peerToken: 'peer-token', control: null };
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('connects with the token field and opens both channels after joining', async () => {
    const f = fakeDriver({ dataChannels: 'ok' });
    const session = createFishjamSession({ driver: f.driver, now: () => 0 });
    const ev = events();
    expect(await session.join(ticket, ev)).toBe(true);
    expect(f.client.connect).toHaveBeenCalledWith({
      url: 'wss://fishjam.test',
      token: 'peer-token',
      peerMetadata: {},
    });
    expect(ev.peerJoined.mock.calls.map((c: unknown[]) => c[0])).toEqual([
      'persona-agent',
      'human-2',
    ]);
    expect(f.subscribers.map((s) => s.reliable).sort()).toEqual([false, true]);
    await flush();
    expect(session.motion!.ready).toBe(true);
    expect(session.motion!.publish(motion())).toBe(true);
    expect(f.published[0].reliable).toBe(false);
    expect(f.published[0].data).toHaveLength(MOTION_PACKET_BYTES);
    const lossy = f.subscribers.find((s) => !s.reliable)!;
    const frames: string[] = [];
    session.motion!.onFrame((id) => frames.push(id));
    lossy.cb(
      encode({ sender: peerHash('human-2'), session: 4, sequence: 0, senderTimeMs: 0, ...motion() })
    );
    lossy.cb(
      encode({ sender: peerHash('me'), session: 4, sequence: 0, senderTimeMs: 0, ...motion() })
    );
    expect(frames).toEqual(['human-2']);
  });

  it.each(['reject', 'throw'] as const)(
    'still joins when the data channels %s, and publishing stays a no-op',
    async (dataChannels: 'reject' | 'throw') => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const f = fakeDriver({ dataChannels });
      const session = createFishjamSession({ driver: f.driver, now: () => 0 });
      expect(await session.join(ticket, events())).toBe(true);
      await flush();
      expect(session.motion!.ready).toBe(false);
      expect(session.motion!.publish(motion())).toBe(false);
      expect(f.published).toHaveLength(0);
      await session.leave();
      expect(f.client.disconnect).toHaveBeenCalled();
      warn.mockRestore();
    }
  );

  it('reports the published mic track level and none before joining', async () => {
    const f = fakeDriver({ dataChannels: 'ok' });
    const session = createFishjamSession({ driver: f.driver, now: () => 0 });
    expect(await session.micLevel!()).toBeNull();
    await session.join(ticket, events());
    expect(await session.micLevel!()).toBe(0.05);
    expect(f.client.getLocalTrackAudioLevel).toHaveBeenCalledWith('track-1');
  });

  it('gives the reliable leave a bounded moment to go out before disconnecting', async () => {
    const f = fakeDriver({ dataChannels: 'ok' });
    const session = createFishjamSession({ driver: f.driver, now: () => 0, leaveFlushMs: 50 });
    await session.join(ticket, events());
    await flush();
    jest.useFakeTimers();
    try {
      const leaving = session.leave();
      for (let k = 0; k < 10; k += 1) await Promise.resolve();
      const reliable = f.published.filter((p) => p.reliable);
      expect(reliable).toHaveLength(1);
      expect(JSON.parse(String.fromCharCode(...reliable[0].data)).type).toBe('leave');
      expect(f.client.disconnect).not.toHaveBeenCalled();
      jest.advanceTimersByTime(50);
      await leaving;
      expect(f.client.disconnect).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});
