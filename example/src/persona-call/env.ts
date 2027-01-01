/**
 * Environment wiring for Spatial Persona Calling. `EXPO_PUBLIC_` values
 * ship inside the app — endpoints, asset URLs, and (dev-only) the
 * Gemini Live token for the no-relay path. Fishjam management tokens
 * stay on the session server; a shipped app must never embed a
 * long-lived Gemini key — use an ephemeral AQ. token or the relay.
 */

export const SESSION_ENV = 'EXPO_PUBLIC_PERSONA_SESSION_URL';
export const REMOTE_MANIFEST_ENV = 'EXPO_PUBLIC_PERSONA_REMOTE_MANIFEST_URL';
export const SELF_MANIFEST_ENV = 'EXPO_PUBLIC_PERSONA_SELF_MANIFEST_URL';
export const SPLAT_URL_ENV = 'EXPO_PUBLIC_PERSONA_SPLAT_URL';
export const SELF_SPLAT_URL_ENV = 'EXPO_PUBLIC_SELF_SPLAT_URL';
export const BASIS_URL_ENV = 'EXPO_PUBLIC_PERSONA_BASIS_URL';
export const SELF_BASIS_URL_ENV = 'EXPO_PUBLIC_SELF_BASIS_URL';
export const HANDS_URL_ENV = 'EXPO_PUBLIC_PERSONA_HANDS_URL';
export const SELF_HANDS_URL_ENV = 'EXPO_PUBLIC_SELF_HANDS_URL';
export const GEMINI_TOKEN_ENV = 'EXPO_PUBLIC_GEMINI_TOKEN';
export const GEMINI_MODEL_ENV = 'EXPO_PUBLIC_GEMINI_MODEL';
export const GEMINI_VOICE_ENV = 'EXPO_PUBLIC_GEMINI_VOICE';
export const FACE_URL_ENV = 'EXPO_PUBLIC_PERSONA_FACE_URL';
export const FACE_TOKEN_ENV = 'EXPO_PUBLIC_PERSONA_FACE_TOKEN';
export const AVATAR_HOSTS_ENV = 'EXPO_PUBLIC_PERSONA_AVATAR_HOSTS';
export const AUTOSTART_ENV = 'EXPO_PUBLIC_PERSONA_AUTOSTART';
export const DEMO_SEATS_ENV = 'EXPO_PUBLIC_PERSONA_DEMO_SEATS';

export interface PersonaEnv {
  /** POST endpoint that returns a SessionTicket; unset = calls unavailable. */
  sessionUrl: string | null;
  /** Manifest JSON URL for the remote persona bundle, when one exists. */
  remoteManifestUrl: string | null;
  /** Manifest JSON URL for the local (self) persona bundle. */
  selfManifestUrl: string | null;
  /** .spz source override for the splat pass; unset = bundled placeholder bust. */
  splatUrl: string | null;
  /** .spz source for the local user's own persona; unset = no self avatar. */
  selfSplatUrl: string | null;
  /** .spd deform basis for the remote persona; unset = static splat. */
  basisUrl: string | null;
  /** .spd deform basis for the self persona; unset = static splat. */
  selfBasisUrl: string | null;
  /** hand-rig.bin for the remote persona's hands (hand-rig.json beside it); unset = no hands. */
  handsUrl: string | null;
  /** hand-rig.bin for the self persona's hands; unset = no hands. */
  selfHandsUrl: string | null;
  /**
   * Gemini Live credential for the direct (no-relay) call path. When set it
   * wins over Fishjam and the session endpoint is skipped entirely.
   * Dev only: EXPO_PUBLIC_ values ship inside the bundle — use an
   * ephemeral AQ. token or a key you can rotate, never a long-lived one.
   */
  geminiToken: string | null;
  geminiModel: string | null;
  geminiVoice: string | null;
  /** Audio2Face host for the AI persona's voice; unset = on-device lip sync only. */
  faceUrl: string | null;
  /** Dev-only bearer for `faceUrl`: it ships inside the bundle. */
  faceToken: string | null;
  /**
   * Hosts a caller's own avatar may load from, besides the ones our manifests
   * are on. A peer sends that address, so no other host is ever contacted.
   */
  avatarHosts: readonly string[];
  /** Dev-only: start the call automatically when the scene mounts. */
  autostart: boolean;
  /**
   * Dev-only: fill up to two empty group seats with the default persona, so a
   * four-seat call can be seen without other people (on the emulator, say).
   * A person who joins takes their seat back.
   */
  demoSeats: number;
}

const url = (v: string | undefined): string | null => {
  const s = v?.trim() ?? '';
  return s.startsWith('https://') || s.startsWith('http://') ? s : null;
};

// The splat fetcher also accepts file:// (and bare device paths).
const fileUrl = (v: string | undefined): string | null => {
  const s = v?.trim() ?? '';
  return url(s) ?? (s.startsWith('file://') || s.startsWith('/') ? s : null);
};

const nonEmpty = (v: string | undefined): string | null => {
  const s = v?.trim() ?? '';
  return s.length > 0 ? s : null;
};

const demoSeatCount = (v: string | undefined): number => {
  const n = Number.parseInt(v?.trim() ?? '', 10);
  return Number.isFinite(n) ? Math.min(2, Math.max(0, n)) : 0;
};

// Expo inlines each variable only when written out in full.
export const PERSONA_ENV: PersonaEnv = {
  sessionUrl: url(process.env.EXPO_PUBLIC_PERSONA_SESSION_URL),
  remoteManifestUrl: url(process.env.EXPO_PUBLIC_PERSONA_REMOTE_MANIFEST_URL),
  selfManifestUrl: url(process.env.EXPO_PUBLIC_PERSONA_SELF_MANIFEST_URL),
  splatUrl: fileUrl(process.env.EXPO_PUBLIC_PERSONA_SPLAT_URL),
  selfSplatUrl: fileUrl(process.env.EXPO_PUBLIC_SELF_SPLAT_URL),
  basisUrl: fileUrl(process.env.EXPO_PUBLIC_PERSONA_BASIS_URL),
  selfBasisUrl: fileUrl(process.env.EXPO_PUBLIC_SELF_BASIS_URL),
  handsUrl: url(process.env.EXPO_PUBLIC_PERSONA_HANDS_URL),
  selfHandsUrl: url(process.env.EXPO_PUBLIC_SELF_HANDS_URL),
  geminiToken: nonEmpty(process.env.EXPO_PUBLIC_GEMINI_TOKEN),
  geminiModel: nonEmpty(process.env.EXPO_PUBLIC_GEMINI_MODEL),
  geminiVoice: nonEmpty(process.env.EXPO_PUBLIC_GEMINI_VOICE),
  faceUrl: url(process.env.EXPO_PUBLIC_PERSONA_FACE_URL),
  faceToken: nonEmpty(process.env.EXPO_PUBLIC_PERSONA_FACE_TOKEN),
  avatarHosts: (process.env.EXPO_PUBLIC_PERSONA_AVATAR_HOSTS ?? '')
    .split(',')
    .map((h: string) => h.trim().toLowerCase())
    .filter((h: string) => h.length > 0),
  autostart: process.env.EXPO_PUBLIC_PERSONA_AUTOSTART === '1',
  demoSeats: demoSeatCount(process.env.EXPO_PUBLIC_PERSONA_DEMO_SEATS),
};
