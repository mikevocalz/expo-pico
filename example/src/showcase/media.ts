/**
 * Mux sources for the video scenes. Playback IDs come from the environment, so
 * none are committed. `EXPO_PUBLIC_` values ship inside the app: use public
 * playback IDs only, never signed ones.
 */

export interface MuxVideo {
  title: string;
  playbackId: string;
}

export const PANORAMA_ENV = 'EXPO_PUBLIC_MUX_360_PLAYBACK_ID';
export const PLAYLIST_ENV = 'EXPO_PUBLIC_MUX_PLAYLIST';

const PLAYBACK_ID = /^[A-Za-z0-9]+$/;

/**
 * Parses `Title=playbackId` pairs separated by `;`. A pair without a title or
 * with something that cannot be a playback ID is left out.
 */
export function parsePlaylist(value: string | undefined): MuxVideo[] {
  return (value ?? '')
    .split(';')
    .map((entry) => {
      const at = entry.lastIndexOf('=');
      return at < 0
        ? { title: '', playbackId: '' }
        : { title: entry.slice(0, at).trim(), playbackId: entry.slice(at + 1).trim() };
    })
    .filter((video) => video.title !== '' && PLAYBACK_ID.test(video.playbackId));
}

export function parsePlaybackId(value: string | undefined): string | null {
  const id = value?.trim() ?? '';
  return PLAYBACK_ID.test(id) ? id : null;
}

// Expo inlines these only when each is written out in full.
export const PANORAMA_ID = parsePlaybackId(process.env.EXPO_PUBLIC_MUX_360_PLAYBACK_ID);
export const PLAYLIST = parsePlaylist(process.env.EXPO_PUBLIC_MUX_PLAYLIST);

export const streamUrl = (playbackId: string): string =>
  `https://stream.mux.com/${playbackId}.m3u8`;

export const thumbnailUrl = (playbackId: string): string =>
  `https://image.mux.com/${playbackId}/thumbnail.jpg?width=480&height=270&fit_mode=smartcrop`;

/** Indexes of up to `count` videos that follow `current`, wrapping round, without `current`. */
export function nextVideos(length: number, current: number, count = 3): number[] {
  return Array.from(
    { length: Math.max(0, Math.min(count, length - 1)) },
    (_, i) => (current + 1 + i) % length
  );
}

/** The index `delta` steps from `current`, wrapping round both ends. */
export function stepIndex(length: number, current: number, delta: number): number {
  return length > 0 ? (((current + delta) % length) + length) % length : 0;
}

/** `m:ss`, or `h:mm:ss` from an hour. */
export function clock(seconds: number): string {
  const s = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const two = (n: number): string => String(n).padStart(2, '0');
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  return hours > 0 ? `${hours}:${two(minutes)}:${two(s % 60)}` : `${minutes}:${two(s % 60)}`;
}
