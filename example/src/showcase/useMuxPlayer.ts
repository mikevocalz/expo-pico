import { useMemo, useRef } from 'react';

import { streamUrl } from './media';
import { useShowcase, type PlayerId, type PlayerState } from './showcase.store';

interface Seekable {
  seekToTime: (seconds: number) => void;
}

/** Position reports closer together than this are not stored. */
const TIME_STEP = 0.25;

/**
 * Wires a Viro video component to the store. The store mirrors what the player
 * reports: a command changes `wantsPlay`, `volume` or `muted`, and `status`
 * and `time` follow from the player's own events.
 */
export function useMuxPlayer(id: PlayerId, playbackId: string, onEnd?: () => void) {
  const player = useRef<Seekable | null>(null);
  /** Saved position to go back to, until the first report after a mount. */
  const resumeAt = useRef<number | null>(null);
  const mounted = useRef('');
  const wantsPlay = useShowcase((s) => s.players[id].wantsPlay);
  const muted = useShowcase((s) => s.players[id].muted);
  const volume = useShowcase((s) => s.players[id].volume);
  const attempt = useShowcase((s) => s.players[id].attempt);
  const status = useShowcase((s) => s.players[id].status);

  const key = `${playbackId}:${attempt}`;
  if (mounted.current !== key) {
    mounted.current = key;
    resumeAt.current = useShowcase.getState().players[id].time;
  }

  const events = useMemo(() => {
    const read = (): PlayerState => useShowcase.getState().players[id];
    const write = (patch: Partial<PlayerState>): void =>
      useShowcase.getState().setPlayer(id, patch);
    const settled = () => (read().wantsPlay ? 'playing' : 'paused');
    return {
      onBufferStart: () => {
        if (read().status !== 'loading') write({ status: 'buffering' });
      },
      onBufferEnd: () => {
        if (read().status === 'buffering') write({ status: settled() });
      },
      onUpdateTime: (time: number, duration: number) => {
        const saved = resumeAt.current;
        resumeAt.current = null;
        if (saved !== null && saved > 1 && saved < duration - 1) {
          player.current?.seekToTime(saved);
          write({ duration, status: settled() });
          return;
        }
        const now = read();
        if (now.status === 'ended') return;
        const status = settled();
        if (
          Math.abs(now.time - time) < TIME_STEP &&
          now.duration === duration &&
          now.status === status
        )
          return;
        write({ time, duration, status });
      },
      onError: () => write({ status: 'error' }),
    };
  }, [id]);

  const controls = useMemo(() => {
    const store = () => useShowcase.getState();
    return {
      seek: (seconds: number) => {
        player.current?.seekToTime(seconds);
        const { status: now, wantsPlay: play } = store().players[id];
        store().setPlayer(id, {
          time: seconds,
          ...(now === 'ended' ? { status: play ? 'playing' : 'paused' } : null),
        });
      },
      toggle: () => {
        const now = store().players[id];
        if (now.status === 'ended') {
          player.current?.seekToTime(0);
          store().setPlayer(id, { time: 0, wantsPlay: true, status: 'playing' });
          return;
        }
        store().setPlayer(id, {
          wantsPlay: !now.wantsPlay,
          ...(now.status === 'playing' || now.status === 'paused'
            ? { status: now.wantsPlay ? 'paused' : 'playing' }
            : null),
        });
      },
      retry: () =>
        store().setPlayer(id, {
          status: 'loading',
          wantsPlay: true,
          attempt: store().players[id].attempt + 1,
        }),
    };
  }, [id]);

  const video = {
    ref: (instance: Seekable | null) => {
      player.current = instance;
    },
    source: { uri: streamUrl(playbackId) },
    paused: !wantsPlay || status === 'ended',
    muted,
    volume,
    loop: false,
    ...events,
    onFinish: () => {
      if (onEnd) onEnd();
      else useShowcase.getState().setPlayer(id, { status: 'ended' });
    },
  };

  return { key, video, controls, status };
}

export type PlayerControls = ReturnType<typeof useMuxPlayer>['controls'];
