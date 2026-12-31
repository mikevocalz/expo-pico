import {
  base64ToBytes,
  bytesToBase64,
  createGeminiLiveSession,
  floatToInt16Bytes,
  geminiAudioMessage,
  geminiSetupMessage,
  geminiTextTurn,
  pcmPeak,
  resampleLinear,
  translateLiveFrame,
} from '../geminiLive';
import type { ControlHandlers } from '../callTransport';

const handlers = (): ControlHandlers & {
  pcm: ArrayBuffer[];
  msgs: { type: string }[];
  closed: number[];
} => {
  const self = {
    pcm: [] as ArrayBuffer[],
    msgs: [] as { type: string }[],
    closed: [] as number[],
    onPcm(b: ArrayBuffer) {
      self.pcm.push(b);
    },
    onMessage(m: { type: string }) {
      self.msgs.push(m);
    },
    onClose(c: number) {
      self.closed.push(c);
    },
  };
  return self;
};

class FakeWs {
  static last: FakeWs | null = null;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onclose: ((e: { code?: number }) => void) | null = null;
  constructor(public url: string) {
    FakeWs.last = this;
  }
  send(d: string) {
    this.sent.push(d);
  }
  close() {
    this.onclose?.({ code: 1000 });
  }
  open() {
    this.onopen?.();
  }
  deliver(msg: unknown) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
}

describe('base64', () => {
  it('roundtrips arbitrary bytes', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 255, 17, 240]);
    expect(Array.from(base64ToBytes(bytesToBase64(bytes)))).toEqual(Array.from(bytes));
  });
  it('pads correctly for lengths 1 and 2', () => {
    expect(Array.from(base64ToBytes(bytesToBase64(new Uint8Array([7]))))).toEqual([7]);
    expect(Array.from(base64ToBytes(bytesToBase64(new Uint8Array([7, 9]))))).toEqual([7, 9]);
  });
});

describe('floatToInt16Bytes', () => {
  it('maps -1/0/1 and clamps', () => {
    const out = floatToInt16Bytes(new Float32Array([0, 1, -1, 2, -3]));
    const v = new DataView(out.buffer);
    expect(v.getInt16(0, true)).toBe(0);
    expect(v.getInt16(2, true)).toBe(32767);
    expect(v.getInt16(4, true)).toBe(-32767);
    expect(v.getInt16(6, true)).toBe(32767); // clamped
    expect(v.getInt16(8, true)).toBe(-32767); // clamped
  });
});

describe('resampleLinear', () => {
  it('returns input when rates match', () => {
    const src = new Float32Array([1, 2, 3]);
    expect(resampleLinear(src, 16000, 16000)).toBe(src);
  });
  it('halves the length for 2x downsample', () => {
    const out = resampleLinear(new Float32Array([0, 1, 0, -1]), 32000, 16000);
    expect(out.length).toBe(2);
    expect(out[0]).toBeCloseTo(0, 5);
  });
});

