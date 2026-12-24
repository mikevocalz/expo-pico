import type { AppFunctionFailureCode } from './AppFunctionFailureCode';
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- resolves the {@linkcode} target below
import type { PicoAppFunctions } from './PicoAppFunctions.nitro';

/**
 * One call the platform made to a function this app declared, delivered to
 * listeners added with {@linkcode PicoAppFunctions.addOnInvocationListener}.
 *
 * Settle it once with {@linkcode AppFunctionInvocation.respond} or
 * {@linkcode AppFunctionInvocation.fail}. Calls after the first do nothing.
 * A call nobody settles fails on the native side after 30 seconds.
 */
export interface AppFunctionInvocation {
  /** The declared function id the caller asked for. */
  functionId: string;
  /**
   * The caller's parameters as a JSON object. A parameter with one value
   * arrives as that value and a parameter with several as an array.
   */
  parametersJson: string;
  /** The package the platform says made the call, such as `com.android.shell`. */
  callingPackage: string;
  /** Returns `resultJson`, a JSON document, to the caller as the return value. */
  respond: (resultJson: string) => void;
  /** Fails the call. The caller receives `message` with the platform code for `code`. */
  fail: (code: AppFunctionFailureCode, message: string) => void;
}
