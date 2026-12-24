import type { ListenerSubscription } from './ListenerSubscription';
/**
 * Implements one declared App Function. Receives the caller's parameters and
 * returns the value to send back, which must survive `JSON.stringify`.
 *
 * Throw an `Error` whose message starts with `INVALID_ARGUMENT:` to reject
 * bad parameters; any other error reaches the caller as `UNKNOWN`.
 *
 * @see {@linkcode addAppFunctionHandlers}
 */
export type AppFunctionHandler = (parameters: Record<string, unknown>) => unknown;
/**
 * Answers App Function calls with `handlers`, keyed by the function ids
 * declared in the `appFunctions` plugin option. Call it at module scope in the
 * app entry file: the platform can start the app only to run a function, and
 * no screen mounts in that case.
 *
 * A call for an id without a handler fails with `NOT_FOUND`. A handler may be
 * async. On a build without the native library (iOS, web) nothing can call
 * the app, so the returned subscription does nothing.
 *
 * @example
 * ```ts
 * addAppFunctionHandlers({
 *   getRuntimeInfo: () => ({ xrMode: getPicoXrMode() }),
 * });
 * ```
 */
export declare function addAppFunctionHandlers(handlers: Readonly<Record<string, AppFunctionHandler>>): ListenerSubscription;
//# sourceMappingURL=appFunctionHandlers.d.ts.map