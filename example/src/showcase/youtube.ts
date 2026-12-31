/**
 * YouTube playlists for the spatial screen, played through the authorized
 * media gateway (mux-react-native-player `rust/media-gateway`). The gateway
 * lists an operator-approved playlist and signs a short-lived stream URL per
 * video, because `ViroVideo` takes a URL and cannot send an Authorization
 * header. The bearer token is only ever sent as a header.
 *
 * `EXPO_PUBLIC_` values ship inside the app: the gateway token here is for
 * development against your own gateway. Never commit it; keep it in
 * `.env.local`.
 */

export const YOUTUBE_PLAYLIST_ENV = 'EXPO_PUBLIC_YOUTUBE_PLAYLIST_ID';
export const MEDIA_GATEWAY_URL_ENV = 'EXPO_PUBLIC_MEDIA_GATEWAY_URL';
export const MEDIA_GATEWAY_TOKEN_ENV = 'EXPO_PUBLIC_MEDIA_GATEWAY_TOKEN';

/** Public playlist kinds the gateway accepts: PL, UU, OL, RD; 13 to 64 characters. */
const PLAYLIST_ID = /^(PL|UU|OL|RD)[A-Za-z0-9_-]{11,62}$/;
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
]);

/** A playlist ID, or a youtube.com link carrying one in `list=`. Anything else is null. */
export function parseYouTubePlaylistId(value: string | undefined): string | null {
  const raw = value?.trim() ?? '';
  if (PLAYLIST_ID.test(raw)) return raw;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || !YOUTUBE_HOSTS.has(url.hostname)) return null;
  const list = url.searchParams.get('list') ?? '';
  return PLAYLIST_ID.test(list) ? list : null;
}

