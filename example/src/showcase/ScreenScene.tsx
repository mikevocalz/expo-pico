import React, { useEffect, useRef } from 'react';
import {
  ViroImage,
  ViroNode,
  ViroPolygon,
  ViroQuad,
  ViroUI,
  ViroUIButton,
  ViroUICard,
  ViroVideo,
} from '@reactvision/react-viro';

import { useTargetFocus } from '../scene/xrInput';

import { City } from './Environment';
import { hasPassthrough, tick } from './headset';
import { HiddenControls } from './HiddenControls';
import {
  CORNERS,
  moveScreen,
  onArc,
  resizeScreen,
  screenHeight,
  snapScreen,
  type Corner,
  type ScreenPlacement,
  type Vec3,
} from './layout';
import { nextVideos, PLAYLIST, PLAYLIST_ENV, thumbnailUrl, type MuxVideo } from './media';
import { MissingVideo } from './MissingVideo';
import { At, HideButton, Label, Plate, ScenesButton } from './parts';
import { PlayerDock } from './PlayerDock';
import { useShowcase, type Surroundings } from './showcase.store';
import { useMuxPlayer } from './useMuxPlayer';

/** Viro's click states. */
const DOWN = 1;
const UP = 2;

/** Forward of the picture, so handles and controls are hit before it. */
const Z_HANDLE = 0.01;
const BAR_GAP = 0.07;

/**
 * Starts from where the screen was when the press began. A `ReportOnly` drag
 * gives where the handle would now be in world space, measured from there.
 */
function useScreenDrag(onMove: (from: ScreenPlacement, point: Vec3) => void, onEnd?: () => void) {
  const from = useRef<ScreenPlacement | null>(null);
  return {
    dragType: 'ReportOnly' as const,
    onClickState: (state: number) => {
      const { screen, setResizing } = useShowcase.getState();
      if (state === DOWN) {
        from.current = screen;
        setResizing(true);
        tick(0.25);
      } else if (state === UP && from.current) {
        from.current = null;
        setResizing(false);
        onEnd?.();
      }
    },
    onDrag: (point: Vec3) => {
      if (from.current) onMove(from.current, point);
    },
  };
}

const setScreen = (screen: ScreenPlacement): void => useShowcase.getState().setScreen(screen);

function CornerHandle({ corner, width }: { corner: Corner; width: number }): React.JSX.Element {
  const { focused, onHover } = useTargetFocus();
  const drag = useScreenDrag((from, point) => setScreen(resizeScreen(from, corner, point)));
  const [sx, sy] = corner;
  const size = focused ? 0.07 : 0.045;
  return (
    <ViroNode
      position={[(sx * width) / 2, (sy * screenHeight(width)) / 2, Z_HANDLE]}
      onHover={onHover}
      {...drag}
    >
      <ViroPolygon
        highAccuracyEvents
        vertices={ViroUI.circle(size / 2)}
        holes={[]}
        materials={[focused ? 'showcaseEdgeLit' : 'showcaseHandle']}
        shadowCastingBitMask={0}
      />
      <ViroQuad position={[0, 0, 0.002]} width={0.16} height={0.16} materials={['showcaseHit']} />
    </ViroNode>
  );
}

function GrabBar({ width }: { width: number }): React.JSX.Element {
  const { focused, onHover } = useTargetFocus();
  const y = -screenHeight(width) / 2 - BAR_GAP;
  const drag = useScreenDrag(
    (from, point) => {
      const { position, yaw } = onArc(from.angle, from.distance, from.y);
      const r = (yaw * Math.PI) / 180;
      setScreen(
        moveScreen(from, [
          point[0] - (position[0] + Math.sin(r) * Z_HANDLE),
          point[1] - (position[1] - screenHeight(from.width) / 2 - BAR_GAP),
          point[2] - (position[2] + Math.cos(r) * Z_HANDLE),
        ])
      );
    },
    () => {
      const { screen } = useShowcase.getState();
      const snapped = snapScreen(screen);
      if (snapped === screen) return;
      setScreen(snapped);
      tick();
    }
  );
  return (
    <ViroNode position={[0, y, Z_HANDLE]} onHover={onHover} {...drag}>
      <ViroPolygon
        highAccuracyEvents
        vertices={ViroUI.roundedRect(0.36, 0.022, 0.011)}
        holes={[]}
        materials={[focused ? 'showcaseEdgeLit' : 'showcaseHandle']}
        shadowCastingBitMask={0}
      />
      <ViroQuad position={[0, 0, 0.002]} width={0.5} height={0.1} materials={['showcaseHit']} />
    </ViroNode>
  );
}

const TILE_W = 0.32;
const TILE_IMAGE_H = (TILE_W * 9) / 16;
const TILE_H = TILE_IMAGE_H + 0.07;

function NextTile({ video, index, y }: { video: MuxVideo; index: number; y: number }) {
  const selectVideo = useShowcase((s) => s.selectVideo);
  const { focused, onHover } = useTargetFocus();
  return (
    <ViroNode
      position={[0, y, focused ? 0.03 : 0]}
      onHover={onHover}
      onClick={() => {
        tick();
        selectVideo(index);
      }}
    >
      <Plate width={TILE_W + 0.02} height={TILE_H + 0.02} radius={0.02} lit={focused} />
      <ViroImage
        source={{ uri: thumbnailUrl(video.playbackId) }}
        position={[0, TILE_H / 2 - TILE_IMAGE_H / 2, 0.003]}
        width={TILE_W}
        height={TILE_IMAGE_H}
        renderingOrder={ViroUI.ORDER.highlight}
      />
      <Label
        text={video.title}
        position={[0, -TILE_H / 2 + 0.032, 0.006]}
        width={TILE_W - 0.02}
        size={0.035}
      />
    </ViroNode>
  );
}

