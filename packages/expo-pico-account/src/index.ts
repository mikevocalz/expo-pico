import {
  PicoServiceError,
  PicoErrorCode,
  wrapNativeCall,
  resolveHybridObject,
} from '@expo-pico/platform-service-common';
import { PicoAccount } from './PicoAccount.nitro';
import type { PicoAuthType } from './types';

export type {
  PicoUserProfile,
  PicoLoginResult,
  PicoIdTokenInfo,
  PicoAdultStatus,
  PicoAuthType,
  PicoAuthScopeResult,
} from './types';

const PKG = '@expo-pico/account';

/**
 * Created lazily: `new PicoAccount()` throws when the native library is absent
 * (mobile flavor, non-PICO hardware), and that must surface as
 * SERVICE_UNAVAILABLE rather than a module-load crash.
 */
function nativeAccount(): PicoAccount | null {
  return resolveHybridObject<PicoAccount>('PicoAccount', () => new PicoAccount());
}

export function isAccountAvailable(): boolean {
  return nativeAccount()?.available ?? false;
}

export function getAccountSdkVersion(): string {
  return nativeAccount()?.sdkVersion ?? 'unavailable';
}

/** Native status token; 'READY' once the SDK is usable. See PicoAccount.sdkStatus. */
export function getAccountSdkStatus(): string {
  return nativeAccount()?.sdkStatus ?? 'unknown';
}

function requireAvailable(method: string): PicoAccount {
  const native = nativeAccount();
  if (native?.available) return native;
  throw new PicoServiceError({
    code: PicoErrorCode.SERVICE_UNAVAILABLE,
    packageName: PKG,
    methodName: method,
    message: `${PKG}: ${method}() — ${getAccountSdkStatus()}`,
  });
}

export async function getUserProfile() {
  const native = requireAvailable('getUserProfile');
  return wrapNativeCall(PKG, 'getUserProfile', native.getUserProfile());
}

export async function login() {
  const native = requireAvailable('login');
  return wrapNativeCall(PKG, 'login', native.login());
}

export async function getAccessToken(): Promise<string> {
  const native = requireAvailable('getAccessToken');
  return wrapNativeCall(PKG, 'getAccessToken', native.getAccessToken());
}

/**
 * Validates an ID token against the PICO token-info endpoint and resolves
 * with its claims.
 *
 * @param isOverseas `true` for `platform-us.picovr.com`, `false` for
 * `platform-cn.picovr.com`.
 */
export async function getIDTokenInfo(idToken: string, isOverseas: boolean) {
  const native = requireAvailable('getIDTokenInfo');
  return wrapNativeCall(PKG, 'getIDTokenInfo', native.getIDTokenInfo(idToken, isOverseas));
}

export async function getAdultStatus() {
  const native = requireAvailable('getAdultStatus');
  return wrapNativeCall(PKG, 'getAdultStatus', native.getAdultStatus());
}

export async function getAuthorizedScopes() {
  const native = requireAvailable('getAuthorizedScopes');
  return wrapNativeCall(PKG, 'getAuthorizedScopes', native.getAuthorizedScopes());
}

export async function requestAuthScopes(scopes: string[]) {
  const native = requireAvailable('requestAuthScopes');
  return wrapNativeCall(PKG, 'requestAuthScopes', native.requestAuthScopes(scopes));
}

export async function cancelAuthorization(): Promise<void> {
  const native = requireAvailable('cancelAuthorization');
  await wrapNativeCall(PKG, 'cancelAuthorization', native.cancelAuthorization());
}

/**
 * Interactive scope request that also returns credentials.
 *
 * Prefer exchanging the returned `authCode` server-side over holding
 * `refreshToken` in the JS bundle.
 */
export async function sendAuthScopesRequest(scopes: string[], authType: PicoAuthType) {
  const native = requireAvailable('sendAuthScopesRequest');
  return wrapNativeCall(
    PKG,
    'sendAuthScopesRequest',
    native.sendAuthScopesRequest(scopes, authType)
  );
}

export async function logout(): Promise<void> {
  const native = requireAvailable('logout');
  await wrapNativeCall(PKG, 'logout', native.logout());
}
