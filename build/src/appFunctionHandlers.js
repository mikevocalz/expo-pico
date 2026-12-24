"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.addAppFunctionHandlers = addAppFunctionHandlers;
const PicoAppFunctions_nitro_1 = require("./PicoAppFunctions.nitro");
const INVALID_ARGUMENT = 'INVALID_ARGUMENT:';
function failureOf(error) {
    const message = error instanceof Error ? error.message : String(error);
    return [message.startsWith(INVALID_ARGUMENT) ? 'INVALID_ARGUMENT' : 'UNKNOWN', message];
}
async function settle(invocation, handlers) {
    // An own-property check, so an id such as `toString` finds no inherited function.
    const handler = Object.prototype.hasOwnProperty.call(handlers, invocation.functionId)
        ? handlers[invocation.functionId]
        : undefined;
    if (handler === undefined) {
        invocation.fail('NOT_FOUND', `NOT_FOUND: no handler for ${invocation.functionId}.`);
        return;
    }
    try {
        const parameters = JSON.parse(invocation.parametersJson);
        const result = await handler(parameters);
        // `undefined` has no JSON form; a function that returns nothing answers null.
        invocation.respond(JSON.stringify(result === undefined ? null : result));
    }
    catch (error) {
        invocation.fail(...failureOf(error));
    }
}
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
function addAppFunctionHandlers(handlers) {
    let appFunctions;
    try {
        appFunctions = new PicoAppFunctions_nitro_1.PicoAppFunctions();
    }
    catch {
        return { remove: () => { } };
    }
    return appFunctions.addOnInvocationListener((invocation) => {
        // settle only rejects when the native respond or fail call itself throws.
        settle(invocation, handlers).catch((error) => {
            console.error(`[expo-pico-core] ${invocation.functionId} could not be settled.`, error);
        });
    });
}
//# sourceMappingURL=appFunctionHandlers.js.map