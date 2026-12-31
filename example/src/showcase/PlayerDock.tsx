import React from 'react';
import {
  ViroUIButton,
  ViroUICard,
  ViroUIIconButton,
  ViroUIRow,
  ViroUISlider,
  ViroUIText,
} from '@reactvision/react-viro';

import { fitText } from './fitText';
import { clock } from './media';
import { skipTo, useShowcase, type PlaybackStatus, type PlayerId } from './showcase.store';
import type { PlayerControls } from './useMuxPlayer';

const WIDTH = 1.66;
const INNER = WIDTH - 0.14;

const STATUS: Record<PlaybackStatus, string> = {
  loading: 'Loading…',
  playing: 'Playing',
  buffering: 'Buffering…',
  paused: 'Paused',
  ended: 'Ended',
  error: "Can't play this video",
};

export interface PlayerQueue {
  /** Zero-based index of what is playing. */
  position: number;
  length: number;
  onPrevious: () => void;
  onNext: () => void;
}

interface PlayerDockProps {
  id: PlayerId;
  title: string;
  /** How far away the dock is read from, in metres. */
  distance: number;
  controls: PlayerControls;
  /** Previous and next through a list; the row shows only for two or more. */
  queue?: PlayerQueue;
  /** Buttons after the volume, each with its own width. */
  children?: React.ReactNode;
}

/** Playback controls for both video scenes. Only this subscribes to the position. */
export function PlayerDock({
  id,
  title,
  distance,
  controls,
  queue,
  children,
}: PlayerDockProps): React.JSX.Element {
  const player = useShowcase((s) => s.players[id]);
  const setPlayer = useShowcase((s) => s.setPlayer);
  const seekable = player.duration > 0 && player.status !== 'error';
  const silent = player.muted || player.volume === 0;
  const icon =
    player.status === 'error' || player.status === 'ended'
      ? 'refresh'
      : player.wantsPlay
        ? 'pause'
        : 'play';

  return (
    <ViroUICard width={WIDTH} anchor="top" readFrom={distance}>
      <ViroUIRow width={INNER}>
        <ViroUIText
          text={fitText(title, INNER * 0.62, { bold: true })}
          width={INNER * 0.62}
          lines={1}
          maxLines={1}
          bold
        />
        <ViroUIText text={STATUS[player.status]} width={INNER * 0.34} lines={1} align="right" />
      </ViroUIRow>
      <ViroUIRow width={INNER}>
        <ViroUIText text={clock(player.time)} width={0.2} lines={1} />
        <ViroUISlider
          width={INNER - 0.62}
          min={0}
          max={seekable ? player.duration : 1}
          steps={seekable ? Math.max(1, Math.ceil(player.duration)) : 1}
          value={seekable ? Math.min(player.time, player.duration) : 0}
          disabled={!seekable}
          onChange={(time) => setPlayer(id, { time })}
          onChangeEnd={controls.seek}
        />
        <ViroUIText text={clock(player.duration)} width={0.2} lines={1} align="right" />
      </ViroUIRow>
      <ViroUIRow width={INNER} justify="center">
        <ViroUIButton
          label="−10"
          width={0.2}
          tone="secondary"
          disabled={!seekable}
          onPress={() => controls.seek(skipTo(player, -10))}
        />
        <ViroUIIconButton
          icon={icon}
          tone="primary"
          onPress={player.status === 'error' ? controls.retry : controls.toggle}
        />
        <ViroUIButton
          label="+10"
          width={0.2}
          tone="secondary"
          disabled={!seekable}
          onPress={() => controls.seek(skipTo(player, 10))}
        />
        <ViroUIIconButton
          icon={silent ? 'mute' : 'volume'}
          onPress={() => setPlayer(id, { muted: !silent, volume: player.volume || 0.5 })}
        />
        <ViroUISlider
          width={0.2}
          steps={20}
          value={player.muted ? 0 : player.volume}
          onChange={(volume) => setPlayer(id, { volume, muted: false })}
        />
        {children}
      </ViroUIRow>
      {queue && queue.length > 1 && (
        <ViroUIRow width={INNER} justify="center">
          <ViroUIButton label="Previous" width={0.3} tone="secondary" onPress={queue.onPrevious} />
          <ViroUIText
            text={`${queue.position + 1} / ${queue.length}`}
            width={0.24}
            lines={1}
            align="center"
          />
          <ViroUIButton label="Next" width={0.3} tone="secondary" onPress={queue.onNext} />
        </ViroUIRow>
      )}
    </ViroUICard>
  );
}
