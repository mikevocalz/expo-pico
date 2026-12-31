import React, { useEffect, useMemo, useRef } from 'react';
import {
  ViroNode,
  ViroPolygon,
  ViroQuad,
  ViroUI,
  ViroUIButton,
  ViroUICard,
  ViroUIImage,
  ViroUIPressable,
  ViroUIScrollView,
  ViroUISlot,
  ViroUIText,
  ViroUITitle,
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
import { PLAYLIST, PLAYLIST_ENV, stepIndex, streamUrl, thumbnailUrl } from './media';
import { MissingVideo } from './MissingVideo';
import { At, HideButton, Label, ScenesButton } from './parts';
import { PlayerDock } from './PlayerDock';
import { fitText, textBlockHeight } from './fitText';
import { useShowcase, type ScreenSource, type Surroundings } from './showcase.store';
import { useMuxPlayer } from './useMuxPlayer';
import { YOUTUBE, YOUTUBE_PLAYLIST_ENV, type YouTubePlaylist } from './youtube';
import { useYouTube, youtubeStore } from './youtube.store';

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
  const drag = useScreenDrag((from, point) => setScreen(resizeScreen(from, corner, point)));
  const [sx, sy] = corner;
  return (
    <ViroNode position={[(sx * width) / 2, (sy * screenHeight(width)) / 2, Z_HANDLE]} {...drag}>
      <ViroQuad width={0.24} height={0.24} materials={['showcaseHit']} />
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

/** Rounds the video's corners: a frame in front of it, cut by a rounded hole. */
function ScreenMask({ width, height }: { width: number; height: number }): React.JSX.Element {
  const { materials } = ViroUI.useTheme();
  return (
    <ViroPolygon
      highAccuracyEvents
      position={[0, 0, 0.006]}
      vertices={ViroUI.roundedRect(width + 0.05, height + 0.05, 0.09)}
      holes={[ViroUI.roundedRect(width, height, 0.07)]}
      materials={[materials.card]}
      shadowCastingBitMask={0}
    />
  );
}

/** One entry in the screen's list, from either source. */
interface ScreenVideo {
  key: string;
  title: string;
  thumbnail: string | null;
  /** Null until the gateway has signed a stream URL for it. */
  uri: string | null;
}

const MUX_VIDEOS: readonly ScreenVideo[] = PLAYLIST.map((video) => ({
  key: video.playbackId,
  title: video.title,
  thumbnail: thumbnailUrl(video.playbackId),
  uri: streamUrl(video.playbackId),
}));

const OTHER_SOURCE: Record<ScreenSource, { source: ScreenSource; label: string } | null> = {
  mux: YOUTUBE ? { source: 'youtube', label: 'Play YouTube playlist' } : null,
  youtube: MUX_VIDEOS.length > 0 ? { source: 'mux', label: 'Play Mux videos' } : null,
};

const LIST_W = 0.7;
const LIST_INNER = LIST_W - 0.14;
const ROW_W = LIST_INNER - 0.07;
const TILE_IMG_W = ROW_W - 0.04;
const TILE_IMG_H = (TILE_IMG_W * 9) / 16;
const TILE_TEXT_SIZE = 40;
const TILE_TEXT_LINES = 2;
const TILE_TEXT_W = TILE_IMG_W - 0.02;
const TILE_TEXT_H = textBlockHeight(TILE_TEXT_LINES, TILE_TEXT_SIZE);
const TILE_ROW_H = 0.04 + TILE_IMG_H + 0.025 + TILE_TEXT_H + 0.02;
/** The kit's card title size. */
const CARD_TITLE_SIZE = 60;

function VideoRow({
  video,
  index,
  playing,
}: {
  video: ScreenVideo;
  index: number;
  playing: boolean;
}): React.JSX.Element {
  const selectVideo = useShowcase((s) => s.selectVideo);
  const { focused, onHover } = useTargetFocus();
  const { materials } = ViroUI.useTheme();
  const layer = ViroUI.useLayer();
  return (
    <ViroUIPressable
      width={ROW_W}
      height={TILE_ROW_H}
      onHover={(on) => onHover(on, [0, 0, 0], null)}
      onPress={() => {
        tick();
        selectVideo(index);
      }}
    >
      <ViroPolygon
        highAccuracyEvents
        vertices={ViroUI.roundedRect(ROW_W - 0.02, TILE_ROW_H - 0.02, 0.03)}
        holes={[]}
        materials={[
          playing ? materials.buttonOff : focused ? materials.controlLit : materials.control,
        ]}
        renderingOrder={layer.highlight}
        shadowCastingBitMask={0}
      />
      {video.thumbnail && (
        <ViroUIImage
          source={{ uri: video.thumbnail }}
          y={TILE_ROW_H / 2 - TILE_IMG_H / 2 - 0.02}
          width={TILE_IMG_W}
          height={TILE_IMG_H}
        />
      )}
      <ViroUIText
        text={fitText(video.title, TILE_TEXT_W, {
          lines: TILE_TEXT_LINES,
          fontSize: TILE_TEXT_SIZE,
          bold: playing,
        })}
        y={-TILE_ROW_H / 2 + 0.03 + TILE_TEXT_H / 2}
        width={TILE_TEXT_W}
        fontSize={TILE_TEXT_SIZE}
        lines={TILE_TEXT_LINES}
        maxLines={TILE_TEXT_LINES}
        bold={playing}
      />
    </ViroUIPressable>
  );
}

function SourceButton({ source }: { source: ScreenSource }): React.JSX.Element | null {
  const setScreenSource = useShowcase((s) => s.setScreenSource);
  const other = OTHER_SOURCE[source];
  if (!other) return null;
  return (
    <ViroUIButton
      label={other.label}
      width={LIST_INNER}
      tone="secondary"
      onPress={() => {
        tick();
        setScreenSource(other.source);
      }}
    />
  );
}

/** The whole playlist in a scroll card, left of the screen and turned to the viewer. */
function NextTiles({
  videos,
  title,
  source,
  width,
  current,
  distance,
}: {
  videos: readonly ScreenVideo[];
  title: string;
  source: ScreenSource;
  width: number;
  current: number;
  distance: number;
}): React.JSX.Element | null {
  if (videos.length === 0) return null;
  return (
    <ViroNode position={[-width / 2 - LIST_W / 2 - 0.14, 0, 0.08]} rotation={[0, 24, 0]}>
      <ViroUICard width={LIST_W} readFrom={distance}>
        <ViroUITitle
          text={fitText(title, LIST_INNER, { fontSize: CARD_TITLE_SIZE, bold: true })}
          width={LIST_INNER}
          lines={1}
        />
        <SourceButton source={source} />
        <ViroUIScrollView width={LIST_INNER} height={TILE_ROW_H * 3 + 0.1} gap={0.02}>
          {videos.map((video, index) => (
            <ViroUISlot key={video.key} width={ROW_W} height={TILE_ROW_H}>
              <VideoRow video={video} index={index} playing={index === current} />
            </ViroUISlot>
          ))}
        </ViroUIScrollView>
      </ViroUICard>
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

function Screen({
  videos,
  title,
  source,
}: {
  videos: readonly ScreenVideo[];
  title: string;
  source: ScreenSource;
}): React.JSX.Element {
  const index = useShowcase((s) => s.videoIndex) % videos.length;
  const current = videos[index]!;
  const step = (delta: number) =>
    useShowcase.getState().selectVideo(stepIndex(videos.length, index, delta));
  const advance = () => {
    if (videos.length > 1) step(1);
    else useShowcase.getState().setPlayer('screen', { status: 'ended' });
  };
  const { key, video, controls, status } = useMuxPlayer('screen', current.uri ?? '', advance);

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
        {current.uri !== null && (
          <ViroVideo
            key={key}
            {...video}
            width={width}
            height={height}
            onClick={() => setChrome(!chrome)}
          />
        )}
        <ScreenMask width={width} height={height} />
        {(status === 'loading' || status === 'error') && (
          <Blank width={width} height={height} failed={status === 'error'} />
        )}
        {ready && (
          <>
            {CORNERS.map((corner) => (
              <CornerHandle key={corner.join()} corner={corner} width={width} />
            ))}
            <GrabBar width={width} />
          </>
        )}
        {showControls && (
          <NextTiles
            videos={videos}
            title={title}
            source={source}
            width={width}
            current={index}
            distance={distance}
          />
        )}
      </At>
      {showControls && (
        <>
          <At pose={onArc(angle, distance - 0.12, below - 0.13)}>
            <PlayerDock
              id="screen"
              title={current.title}
              distance={distance}
              controls={controls}
              queue={{
                position: index,
                length: videos.length,
                onPrevious: () => {
                  tick();
                  step(-1);
                },
                onNext: () => {
                  tick();
                  step(1);
                },
              }}
            >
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
          <ScenesButton
            pose={onArc(angle - 33, distance - 0.1, below - 0.55)}
            distance={distance}
          />
          <At pose={onArc(angle + 33, distance - 0.1, below - 0.55)}>
            <HideButton distance={distance} onPress={() => setChrome(false)} />
          </At>
        </>
      )}
      {ready && !showControls && <HiddenControls angle={angle} />}
    </>
  );
}

const PLAYLIST_ERRORS: Record<string, string> = {
  unauthorized: 'The gateway refused the token.',
  playlist_not_approved: 'The gateway has not approved this playlist.',
  invalid_playlist_id: 'The gateway rejected the playlist ID.',
  playlist_empty: 'The playlist has no playable videos.',
  rate_limited: 'The gateway is busy. Try again in a minute.',
  stream_capacity: 'The gateway is busy. Try again in a minute.',
  extractor_unavailable: 'The gateway cannot list playlists right now.',
  extractor_failed_or_restricted: 'The playlist is private, restricted or unavailable.',
};

/** Loading, or why the playlist could not be listed, in place of the screen. */
function PlaylistStatus(): React.JSX.Element {
  const status = useYouTube((s) => s.status);
  const error = useYouTube((s) => s.error);
  const open = useShowcase((s) => s.open);
  const setReady = useShowcase((s) => s.setReady);
  useEffect(setReady, [setReady]);
  const failed = status === 'error';
  return (
    <>
      <City />
      <At pose={onArc(0, 2)}>
        <ViroUICard width={1.3} readFrom={2}>
          <ViroUITitle
            text={failed ? "Can't load the YouTube playlist" : 'Loading the YouTube playlist…'}
            width={1.16}
          />
          {failed && (
            <ViroUIText
              text={
                PLAYLIST_ERRORS[error ?? ''] ??
                `Check the media gateway (${error ?? 'unknown error'}).`
              }
              width={1.16}
            />
          )}
          {failed && (
            <ViroUIButton label="Try again" onPress={() => youtubeStore.getState().load()} />
          )}
          <SourceButton source="youtube" />
          <ViroUIButton label="Back to scenes" tone="secondary" onPress={() => open('selector')} />
        </ViroUICard>
      </At>
    </>
  );
}

/** Plays the listed playlist, asking the gateway to sign each entry as it comes up. */
function YouTubeScreen({ playlist }: { playlist: YouTubePlaylist }): React.JSX.Element {
  const tickets = useYouTube((s) => s.tickets);
  const index = useShowcase((s) => s.videoIndex) % playlist.entries.length;
  const attempt = useShowcase((s) => s.players.screen.attempt);
  const status = useShowcase((s) => s.players.screen.status);
  const videoId = playlist.entries[index]!.videoId;

  // A manifest the player cannot play gives way to the entry's single file.
  useEffect(() => {
    if (status === 'error' && youtubeStore.getState().fallback(videoId)) {
      useShowcase.getState().setPlayer('screen', { status: 'loading' });
    }
  }, [status, videoId]);

  useEffect(() => {
    let live = true;
    youtubeStore
      .getState()
      .resolve(videoId)
      .then((uri) => {
        if (live && uri === null) useShowcase.getState().setPlayer('screen', { status: 'error' });
      });
    return () => {
      live = false;
    };
  }, [videoId, attempt]);

  const videos = useMemo(
    () =>
      playlist.entries.map((entry) => ({
        key: entry.videoId,
        title: entry.title,
        thumbnail: entry.thumbnail,
        uri: tickets[entry.videoId]?.uri ?? null,
      })),
    [playlist, tickets]
  );
  return <Screen videos={videos} title={playlist.title || 'YouTube'} source="youtube" />;
}

function YouTubeSource(): React.JSX.Element {
  const status = useYouTube((s) => s.status);
  const playlist = useYouTube((s) => s.playlist);
  useEffect(() => {
    if (youtubeStore.getState().status === 'idle') youtubeStore.getState().load();
  }, []);
  return status === 'ready' && playlist ? (
    <YouTubeScreen playlist={playlist} />
  ) : (
    <PlaylistStatus />
  );
}

/** One floating 16:9 screen: move it, resize it from a corner, pick what plays next. */
export default function ScreenScene(): React.JSX.Element {
  const source = useShowcase((s) => s.screenSource);
  if (source === 'youtube' && YOUTUBE) return <YouTubeSource />;
  return MUX_VIDEOS.length > 0 ? (
    <Screen videos={MUX_VIDEOS} title="Up next" source="mux" />
  ) : (
    <MissingVideo
      setting={PLAYLIST_ENV}
      example={`${PLAYLIST_ENV}="First film=id1;Second film=id2" or ${YOUTUBE_PLAYLIST_ENV}=PL…`}
    />
  );
}