describe('protocol messages', () => {
  it('setup carries model, voice, audio modality and system', () => {
    const m = JSON.parse(geminiSetupMessage({ model: 'm', voice: 'v', system: 's' }));
    expect(m.setup.model).toBe('models/m');
    expect(m.setup.generationConfig.responseModalities).toEqual(['AUDIO']);
    expect(m.setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe(
      'v'
    );
    expect(m.setup.systemInstruction.parts[0].text).toBe('s');
  });
  it('audio message wraps int16 pcm at 16kHz', () => {
    const pcm = floatToInt16Bytes(new Float32Array([0.5, -0.5]));
    const m = JSON.parse(geminiAudioMessage(pcm));
    expect(m.realtimeInput.audio.mimeType).toBe('audio/pcm;rate=16000');
    expect(Array.from(base64ToBytes(m.realtimeInput.audio.data))).toEqual(Array.from(pcm));
  });
  it('text turn completes', () => {
    const m = JSON.parse(geminiTextTurn('hi'));
    expect(m.clientContent.turns[0].parts[0].text).toBe('hi');
    expect(m.clientContent.turnComplete).toBe(true);
  });
});

describe('translateLiveFrame', () => {
  it('routes modelTurn audio to onPcm and marks speaking', () => {
    const h = handlers();
    const pcm = floatToInt16Bytes(new Float32Array([0.25]));
    const used = translateLiveFrame(
      { serverContent: { modelTurn: { parts: [{ inlineData: { data: bytesToBase64(pcm) } }] } } },
      h
    );
    expect(used).toBe(true);
    expect(h.pcm.length).toBe(1);
    expect(new Int16Array(h.pcm[0])[0]).toBe(new Int16Array(pcm.buffer)[0]);
    expect(h.msgs).toContainEqual({ type: 'ai', state: 'speaking' });
  });
  it('interrupt flushes playback and goes listening', () => {
    const h = handlers();
    translateLiveFrame({ serverContent: { interrupted: true } }, h);
    expect(h.msgs[0]).toEqual({ type: 'interrupt' });
    expect(h.msgs[1]).toEqual({ type: 'ai', state: 'listening' });
  });
  it('turnComplete returns to listening', () => {
    const h = handlers();
    translateLiveFrame({ serverContent: { turnComplete: true } }, h);
    expect(h.msgs).toContainEqual({ type: 'ai', state: 'listening' });
  });
  it('ignores unknown frames', () => {
    const h = handlers();
    expect(translateLiveFrame({ goAway: {} }, h)).toBe(false);
    expect(h.pcm.length + h.msgs.length).toBe(0);
  });
});

describe('pcmPeak', () => {
  it('reads the loudest 16-bit sample as a fraction of full scale', () => {
    expect(pcmPeak(floatToInt16Bytes(new Float32Array([0.1, -0.5, 0.25])))).toBeCloseTo(0.5, 3);
    expect(pcmPeak(new Uint8Array(0))).toBe(0);
  });
});

describe('createGeminiLiveSession', () => {
  const make = (extra: Record<string, unknown> = {}) => ({
    session: createGeminiLiveSession({
      token: 'tok',
      wsFactory: (url: string) => new FakeWs(url),
      micFactory: () => ({
        active: true,
        start: jest.fn(async () => {}),
        stop: jest.fn(async () => {}),
        setMuted: jest.fn(),
      }),
      greetingDelayMs: 0,
      ...extra,
    }),
  });

  it('asks for transcripts of both sides and hands each mic chunk to onMicAudio', async () => {
    let chunk: ((bytes: Uint8Array) => void) | null = null;
    const onMicAudio = jest.fn();
    const session = createGeminiLiveSession({
      token: 'tok',
      wsFactory: (url: string) => new FakeWs(url),
      micFactory: (onChunk) => {
        chunk = onChunk;
        return {
          active: true,
          start: jest.fn(async () => {}),
          stop: jest.fn(async () => {}),
          setMuted: jest.fn(),
        };
      },
      greetingDelayMs: 0,
      onMicAudio,
    });
    const joinP = session.join(session.ticket!(), {
      peerJoined: jest.fn(),
      peerLeft: jest.fn(),
      remoteTrack: jest.fn(),
      dropped: jest.fn(),
    });
    const ws = FakeWs.last!;
    ws.open();
    const setup = JSON.parse(ws.sent[0]).setup;
    expect(setup.inputAudioTranscription).toEqual({});
    expect(setup.outputAudioTranscription).toEqual({});
    ws.deliver({ setupComplete: {} });
    await joinP;
    const pcm = floatToInt16Bytes(new Float32Array([0.25]));
    chunk!(pcm);
    expect(onMicAudio).toHaveBeenCalledWith(pcm, 16000);
    expect(JSON.parse(ws.sent[ws.sent.length - 1]).realtimeInput.audio.data).toBe(
      bytesToBase64(pcm)
    );
  });

  it('is unavailable without a token', () => {
    expect(createGeminiLiveSession({ token: null }).available).toBe(false);
  });

  it('joins on setupComplete and exposes one control channel', async () => {
    const { session } = make();
    const peerJoined = jest.fn();
    const joinP = session.join(session.ticket!(), {
      peerJoined,
      peerLeft: jest.fn(),
      remoteTrack: jest.fn(),
      dropped: jest.fn(),
    });
    const ws = FakeWs.last!;
    expect(ws.url).toContain('v1alpha.GenerativeService.BidiGenerateContent?key=tok');
    ws.open();
    expect(JSON.parse(ws.sent[0]).setup.model).toBe('models/gemini-3.8-live');
    ws.deliver({ setupComplete: {} });
    await expect(joinP).resolves.toBe(true);
    expect(peerJoined).toHaveBeenCalledWith('mina');

    // Control binds to the same socket; PCM arrives via handlers.
    const h = handlers();
    const ch = session.openControl!(h);
    ws.deliver({
      serverContent: {
        modelTurn: {
          parts: [
            { inlineData: { data: bytesToBase64(floatToInt16Bytes(new Float32Array([0.5]))) } },
          ],
        },
      },
    });
    expect(h.pcm.length).toBe(1);
    expect(ch.open).toBe(true);
  });

  it('buffers PCM delivered before control attaches', async () => {
    const { session } = make();
    const joinP = session.join(session.ticket!(), {
      peerJoined: jest.fn(),
      peerLeft: jest.fn(),
      remoteTrack: jest.fn(),
      dropped: jest.fn(),
    });
    const ws = FakeWs.last!;
    ws.open();
    ws.deliver({ setupComplete: {} });
    ws.deliver({
      serverContent: {
        modelTurn: {
          parts: [
            { inlineData: { data: bytesToBase64(floatToInt16Bytes(new Float32Array([1]))) } },
          ],
        },
      },
    });
    await joinP;
    const h = handlers();
    session.openControl!(h);
    expect(h.pcm.length).toBe(1);
  });

  it('fails join when the socket dies before setupComplete', async () => {
    const { session } = make();
    const joinP = session.join(session.ticket!(), {
      peerJoined: jest.fn(),
      peerLeft: jest.fn(),
      remoteTrack: jest.fn(),
      dropped: jest.fn(),
    });
    FakeWs.last!.close();
    await expect(joinP).resolves.toBe(false);
  });
});
