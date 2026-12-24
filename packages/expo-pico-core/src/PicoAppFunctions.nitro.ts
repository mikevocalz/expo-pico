import { Android, type HybridObject } from 'react-native-nitro-modules';

import type { AppFunctionInvocation } from './AppFunctionInvocation';
import type { ListenerSubscription } from './ListenerSubscription';

/**
 * Receives calls to the Android App Functions this app declares with the
 * `appFunctions` option of the `@expo-pico/core` config plugin.
 *
 * App Functions are an Android 16 platform feature (`android.app.appfunctions`),
 * so they exist on PICO OS 6 and not on PICO OS 5. The platform binds the
 * app's `AppFunctionService` for each call, starting the process when it has
 * to, and the service forwards the call here.
 *
 * Android only. On other platforms the constructor throws.
 */
@Android({ language: 'kotlin', implementation: { className: 'HybridPicoAppFunctions' } })
export declare class PicoAppFunctions extends HybridObject {
  constructor();

  /**
   * True when the device runs Android 16 (API 36) or later, the first release
   * with the App Functions service. On older releases the platform never calls
   * this app, so listeners are valid and stay silent.
   */
  readonly isSupported: boolean;

  /**
   * Calls `listener` for every App Function call the platform makes to this
   * app. Calls that arrived before the first listener was added are delivered
   * to it as soon as it is added. Every listener receives every call; the
   * first one to settle it wins.
   */
  addOnInvocationListener(
    listener: (invocation: AppFunctionInvocation) => void
  ): ListenerSubscription;
}

export * from '#nitro/PicoAppFunctions';
