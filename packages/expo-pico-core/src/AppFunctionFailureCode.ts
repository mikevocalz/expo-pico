// eslint-disable-next-line @typescript-eslint/no-unused-vars -- resolves the {@linkcode} target below
import type { AppFunctionInvocation } from './AppFunctionInvocation';

/**
 * Why an App Function call failed, passed to
 * {@linkcode AppFunctionInvocation.fail}. The names are the matching
 * `PicoErrorCode` values. The caller receives the platform's
 * `AppFunctionException` code for each: `INVALID_ARGUMENT` is 1001,
 * `NOT_FOUND` (this app has no handler for the function) is 1003 and
 * `UNKNOWN` is 3000.
 */
export type AppFunctionFailureCode = 'INVALID_ARGUMENT' | 'NOT_FOUND' | 'UNKNOWN';
