import { PicoErrorCode, PicoServiceError } from '@expo-pico/platform-service-common';

import type { TrackingSupportState } from './types';

type UnavailableState = Exclude<TrackingSupportState, 'supported'>;

const CODES: Record<UnavailableState, PicoErrorCode> = {
  'without-permission': PicoErrorCode.PERMISSION_DENIED,
  'device-not-supported': PicoErrorCode.NOT_SUPPORTED,
  'not-in-full-space': PicoErrorCode.NOT_SUPPORTED,
  'not-spatial-platform': PicoErrorCode.NOT_SUPPORTED,
  'sdk-not-linked': PicoErrorCode.SERVICE_UNAVAILABLE,
  'native-module-unavailable': PicoErrorCode.SERVICE_UNAVAILABLE,
  unknown: PicoErrorCode.UNKNOWN,
};

/**
 * Thrown when a tracking call needs data the stream cannot supply.
 *
 * `code` is the family-wide error code. Several states share
 * `NOT_SUPPORTED`, so read {@linkcode TrackingUnavailableError.supportState}
 * to tell "not in Full Space" from "device not supported".
 *
 * @see {@linkcode TrackingSupportState}
 */
export class TrackingUnavailableError extends PicoServiceError {
  /** The state that blocked the call. Never `supported`. */
  readonly supportState: UnavailableState;

  constructor(packageName: string, methodName: string, supportState: UnavailableState) {
    super({
      code: CODES[supportState],
      packageName,
      methodName,
      message: `${packageName}: ${methodName}() cannot run while tracking is ${supportState}`,
    });
    this.supportState = supportState;
    Object.setPrototypeOf(this, TrackingUnavailableError.prototype);
  }
}