function isLocalHost(hostname: string): boolean {
  if (['localhost', '127.0.0.1', '[::1]', '10.0.2.2'].includes(hostname)) return true;
  const octets = hostname.split('.').map(Number);
  if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = octets as [number, number, number, number];
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

/**
 * The gateway root without a trailing slash. HTTPS, or plain HTTP to this
 * machine, the emulator's host (10.0.2.2) or a private LAN address for a
 * headset on the same network. No credentials, query or fragment.
 */
export function parseGatewayUrl(value: string | undefined): string | null {
  let url: URL;
  try {
    url = new URL(value?.trim() ?? '');
  } catch {
    return null;
  }
  const secure = url.protocol === 'https:';
  if (!secure && !(url.protocol === 'http:' && isLocalHost(url.hostname))) return null;
  if (url.username || url.password || url.search || url.hash) return null;
  return url.toString().replace(/\/+$/, '');
}

/** A bearer token: printable ASCII without spaces. */
export function parseGatewayToken(value: string | undefined): string | null {
  const token = value?.trim() ?? '';
  return /^[\x21-\x7e]+$/.test(token) ? token : null;
}

export interface YouTubeEntry {
  videoId: string;
  title: string;
  channel: string;
  /** `https://*.ytimg.com` thumbnail from the gateway, when it gave one. */
  thumbnail: string | null;
}

export interface YouTubePlaylist {
  id: string;
  title: string;
  entries: YouTubeEntry[];
}

export interface StreamTicket {
  uri: string;
  /** A DASH manifest (1080p picture and sound files) rather than one 360p file. */
  dash: boolean;
  /** Unix seconds after which the gateway refuses the URL. */
  expires: number;
}

export class GatewayError extends Error {
  constructor(
    message: string,
    readonly status: number | null
  ) {
    super(message);
  }
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

function thumbnail(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  try {
    const url = new URL(v);
    return url.protocol === 'https:' &&
      (url.hostname === 'i.ytimg.com' || url.hostname.endsWith('.ytimg.com'))
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

/** Keeps the entries that carry a valid video ID, once each, in order. */
export function readPlaylist(id: string, body: unknown): YouTubePlaylist {
  const data = (body ?? {}) as { title?: unknown; entries?: unknown };
  const seen = new Set<string>();
  const entries: YouTubeEntry[] = [];
  for (const raw of Array.isArray(data.entries) ? data.entries : []) {
    const entry = (raw ?? {}) as Record<string, unknown>;
    const videoId = text(entry.id);
    if (!VIDEO_ID.test(videoId) || seen.has(videoId)) continue;
    seen.add(videoId);
    entries.push({
      videoId,
      title: text(entry.title) || videoId,
      channel: text(entry.channel),
      thumbnail: thumbnail(entry.thumbnail),
    });
  }
  return { id, title: text(data.title), entries };
}

export interface GatewayClient {
  playlist: (playlistId: string, signal?: AbortSignal) => Promise<YouTubePlaylist>;
  /** `dash` asks for the 1080p manifest; without it, the single progressive file. */
  streamTicket: (
    videoId: string,
    options?: { dash?: boolean; signal?: AbortSignal }
  ) => Promise<StreamTicket>;
}

export function createGatewayClient(config: {
  baseUrl: string;
  token: string;
  fetcher?: typeof fetch;
}): GatewayClient {
  const root = parseGatewayUrl(config.baseUrl);
  const token = parseGatewayToken(config.token);
  if (!root) throw new GatewayError('Invalid gateway URL.', null);
  if (!token) throw new GatewayError('Invalid gateway token.', null);
  const fetcher = config.fetcher ?? fetch;

  async function json(path: string, signal?: AbortSignal): Promise<unknown> {
    const response = await fetcher(root + path, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal,
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: { code?: unknown };
      } | null;
      const code = text(body?.error?.code);
      throw new GatewayError(code || `HTTP ${response.status}`, response.status);
    }
    return response.json();
  }

  return {
    async playlist(playlistId, signal) {
      if (!PLAYLIST_ID.test(playlistId)) throw new GatewayError('Invalid playlist ID.', null);
      return readPlaylist(playlistId, await json(`/playlist/${playlistId}`, signal));
    },
    async streamTicket(videoId, { dash = false, signal } = {}) {
      if (!VIDEO_ID.test(videoId)) throw new GatewayError('Invalid video ID.', null);
      const query = new URLSearchParams(
        dash
          ? { quality: '1080', audio_only: 'false', dash: 'true' }
          : { quality: 'auto', audio_only: 'false' }
      );
      const body = (await json(`/ticket/${videoId}?${query.toString()}`, signal)) as {
        path?: unknown;
        expires?: unknown;
      };
      const path = text(body.path);
      // Viro picks its DASH player from a path ending in `.mpd`.
      const prefix = dash ? `/dash/${videoId}/manifest.mpd?` : `/stream/${videoId}?`;
      if (!path.startsWith(prefix) || typeof body.expires !== 'number') {
        throw new GatewayError('Unexpected ticket.', null);
      }
      return { uri: root + path, expires: body.expires, dash };
    },
  };
}

export interface YouTubeConfig {
  playlistId: string;
  client: GatewayClient;
}

/** All three settings, or null: the screen then offers the Mux list only. */
export function readYouTubeConfig(env: {
  playlist: string | undefined;
  url: string | undefined;
  token: string | undefined;
}): YouTubeConfig | null {
  const playlistId = parseYouTubePlaylistId(env.playlist);
  const baseUrl = parseGatewayUrl(env.url);
  const token = parseGatewayToken(env.token);
  if (!playlistId || !baseUrl || !token) return null;
  return { playlistId, client: createGatewayClient({ baseUrl, token }) };
}

// Expo inlines these only when each is written out in full.
export const YOUTUBE = readYouTubeConfig({
  playlist: process.env.EXPO_PUBLIC_YOUTUBE_PLAYLIST_ID,
  url: process.env.EXPO_PUBLIC_MEDIA_GATEWAY_URL,
  token: process.env.EXPO_PUBLIC_MEDIA_GATEWAY_TOKEN,
});
