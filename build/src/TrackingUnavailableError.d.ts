import { PicoServiceError } from '@expo-pico/platform-service-common';
import type { TrackingSupportState } from './types';
type UnavailableState = Exclude<TrackingSupportState, 'supported'>;
/**
 * Thrown when a tracking call needs data the stream cannot supply.
 *
 * `code` is the family-wide error code. Several states share
 * `NOT_SUPPORTED`, so read {@linkcode TrackingUnavailableError.supportState}
 * to tell "not in Full Space" from "device not supported".
 *
 * @see {@linkcode TrackingSupportState}
 */
export declare class TrackingUnavailableError extends PicoServiceError {
    /** The state that blocked the call. Never `supported`. */
    readonly supportState: UnavailableState;
    constructor(packageName: string, methodName: string, supportState: UnavailableState);
}
export {};
//# sourceMappingURL=TrackingUnavailableError.d.ts.map