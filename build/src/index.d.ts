import type { PicoAuthType } from './types';
export type { PicoUserProfile, PicoLoginResult, PicoIdTokenInfo, PicoAdultStatus, PicoAuthType, PicoAuthScopeResult, } from './types';
export declare function isAccountAvailable(): boolean;
export declare function getAccountSdkVersion(): string;
/** Native status token; 'READY' once the SDK is usable. See PicoAccount.sdkStatus. */
export declare function getAccountSdkStatus(): string;
export declare function getUserProfile(): Promise<import("./PicoAccount.nitro").PicoUserProfile>;
export declare function login(): Promise<import("./PicoAccount.nitro").PicoLoginResult>;
export declare function getAccessToken(): Promise<string>;
/**
 * Validates an ID token against the PICO token-info endpoint and resolves
 * with its claims.
 *
 * @param isOverseas `true` for `platform-us.picovr.com`, `false` for
 * `platform-cn.picovr.com`.
 */
export declare function getIDTokenInfo(idToken: string, isOverseas: boolean): Promise<import("./PicoAccount.nitro").PicoIdTokenInfo>;
export declare function getAdultStatus(): Promise<import("./PicoAccount.nitro").PicoAdultStatus>;
export declare function getAuthorizedScopes(): Promise<string[]>;
export declare function requestAuthScopes(scopes: string[]): Promise<string[]>;
export declare function cancelAuthorization(): Promise<void>;
/**
 * Interactive scope request that also returns credentials.
 *
 * Prefer exchanging the returned `authCode` server-side over holding
 * `refreshToken` in the JS bundle.
 */
export declare function sendAuthScopesRequest(scopes: string[], authType: PicoAuthType): Promise<import("./PicoAccount.nitro").PicoAuthScopeResult>;
export declare function logout(): Promise<void>;
//# sourceMappingURL=index.d.ts.map