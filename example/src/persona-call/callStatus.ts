/**
 * Call status for the persona call plate: what the person in the headset is
 * told about the link to the remote persona, derived from the transport and
 * the motion buffer. `mapCallStatus` is the instantaneous mapping;
 * `stepCallStatus` adds the debounces that keep the plate from flickering, and
 * `callStatusWakeAt` says when a held status needs re-evaluating with the same
 * input. Pure: no clock, no store.
 */

import type { ViroUIIconName, ViroUIIconProps } from '@reactvision/react-viro';

import type { CallPhase } from './personaCall.store';

export type CallStatus = 'connecting' | 'live' | 'weak' | 'lost' | 'reconnected';

export type CallTransport = 'connecting' | 'connected' | 'reconnecting';

export type MotionBufferState = 'buffering' | 'live' | 'holding' | 'lost' | 'recovering';

export type CallStatusInput = { transport: CallTransport; motion: MotionBufferState };

export type CallStatusTone = NonNullable<ViroUIIconProps['tone']>;

export type CallStatusPresentation = {
  label: string;
  detail: string;
  icon: ViroUIIconName;
  tone: CallStatusTone;
  severity: 0 | 1 | 2 | 3;
};

export const CALL_STATUS: Record<CallStatus, CallStatusPresentation> = {
  connecting: {
    label: 'Connecting',
    detail: 'Joining in a moment',
    icon: 'refresh',
    tone: 'secondary',
    severity: 1,
  },
  live: { label: 'Live', detail: '', icon: 'dot', tone: 'success', severity: 0 },
  weak: {
    label: 'Weak connection',
    detail: 'Movement may lag',
    icon: 'info',
    tone: 'warning',
    severity: 2,
  },
  lost: {
    label: 'Motion paused',
    detail: 'Holding the last pose',
    icon: 'pause',
    tone: 'danger',
    severity: 3,
  },
  reconnected: {
    label: 'Back to live',
    detail: 'Connection restored',
    icon: 'check',
    tone: 'success',
    severity: 0,
  },
};

export const CALL_STATUS_TIMING = {
  weakAfterMs: 700,
  minShownMs: 1500,
  reconnectedMs: 2500,
} as const;

export const CALL_STATUS_ICON_SIZE = 0.075;

export function transportFromPhase(phase: CallPhase): CallTransport | null {
  switch (phase) {
    case 'requesting':
    case 'joining':
      return 'connecting';
    case 'connected':
      return 'connected';
    case 'reconnecting':
      return 'reconnecting';
    default:
      return null;
  }
}

export function mapCallStatus({ transport, motion }: CallStatusInput): CallStatus {
  if (transport === 'connecting') return 'connecting';
  if (motion === 'lost') return 'lost';
  if (transport === 'reconnecting' || motion === 'holding') return 'weak';
  if (motion === 'buffering') return 'connecting';
  if (motion === 'recovering') return 'reconnected';
  return 'live';
}

/**
 * The status the plate shows: `status` when integration supplies one (a
 * call with a motion link), else derived from the phase. A reconnect with
 * an error and no supplied status shows none, so the plate keeps its phase
 * title and the error text, as the AI-only call always has.
 */
export function plateStatus(
  phase: CallPhase,
  error: string | null,
  status: CallStatus | undefined
): CallStatus | null {
  const transport = transportFromPhase(phase);
  if (transport === null) return null;
  if (status) return status;
  if (transport === 'reconnecting' && error) return null;
  return mapCallStatus({ transport, motion: transport === 'connected' ? 'live' : 'buffering' });
}

export type CallStatusTrack = {
  status: CallStatus;
  since: number;
  raw: CallStatus;
  rawSince: number;
  everLive: boolean;
};

export function initialCallStatusTrack(now: number): CallStatusTrack {
  return { status: 'connecting', since: now, raw: 'connecting', rawSince: now, everLive: false };
}

const degraded = (s: CallStatus): boolean => s === 'weak' || s === 'lost';

function target(prev: CallStatusTrack, raw: CallStatus, rawSince: number, now: number): CallStatus {
  const { weakAfterMs, reconnectedMs } = CALL_STATUS_TIMING;
  switch (raw) {
    case 'connecting':
      return 'connecting';
    case 'lost':
      return 'lost';
    case 'weak':
      return degraded(prev.status) || now - rawSince >= weakAfterMs ? 'weak' : prev.status;
    case 'reconnected':
    case 'live':
      if (degraded(prev.status)) return 'reconnected';
      if (prev.status !== 'reconnected') return 'live';
      return raw === 'live' && now - prev.since >= reconnectedMs ? 'live' : 'reconnected';
  }
}

export function stepCallStatus(
  prev: CallStatusTrack,
  input: CallStatusInput,
  now: number
): CallStatusTrack {
  const mapped = mapCallStatus(input);
  const raw = mapped === 'connecting' && prev.everLive ? 'weak' : mapped;
  const rawSince = raw === prev.raw ? prev.rawSince : now;
  let status = target(prev, raw, rawSince, now);
  if (
    degraded(prev.status) &&
    CALL_STATUS[status].severity < CALL_STATUS[prev.status].severity &&
    now - prev.since < CALL_STATUS_TIMING.minShownMs
  ) {
    status = prev.status;
  }
  return {
    status,
    since: status === prev.status ? prev.since : now,
    raw,
    rawSince,
    everLive: prev.everLive || status === 'live' || status === 'reconnected',
  };
}

export function callStatusWakeAt(track: CallStatusTrack): number | null {
  const { weakAfterMs, minShownMs, reconnectedMs } = CALL_STATUS_TIMING;
  const { status, since, raw, rawSince } = track;
  const wakes: number[] = [];
  if (raw === 'weak' && !degraded(status)) wakes.push(rawSince + weakAfterMs);
  if (status === 'reconnected' && raw === 'live') wakes.push(since + reconnectedMs);
  if (degraded(status) && CALL_STATUS[raw].severity < CALL_STATUS[status].severity) {
    wakes.push(since + minShownMs);
  }
  return wakes.length ? Math.min(...wakes) : null;
}
