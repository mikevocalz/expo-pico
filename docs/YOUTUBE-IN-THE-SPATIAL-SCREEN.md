# YouTube in the spatial screen

The example's floating screen scene can play a YouTube playlist through the Mux media gateway, a small Rust server you run yourself. This guide covers running the gateway, the three app settings, reaching the gateway from the emulator or a headset, the playlist formats the app accepts, video quality, and the errors you can see.

The app side is `example/src/showcase/youtube.ts`, `example/src/showcase/youtube.store.ts` and `example/src/showcase/ScreenScene.tsx`. The gateway is the `mux-media-gateway` crate in [mikevocalz/mux-react-native-player](https://github.com/mikevocalz/mux-react-native-player), under `rust/media-gateway` on the `feat/gateway-playlists` branch ([Example app](EXAMPLE-APP.md#youtube-playlist-on-the-spatial-screen) names the same branch). Gateway details on this page come from reading that branch's `.env.example`, `compose.yaml` and `src/main.rs`; check them against the version you run.

Approve only playlists whose videos you have the rights to stream this way.

## How it works

`ViroVideo` takes a URL and cannot send an `Authorization` header. So the app talks to the gateway with a bearer token, and the gateway hands back a signed URL that the player can open without one.

```
app ── GET /playlist/<id>      Authorization: Bearer <token> ──▶ gateway ── yt-dlp ──▶ YouTube
app ── GET /ticket/<videoId>?… Authorization: Bearer <token> ──▶ gateway
app ◀─ { "path": "/dash/<videoId>/manifest.mpd?…" or "/stream/<videoId>?…", "expires": <unix s> }
ViroVideo ── GET <gateway><path> (no header; the path is signed) ──▶ gateway ── range requests ──▶ googlevideo.com
```

- The gateway lists only playlists its operator approved. Listing an approved playlist admits its videos for streaming (`main.rs`).
- A signed path is valid for 4 hours (`TICKET_TTL_SECS`) and is bound to one video and one format. The bearer token never appears in a URL.
- The app reuses a ticket until it is within 10 minutes of expiring, then asks for a new one (`TICKET_MARGIN_SECS` in `youtube.store.ts`).

## Run the gateway

The gateway needs `yt-dlp` on `PATH` (override with `MEDIA_EXTRACTOR`) and, for most videos, a JavaScript runtime that yt-dlp can use. Its own comment says that without one, YouTube offers no progressive formats.

1. Clone the player repository and switch to the gateway branch:

   ```sh
   git clone https://github.com/mikevocalz/mux-react-native-player.git
   cd mux-react-native-player
   git switch feat/gateway-playlists
   ```

2. Create the approved-playlist file. It is a JSON array of playlist IDs or `youtube.com` playlist links. A duplicate, or the same playlist given as both an ID and a link, makes the gateway refuse to start.

   ```json
   ["PLxxxxxxxxxxxxxxxx"]
   ```

3. Create the catalog file the gateway requires at start. `catalog.example.json` in the gateway folder is an empty array, which is enough for playlists.

4. Set the environment. Generate a random token of at least 32 characters; the gateway refuses a shorter one.

   | Variable                  | Default          | What it does                                                                                          |
   | ------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------- |
   | `MEDIA_GATEWAY_TOKEN`     | none (required)  | The bearer token, at least 32 characters. It also signs the stream URLs.                              |
   | `MEDIA_CATALOG`           | `catalog.json`   | Path to the catalog file. Required to exist.                                                          |
   | `MEDIA_PLAYLISTS`         | none             | Path to the approved-playlist file. Unset: no playlist is approved, and every playlist request fails. |
   | `MEDIA_BIND`              | `127.0.0.1:8080` | Address and port to listen on.                                                                        |
   | `MEDIA_JS_RUNTIME`        | none             | `deno`, `node`, `bun` or `quickjs`, for yt-dlp's player challenges.                                   |
   | `MEDIA_PLAYER_CLIENT`     | yt-dlp's default | Comma-separated yt-dlp YouTube client names, passed as `youtube:player_client=<names>`.               |
   | `MEDIA_EXTRACTOR`         | `yt-dlp`         | The extractor program.                                                                                |
   | `MEDIA_ENABLE_AUDIO_ONLY` | off              | `true` allows audio-only tickets. The app never asks for them.                                        |

5. Start it, either with Cargo from the repository root:

   ```sh
   MEDIA_GATEWAY_TOKEN=<your 32+ character token> \
   MEDIA_CATALOG=rust/media-gateway/catalog.json \
   MEDIA_PLAYLISTS=rust/media-gateway/playlists.json \
   MEDIA_BIND=127.0.0.1:8099 \
   MEDIA_JS_RUNTIME=node \
   cargo run --release -p mux-media-gateway
   ```

   or with the gateway's `compose.yaml`, which reads `rust/media-gateway/.env` and mounts `catalog.json` and `playlists.json` from that folder. Compose publishes the container on `127.0.0.1:8080`.

6. Check it: `curl http://127.0.0.1:8099/health` answers `{"ok":true}`.

This page uses port 8099 in its examples. Any free port works, as long as `MEDIA_BIND`, the `adb reverse` rule and `EXPO_PUBLIC_MEDIA_GATEWAY_URL` agree.

## Configure the app

The app reads three variables, all required (`readYouTubeConfig` in `youtube.ts`). Put them in `example/.env.local`, which git ignores:

```sh
EXPO_PUBLIC_YOUTUBE_PLAYLIST_ID=PLxxxxxxxxxxxxxxxx   # or a youtube.com link with list=
EXPO_PUBLIC_MEDIA_GATEWAY_URL=http://127.0.0.1:8099  # with adb reverse; see below
EXPO_PUBLIC_MEDIA_GATEWAY_TOKEN=<the gateway token>
```

| Variable                          | Accepted values                                                                                                                                                                                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `EXPO_PUBLIC_YOUTUBE_PLAYLIST_ID` | A playlist ID, or a link to one. See [Playlist formats](#playlist-formats).                                                                                                                                                                                              |
| `EXPO_PUBLIC_MEDIA_GATEWAY_URL`   | `https://` anywhere. Plain `http://` only to `localhost`, `127.0.0.1`, `[::1]`, `10.0.2.2` (the emulator's view of your computer) or a private LAN address (`10.x`, `172.16–31.x`, `192.168.x`). No user name, password, query or fragment. A trailing slash is removed. |
| `EXPO_PUBLIC_MEDIA_GATEWAY_TOKEN` | Printable ASCII with no spaces.                                                                                                                                                                                                                                          |

If any of the three is missing or invalid, the YouTube option disappears and the screen offers only the Mux list (`EXPO_PUBLIC_MUX_PLAYLIST`). When all three are valid, the screen opens on the YouTube playlist, **Play Mux videos** in the list card switches to the Mux list, and **Previous** and **Next** in the dock step through whichever list is playing.

The values are written into the JavaScript bundle when it is built, so rebuild after changing them.

> [!WARNING]
> `EXPO_PUBLIC_MEDIA_GATEWAY_TOKEN` ships inside the app. Use it only against your own development gateway, never commit it, and rotate it if an APK with it leaves your hands.

## Reach the gateway from the device

The gateway listens on your computer. Pick the route that fits your target:

| Target                  | Gateway URL in the app    | What to do                                                                                                                                                                |
| ----------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headset over USB        | `http://127.0.0.1:8099`   | Forward the port from the headset to your computer: `adb -s <serial> reverse tcp:8099 tcp:8099`. The gateway can stay bound to `127.0.0.1`.                               |
| Emulator                | `http://10.0.2.2:8099`    | Nothing; `10.0.2.2` is the host as the emulator sees it. Or use `adb reverse` as for a headset.                                                                           |
| Headset on the same LAN | `http://192.168.x.y:8099` | Bind the gateway to that interface (`MEDIA_BIND=0.0.0.0:8099`) and allow the port in your firewall. Anyone on the network can then reach it; the token still protects it. |
| Anything else           | `https://…`               | Put the gateway behind HTTPS.                                                                                                                                             |

`adb reverse` rules last until the device disconnects or reboots. `adb -s <serial> reverse --list` shows them. Forward only the gateway's port; see [Testing on PICO](TESTING-ON-PICO.md#metro-and-port-forwarding) about port 8081.

## Playlist formats

`parseYouTubePlaylistId` accepts:

- A bare ID starting with `PL`, `UU`, `OL` or `RD`, followed by 11 to 62 letters, digits, `_` or `-` (13 to 64 characters in all).
- An `https://` link on `youtube.com`, `www.youtube.com`, `m.youtube.com` or `music.youtube.com` whose `list=` parameter is such an ID. For example `https://www.youtube.com/playlist?list=PL…` or `https://www.youtube.com/watch?v=…&list=PL…`.

It rejects `http://` links, `youtu.be` short links, other hosts, and other ID kinds. The gateway must also have the same playlist in its approved file.

Only entries with a valid 11-character video ID are kept, each once, in order (`readPlaylist`). Thumbnails are kept only from `https://*.ytimg.com`.

## Quality

The app asks for the best format first and falls back on its own (`streamTicket` in `youtube.ts`, `fallback` in `youtube.store.ts`):

1. **1080p DASH.** The first ticket for a video asks for `quality=1080&dash=true`. The gateway answers with a `/dash/<id>/manifest.mpd?…` path, and Viro picks its DASH player because the path ends in `.mpd`.
2. **Single progressive file.** If the player reports an error on the DASH manifest, the app asks for a new ticket with `quality=auto` and no DASH, which the code describes as the single 360p file. A video falls back once and stays on the single file for the rest of the session.

Which formats YouTube serves depends on the yt-dlp client the gateway uses, and that can differ by network. `MEDIA_PLAYER_CLIENT` picks the client. The gateway's own tests use `tv_simply,visionos` as an example value. In one development setup, `tv_simply` gave the 360p MP4 and `visionos` gave the 1080p streams; that was observed on one network and is not checked by anything in this repository. If streams fail with `upstream_denied`, try other client names.

## Troubleshooting

The screen shows "Can't load the YouTube playlist" with a reason, and a **Try again** button (`PlaylistStatus` in `ScreenScene.tsx`):

| Message on the screen                               | Gateway code                      | What to check                                                                                                                                                                            |
| --------------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The gateway refused the token.                      | `unauthorized`                    | `EXPO_PUBLIC_MEDIA_GATEWAY_TOKEN` matches `MEDIA_GATEWAY_TOKEN`. Rebuild after changing it.                                                                                              |
| The gateway has not approved this playlist.         | `playlist_not_approved`           | The ID is in the gateway's `MEDIA_PLAYLISTS` file, and the gateway was restarted after the edit.                                                                                         |
| The gateway rejected the playlist ID.               | `invalid_playlist_id`             | The ID format.                                                                                                                                                                           |
| The playlist has no playable videos.                | `playlist_empty` (from the app)   | The playlist is empty, or no entry had a valid video ID.                                                                                                                                 |
| The gateway is busy. Try again in a minute.         | `rate_limited`, `stream_capacity` | The gateway's request rate or concurrency limit.                                                                                                                                         |
| The gateway cannot list playlists right now.        | `extractor_unavailable`           | `yt-dlp` is installed and on the gateway's `PATH` (or `MEDIA_EXTRACTOR` points at it).                                                                                                   |
| The playlist is private, restricted or unavailable. | `extractor_failed_or_restricted`  | The playlist is public. Try a JavaScript runtime and another player client.                                                                                                              |
| Check the media gateway (…).                        | anything else                     | The text in brackets is the code or error. `Network request failed` means the device cannot reach the gateway: check the URL, the `adb reverse` rule, the bind address and the firewall. |

If the playlist lists but a video does not play:

- `upstream_denied` in the gateway log means YouTube refused the stream URL issued to yt-dlp's client. Try another `MEDIA_PLAYER_CLIENT`.
- `format_unavailable` means the requested format was not offered. The app falls back from DASH to the single file once per video.
- A failed ticket is remembered per video and retried the next time that video comes up.
- Tickets last 4 hours. A session that outlives them fetches new ones as each video comes up.

None of this YouTube path has a recorded headset run in this repository. The headset evidence in [Example app](EXAMPLE-APP.md#headset-test-evidence) covers Mux streams only.
