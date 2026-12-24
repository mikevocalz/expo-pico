import { Android, type HybridObject } from 'react-native-nitro-modules';

/**
 * Tri-state, deliberately not a boolean.
 *
 * PPS returns `AdultStatus{UNKNOWN, MINOR, ADULT}`. Collapsing `UNKNOWN` into
 * `false` would read as "confirmed minor" and collapsing it into `true` would
 * open an age gate the platform never verified, so the third state is carried
 * through and the caller decides.
 */
export type PicoAdultStatus = 'unknown' | 'minor' | 'adult';

/**
 * What an auth-scope response should carry back. Not a login mode — the
 * artifact declares exactly these three.
 */
export type PicoAuthType = 'auth-code' | 'access-token' | 'id-token';

/**
 * Result of an interactive scope request.
 *
 * PPS fills the credential that matches the requested `PicoAuthType` and
 * leaves the others unset; an unset field is absent here. `refreshToken` is a
 * long-lived credential. Prefer exchanging `authCode` on your server over
 * holding tokens in the JS bundle.
 */
export interface PicoAuthScopeResult {
  /** Scopes the user granted. Empty when PPS reports none. */
  authorizedScopes: string[];
  accessToken?: string;
  refreshToken?: string;
  idToken?: string;
  authCode?: string;
  /** The signed-in user's PICO open user id. */
  userId?: string;
  displayName?: string;
}

/** The signed-in user, from `ISignInClient.getUserInfo`. */
export interface PicoUserProfile {
  /** The PICO open user id. */
  userId: string;
  /** Absent when PPS sends no display name. */
  displayName?: string;
  /** Absent when PPS sends no avatar. */
  avatarUrl?: string;
}

/**
 * What a completed sign-in returned.
 *
 * `login()` resolves only when the user is signed in. A cancelled sign-in
 * rejects with `CANCELLED` and a failed one rejects with the SDK's error.
 */
export interface PicoLoginResult {
  /** The PICO open user id. Absent when PPS sent no user with the response. */
  userId?: string;
  /** Absent when PPS sent no access token with the response. */
  accessToken?: string;
}

/**
 * Claims the PICO token-info endpoint returned for an ID token.
 *
 * A claim the service did not send is absent. Times are seconds since the
 * Unix epoch.
 *
 * @see {@linkcode PicoAccount.getIDTokenInfo}
 */
export interface PicoIdTokenInfo {
  /** `alg`: the signing algorithm. */
  algorithm?: string;
  /** `kid`: id of the signing key. */
  keyId?: string;
  /** `iss` */
  issuer?: string;
  /** `aud` */
  audience?: string;
  /** `azp` */
  authorizedParty?: string;
  nonce?: string;
  /** `acr`: the authentication context class. */
  authContextClass?: string;
  /** `exp` */
  expiresAtSeconds?: number;
  /** `iat` */
  issuedAtSeconds?: number;
  /** `auth_time`: when the user last authenticated. */
  authTimeSeconds?: number;
  /** `sub`: the user the token was issued for. */
  subject?: string;
  nickname?: string;
  /** `picture` */
  pictureUrl?: string;
}

// Android only: PICO OS is Android. On other platforms `new PicoAccount()` throws,
// and the package's resolver turns that into its native-absent default.
@Android({ language: 'kotlin', implementation: { className: 'HybridPicoAccount' } })
export declare class PicoAccount extends HybridObject {
  constructor();

  /** False when PPS is off the classpath (mobile flavor, non-PICO hardware, offline prebuild). */
  readonly available: boolean;
  readonly sdkVersion: string;
  /** Status token: 'SDK_NOT_LINKED', 'CONTEXT_UNAVAILABLE', 'CLIENT_UNAVAILABLE', 'API_UNAVAILABLE' or 'READY'. */
  readonly sdkStatus: string;

  /**
   * The signed-in user, read without showing UI.
   *
   * @throws `NOT_SIGNED_IN` when nobody is signed in.
   */
  getUserProfile(): Promise<PicoUserProfile>;
  /**
   * Signs the user in, showing the PICO sign-in UI when there is no session.
   *
   * @throws `CANCELLED` when the user or the system dismisses the sign-in.
   */
  login(): Promise<PicoLoginResult>;
  /**
   * The access token of the existing session, read without showing UI.
   *
   * @throws `NOT_SIGNED_IN` when there is no token.
   */
  getAccessToken(): Promise<string>;
  logout(): Promise<void>;
  /**
   * Asks the PICO token-info endpoint to validate an ID token and resolves
   * with its claims. Get the token from `sendAuthScopesRequest(scopes, 'id-token')`.
   *
   * The PICO SDK writes the token and the response to logcat.
   *
   * @param isOverseas `true` sends the token to `platform-us.picovr.com`,
   * `false` to `platform-cn.picovr.com`. Use the region the app is published in.
   * @throws when the endpoint refuses the token or the request fails.
   */
  getIDTokenInfo(idToken: string, isOverseas: boolean): Promise<PicoIdTokenInfo>;

  /** Age gate. Returns `'unknown'` when PICO has not verified the account. */
  getAdultStatus(): Promise<PicoAdultStatus>;
  /** Scopes the user has already granted this app. */
  getAuthorizedScopes(): Promise<string[]>;
  /** Requests additional OAuth scopes; resolves with the scopes actually granted. */
  requestAuthScopes(scopes: string[]): Promise<string[]>;
  /** Revokes this app's authorization. The next call needing a scope re-prompts. */
  cancelAuthorization(): Promise<void>;
  /**
   * Interactive scope request that also returns credentials.
   *
   * `requestAuthScopes()` answers only which scopes were granted; this returns
   * the token or auth code as well, per `authType`.
   */
  sendAuthScopesRequest(scopes: string[], authType: PicoAuthType): Promise<PicoAuthScopeResult>;
}

export * from '#nitro/PicoAccount';
