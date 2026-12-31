import { create } from 'zustand';

import { clamp, SCREEN_HOME, type ScreenPlacement } from './layout';
import { YOUTUBE } from './youtube';

export type SceneId = 'studio' | 'panorama' | 'screen' | 'persona-call';
export type Destination = 'selector' | SceneId;
export type PlayerId = 'panorama' | 'screen';
/** What the spatial screen plays: the Mux list or the YouTube playlist through the gateway. */
export type ScreenSource = 'mux' | 'youtube';

/** What the player last reported. `loading` until its first frame. */
export type PlaybackStatus = 'loading' | 'playing' | 'buffering' | 'paused' | 'ended' | 'error';

export interface PlayerState {
  status: PlaybackStatus;
  /** What the viewer asked for. The player's reports set `status`. */
  wantsPlay: boolean;
  time: number;
  duration: number;
  volume: number;
  muted: boolean;
  /** Bumped by Retry, which remounts the player. */
  attempt: number;
}

export type Surroundings = 'city' | 'cinema' | 'room';
export type GalleryTab = 'All' | 'Controls' | 'Images' | 'PICO';
export type ObjectTint = 'Sky blue' | 'Violet' | 'Mint';

export interface StudioState {
  tab: GalleryTab;
  distance: number;
  sideAngle: number;
  layoutOpen: boolean;
  tint: ObjectTint;
  size: number;
  shadow: boolean;
  /** Index of the gallery image blown up in the lightbox, or none. */
  lightbox: number | null;
}

const newPlayer = (): PlayerState => ({
  status: 'loading',
  wantsPlay: true,
  time: 0,
  duration: 0,
  volume: 0.7,
  muted: false,
  attempt: 0,
});

export const STUDIO_HOME: StudioState = {
  tab: 'All',
  distance: 2.2,
  sideAngle: 38,
  layoutOpen: true,
  tint: 'Sky blue',
  size: 1,
  shadow: true,
  lightbox: null,
};

interface ShowcaseState {
  destination: Destination;
  /** The open scene has something to show, so its loader can go. */
  ready: boolean;
  /** The Rive loader is live on its material. False shows its GIF. */
  riveLoader: boolean;
  /** Controls are showing. Hidden leaves only the picture. */
  chrome: boolean;
  /** Bumped by "Try again" after a scene fails, which remounts it. */
  sceneAttempt: number;
  /** What is on the studio's object: the eye-gaze ray, a controller or hand, or nothing. */
  target: 'gaze' | 'pointer' | null;
  studio: StudioState;
  players: Record<PlayerId, PlayerState>;
  /** Where on the arc the 360 footage and its controls face, in degrees. */
  panoramaHeading: number;
  videoIndex: number;
  screenSource: ScreenSource;
  screen: ScreenPlacement;
  resizing: boolean;
  surroundings: Surroundings;
  viewMenu: boolean;

  open: (destination: Destination) => void;
  setReady: () => void;
  setRiveLoader: (riveLoader: boolean) => void;
  setChrome: (chrome: boolean) => void;
  retryScene: () => void;
  setTarget: (target: ShowcaseState['target']) => void;
  setStudio: (patch: Partial<StudioState>) => void;
  setPlayer: (id: PlayerId, patch: Partial<PlayerState>) => void;
  setPanoramaHeading: (heading: number) => void;
  selectVideo: (index: number) => void;
  setScreenSource: (source: ScreenSource) => void;
  setScreen: (screen: ScreenPlacement) => void;
  setResizing: (resizing: boolean) => void;
  setSurroundings: (surroundings: Surroundings) => void;
  setViewMenu: (viewMenu: boolean) => void;
}

const SCENE_IDS: readonly SceneId[] = ['studio', 'panorama', 'screen', 'persona-call'];

/**
 * Dev hook: `EXPO_PUBLIC_XR_START_SCENE=<scene>` boots the immersive activity
 * straight into a scene, skipping the selector — how an emulator without
 * controller input reaches a scene at all. Anything else opens the selector.
 */
function startDestination(): Destination {
  const requested = process.env.EXPO_PUBLIC_XR_START_SCENE;
  return SCENE_IDS.includes(requested as SceneId) ? (requested as SceneId) : 'selector';
}

/**
 * State for the scene selector and the three scenes. It outlives each scene,
 * so going back to one restores its layout and playback position. The 2D panel
 * and the immersive activity share one JS runtime and so share this store.
 */
export const useShowcase = create<ShowcaseState>((set) => ({
  destination: startDestination(),
  ready: false,
  riveLoader: false,
  chrome: true,
  sceneAttempt: 0,
  target: null,
  studio: STUDIO_HOME,
  players: { panorama: newPlayer(), screen: newPlayer() },
  panoramaHeading: 0,
  videoIndex: 0,
  screenSource: YOUTUBE ? 'youtube' : 'mux',
  screen: SCREEN_HOME,
  resizing: false,
  surroundings: 'city',
  viewMenu: false,

  // A scene that is left has its player unmounted, so the next visit starts
  // from `loading` again and seeks to the saved time.
  open: (destination) =>
    set((s) => ({
      destination,
      // Re-opening the scene you are in must remount it: `ready` is only
      // re-armed by the scene's mount effect, and without a new key nothing
      // remounts, so a second open would leave the loader stuck forever.
      sceneAttempt: s.destination === destination ? s.sceneAttempt + 1 : s.sceneAttempt,
      ready: false,
      chrome: true,
      target: null,
      viewMenu: false,
      resizing: false,
      studio: { ...s.studio, lightbox: null },
      players: {
        panorama: { ...s.players.panorama, status: 'loading' },
        screen: { ...s.players.screen, status: 'loading' },
      },
    })),
  setReady: () => set({ ready: true }),
  setRiveLoader: (riveLoader) => set({ riveLoader }),
  setChrome: (chrome) => set({ chrome, viewMenu: false }),
  retryScene: () => set((s) => ({ sceneAttempt: s.sceneAttempt + 1, ready: false })),
  setTarget: (target) => set({ target }),
  setStudio: (patch) => set((s) => ({ studio: { ...s.studio, ...patch } })),
  setPlayer: (id, patch) =>
    set((s) => ({ players: { ...s.players, [id]: { ...s.players[id], ...patch } } })),
  setPanoramaHeading: (panoramaHeading) => set({ panoramaHeading }),
  // Another video starts from 0:00. Size, place, volume and controls stay.
  selectVideo: (videoIndex) =>
    set((s) => ({
      videoIndex,
      players: {
        ...s.players,
        screen: { ...s.players.screen, status: 'loading', wantsPlay: true, time: 0, duration: 0 },
      },
    })),
  // The other list starts at its first video.
  setScreenSource: (screenSource) =>
    set((s) => ({
      screenSource,
      videoIndex: 0,
      players: {
        ...s.players,
        screen: { ...s.players.screen, status: 'loading', wantsPlay: true, time: 0, duration: 0 },
      },
    })),
  setScreen: (screen) => set({ screen }),
  setResizing: (resizing) => set({ resizing }),
  setSurroundings: (surroundings) => set({ surroundings }),
  setViewMenu: (viewMenu) => set({ viewMenu }),
}));

/** Seconds to seek to for a skip, kept inside the video. */
export const skipTo = (player: PlayerState, seconds: number): number =>
  clamp(player.time + seconds, 0, Math.max(0, player.duration));

(globalThis as Record<string, unknown>).__showcase = useShowcase;
