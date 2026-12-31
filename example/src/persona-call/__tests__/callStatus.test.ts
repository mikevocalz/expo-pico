import {
  CALL_STATUS,
  CALL_STATUS_TIMING,
  callStatusWakeAt,
  initialCallStatusTrack,
  mapCallStatus,
  plateStatus,
  stepCallStatus,
  transportFromPhase,
  type CallStatusInput,
  type CallStatusTrack,
  type MotionBufferState,
} from '../callStatus';

const { weakAfterMs, minShownMs, reconnectedMs } = CALL_STATUS_TIMING;

const on = (motion: MotionBufferState): CallStatusInput => ({ transport: 'connected', motion });

function run(steps: [number, CallStatusInput][]): CallStatusTrack {
  return steps.reduce(
    (t, [now, input]) => stepCallStatus(t, input, now),
    initialCallStatusTrack(0)
  );
}

describe('mapCallStatus', () => {
  it('maps transport and motion buffer states', () => {
    expect(mapCallStatus({ transport: 'connecting', motion: 'live' })).toBe('connecting');
    expect(mapCallStatus(on('buffering'))).toBe('connecting');
    expect(mapCallStatus(on('live'))).toBe('live');
    expect(mapCallStatus(on('holding'))).toBe('weak');
    expect(mapCallStatus(on('lost'))).toBe('lost');
    expect(mapCallStatus(on('recovering'))).toBe('reconnected');
    expect(mapCallStatus({ transport: 'reconnecting', motion: 'live' })).toBe('weak');
    expect(mapCallStatus({ transport: 'reconnecting', motion: 'lost' })).toBe('lost');
  });

  it('maps call phases to transport states', () => {
    expect(transportFromPhase('joining')).toBe('connecting');
    expect(transportFromPhase('requesting')).toBe('connecting');
    expect(transportFromPhase('connected')).toBe('connected');
    expect(transportFromPhase('reconnecting')).toBe('reconnecting');
    expect(transportFromPhase('idle')).toBeNull();
    expect(transportFromPhase('failed')).toBeNull();
  });
});

describe('CALL_STATUS', () => {
  it('gives every state its own icon and label, so colour is never the only signal', () => {
    const all = Object.values(CALL_STATUS);
    expect(new Set(all.map((p) => p.label)).size).toBe(all.length);
    expect(new Set(all.map((p) => p.icon)).size).toBe(all.length);
    for (const p of all) expect(p.label.length).toBeLessThanOrEqual(16);
  });
});

describe('stepCallStatus', () => {
  it('goes live on first frames without announcing a reconnection', () => {
    const t = run([
      [0, { transport: 'connecting', motion: 'buffering' }],
      [500, on('buffering')],
      [900, on('live')],
    ]);
    expect(t.status).toBe('live');
  });

  it('ignores holding blips shorter than the weak debounce', () => {
    const t = run([
      [0, on('live')],
      [1000, on('holding')],
      [1000 + weakAfterMs - 1, on('holding')],
      [1000 + weakAfterMs + 50, on('recovering')],
      [1200 + weakAfterMs, on('live')],
    ]);
    expect(t.status).toBe('live');
  });

  it('shows weak after the debounce and reconnected on recovery, then live', () => {
    let t = run([
      [0, on('live')],
      [1000, on('holding')],
    ]);
    expect(t.status).toBe('live');
    expect(callStatusWakeAt(t)).toBe(1000 + weakAfterMs);
    t = stepCallStatus(t, on('holding'), 1000 + weakAfterMs);
    expect(t.status).toBe('weak');
    t = stepCallStatus(t, on('recovering'), 4000);
    expect(t.status).toBe('reconnected');
    t = stepCallStatus(t, on('live'), 4200);
    expect(t.status).toBe('reconnected');
    expect(callStatusWakeAt(t)).toBe(4000 + reconnectedMs);
    t = stepCallStatus(t, on('live'), 4000 + reconnectedMs);
    expect(t.status).toBe('live');
    expect(callStatusWakeAt(t)).toBeNull();
  });

  it('shows motion lost at once and holds it for the minimum time', () => {
    let t = run([
      [0, on('live')],
      [1000, on('lost')],
    ]);
    expect(t.status).toBe('lost');
    t = stepCallStatus(t, on('recovering'), 1200);
    expect(t.status).toBe('lost');
    expect(callStatusWakeAt(t)).toBe(1000 + minShownMs);
    t = stepCallStatus(t, on('recovering'), 1000 + minShownMs);
    expect(t.status).toBe('reconnected');
  });

  it('keeps reconnected while motion is still recovering', () => {
    const t = run([
      [0, on('live')],
      [1000, on('lost')],
      [3000, on('recovering')],
      [3000 + reconnectedMs * 2, on('recovering')],
    ]);
    expect(t.status).toBe('reconnected');
  });

  it('treats buffering after the call went live as a weak link, not a new connection', () => {
    const t = run([
      [0, on('live')],
      [1000, on('buffering')],
      [1000 + weakAfterMs, on('buffering')],
    ]);
    expect(t.status).toBe('weak');
  });

  it('escalates from weak to lost without waiting', () => {
    const t = run([
      [0, on('live')],
      [1000, on('holding')],
      [1000 + weakAfterMs, on('holding')],
      [1100 + weakAfterMs, on('lost')],
    ]);
    expect(t.status).toBe('lost');
  });
});

describe('plateStatus', () => {
  it('shows a supplied status while a call is up', () => {
    expect(plateStatus('reconnecting', 'Connection dropped: x', 'lost')).toBe('lost');
    expect(plateStatus('idle', null, 'live')).toBeNull();
  });

  it('keeps the phase title and error for a reconnect with an error and no supplied status', () => {
    expect(
      plateStatus('reconnecting', 'Connection dropped: gemini socket closed', undefined)
    ).toBeNull();
  });

  it('derives from the phase otherwise', () => {
    expect(plateStatus('connected', null, undefined)).toBe('live');
    expect(plateStatus('joining', null, undefined)).toBe('connecting');
    expect(plateStatus('reconnecting', null, undefined)).toBe('weak');
  });
});