/** Up to three small tiles, left of the screen and turned to the viewer. */
function NextTiles({ width, current }: { width: number; current: number }) {
  const next = nextVideos(PLAYLIST.length, current);
  if (next.length === 0) return null;
  const step = TILE_H + 0.06;
  return (
    <ViroNode position={[-width / 2 - TILE_W / 2 - 0.12, 0, 0.08]} rotation={[0, 24, 0]}>
      {next.map((index, i) => (
        <NextTile
          key={index}
          video={PLAYLIST[index]!}
          index={index}
          y={((next.length - 1) / 2 - i) * step}
        />
      ))}
    </ViroNode>
  );
}

/** Covers the picture until there is one: an empty Viro video is a white sheet. */
function Blank({ width, height, failed }: { width: number; height: number; failed: boolean }) {
  return (
    <ViroNode position={[0, 0, 0.004]} ignoreEventHandling>
      <ViroQuad width={width} height={height} materials={['showcaseFloor']} />
      {failed && (
        <Label
          text="Check your connection, then press the round button to retry."
          position={[0, 0, 0.004]}
          width={width - 0.3}
          size={0.05}
          lines={2}
          align="center"
        />
      )}
    </ViroNode>
  );
}

const SURROUNDINGS: readonly { id: Surroundings; label: string }[] = [
  { id: 'city', label: 'City' },
  { id: 'cinema', label: 'Dark cinema' },
  { id: 'room', label: 'My room' },
];

function ViewMenu({ distance }: { distance: number }): React.JSX.Element {
  const surroundings = useShowcase((s) => s.surroundings);
  const setSurroundings = useShowcase((s) => s.setSurroundings);
  return (
    <ViroUICard width={0.62} readFrom={distance}>
      {SURROUNDINGS.map(({ id, label }) => (
        <ViroUIButton
          key={id}
          label={label}
          width={0.48}
          tone={id === surroundings ? 'primary' : 'secondary'}
          disabled={id === 'room' && !hasPassthrough()}
          onPress={() => setSurroundings(id)}
        />
      ))}
    </ViroUICard>
  );
}

function Screen({ videos }: { videos: readonly MuxVideo[] }): React.JSX.Element {
  const index = useShowcase((s) => s.videoIndex) % videos.length;
  const current = videos[index]!;
  const advance = () => {
    const { selectVideo, setPlayer } = useShowcase.getState();
    if (videos.length > 1) selectVideo((index + 1) % videos.length);
    else setPlayer('screen', { status: 'ended' });
  };
  const { key, video, controls, status } = useMuxPlayer('screen', current.playbackId, advance);

  const screen = useShowcase((s) => s.screen);
  const surroundings = useShowcase((s) => s.surroundings);
  const viewMenu = useShowcase((s) => s.viewMenu);
  const setViewMenu = useShowcase((s) => s.setViewMenu);
  const chrome = useShowcase((s) => s.chrome);
  const setChrome = useShowcase((s) => s.setChrome);
  const ready = useShowcase((s) => s.ready);
  const setReady = useShowcase((s) => s.setReady);

  useEffect(() => {
    if (status !== 'loading') setReady();
  }, [status, setReady]);

  const { width, distance, angle } = screen;
  const height = screenHeight(width);
  const showControls = ready && (chrome || status === 'error');
  const below = screen.y - height / 2;

  return (
    <>
      {surroundings !== 'room' && <City backdrop={surroundings === 'city'} />}
      <At pose={onArc(angle, distance, screen.y)}>
        <ViroVideo
          key={key}
          {...video}
          width={width}
          height={height}
          onClick={() => setChrome(!chrome)}
        />
        {(status === 'loading' || status === 'error') && (
          <Blank width={width} height={height} failed={status === 'error'} />
        )}
        {showControls && (
          <>
            {CORNERS.map((corner) => (
              <CornerHandle key={corner.join()} corner={corner} width={width} />
            ))}
            <GrabBar width={width} />
            <NextTiles width={width} current={index} />
          </>
        )}
      </At>
      {showControls && (
        <>
          <At pose={onArc(angle, distance - 0.12, below - 0.13)}>
            <PlayerDock id="screen" title={current.title} distance={distance} controls={controls}>
              <ViroUIButton
                label="View"
                width={0.24}
                tone={viewMenu ? 'primary' : 'secondary'}
                onPress={() => setViewMenu(!viewMenu)}
              />
            </PlayerDock>
          </At>
          {viewMenu && (
            <At pose={onArc(angle + 34, distance - 0.12, screen.y)}>
              <ViewMenu distance={distance} />
            </At>
          )}
          <ScenesButton pose={onArc(angle - 33, distance - 0.1, below - 0.3)} distance={distance} />
          <At pose={onArc(angle + 33, distance - 0.1, below - 0.3)}>
            <HideButton distance={distance} onPress={() => setChrome(false)} />
          </At>
        </>
      )}
      {ready && !showControls && <HiddenControls angle={angle} />}
    </>
  );
}

/** One floating 16:9 screen: move it, resize it from a corner, pick what plays next. */
export default function ScreenScene(): React.JSX.Element {
  return PLAYLIST.length > 0 ? (
    <Screen videos={PLAYLIST} />
  ) : (
    <MissingVideo
      setting={PLAYLIST_ENV}
      example={`${PLAYLIST_ENV}="First film=id1;Second film=id2"`}
    />
  );
}
