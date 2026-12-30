/**
 * Environment wiring for Spatial Persona Calling. `EXPO_PUBLIC_` values
 * ship inside the app — they are endpoints and asset URLs only, never
 * secrets. Fishjam management tokens and the Gemini API key stay on the
 * session server.
 */

export const SESSION_ENV = 'EXPO_PUBLIC_PERSONA_SESSION_URL';
export const REMOTE_MANIFEST_ENV = 'EXPO_PUBLIC_PERSONA_REMOTE_MANIFEST_URL';
export const SELF_MANIFEST_ENV = 'EXPO_PUBLIC_PERSONA_SELF_MANIFEST_URL';

export interface PersonaEnv {
  /** POST endpoint that returns a SessionTicket; unset = calls unavailable. */
  sessionUrl: string | null;
  /** Manifest JSON URL for the remote persona bundle, when one exists. */
  remoteManifestUrl: string | null;
  /** Manifest JSON URL for the local (self) persona bundle. */
  selfManifestUrl: string | null;
}

const url = (v: string | undefined): string | null => {
  const s = v?.trim() ?? '';
  return s.startsWith('https://') || s.startsWith('http://') ? s : null;
};

// Expo inlines each variable only when written out in full.
export const PERSONA_ENV: PersonaEnv = {
  sessionUrl: url(process.env.EXPO_PUBLIC_PERSONA_SESSION_URL),
  remoteManifestUrl: url(process.env.EXPO_PUBLIC_PERSONA_REMOTE_MANIFEST_URL),
  selfManifestUrl: url(process.env.EXPO_PUBLIC_PERSONA_SELF_MANIFEST_URL),
};
