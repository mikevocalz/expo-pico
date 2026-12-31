import { createStore, useStore } from 'zustand';

import { YOUTUBE, type StreamTicket, type YouTubeConfig, type YouTubePlaylist } from './youtube';

/** A ticket closer than this to expiring is fetched again before playback. */
const TICKET_MARGIN_SECS = 10 * 60;

export type PlaylistStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface YouTubeState {
  status: PlaylistStatus;
  playlist: YouTubePlaylist | null;
  /** Gateway error code for the playlist, when it failed. */
  error: string | null;
  /** Signed stream URLs by video ID. */
  tickets: Record<string, StreamTicket>;
  /** Video IDs whose ticket request failed; cleared when it is asked for again. */
  failed: Record<string, string>;

  /** Lists the configured playlist. A second call while one is loading does nothing. */
  load: () => Promise<void>;
  /** A playable URL for the entry: a cached ticket while it has time left, else a new one. */
  resolve: (videoId: string) => Promise<string | null>;
}

const nowSecs = (): number => Math.floor(Date.now() / 1000);

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function createYouTubeStore(config: YouTubeConfig | null, now: () => number = nowSecs) {
  return createStore<YouTubeState>((set, get) => ({
    status: 'idle',
    playlist: null,
    error: null,
    tickets: {},
    failed: {},

    load: async () => {
      if (get().status === 'loading') return;
      if (!config) {
        set({ status: 'error', error: 'not_configured' });
        return;
      }
      set({ status: 'loading', error: null });
      try {
        const playlist = await config.client.playlist(config.playlistId);
        set(
          playlist.entries.length > 0
            ? { status: 'ready', playlist }
            : { status: 'error', playlist, error: 'playlist_empty' }
        );
      } catch (e) {
        set({ status: 'error', error: message(e) });
      }
    },

    resolve: async (videoId) => {
      if (!config) return null;
      const cached = get().tickets[videoId];
      if (cached && cached.expires - now() > TICKET_MARGIN_SECS) return cached.uri;
      if (videoId in get().failed) {
        set((s) => {
          const failed = { ...s.failed };
          delete failed[videoId];
          return { failed };
        });
      }
      try {
        const ticket = await config.client.streamTicket(videoId);
        set((s) => ({ tickets: { ...s.tickets, [videoId]: ticket } }));
        return ticket.uri;
      } catch (e) {
        set((s) => ({ failed: { ...s.failed, [videoId]: message(e) } }));
        return null;
      }
    },
  }));
}

export const youtubeStore = createYouTubeStore(YOUTUBE);

export function useYouTube<T>(select: (s: YouTubeState) => T): T {
  return useStore(youtubeStore, select);
}
