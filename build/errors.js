"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PicoServiceError = exports.PicoErrorCode = void 0;
exports.isPicoServiceError = isPicoServiceError;
exports.serviceUnavailableError = serviceUnavailableError;
exports.notImplementedError = notImplementedError;
exports.notSupportedError = notSupportedError;
exports.invalidArgumentError = invalidArgumentError;
exports.nativeRejectionError = nativeRejectionError;
exports.guardService = guardService;
exports.wrapNativeCall = wrapNativeCall;
/**
 * Shared error taxonomy for the expo-pico SDK family.
 *
 * Rules:
 * - SERVICE_UNAVAILABLE: the native module or required SDK service is unavailable.
 * - NOT_IMPLEMENTED: method exists but native wiring is not yet complete (seam pending)
 * - NOT_SUPPORTED: feature is unavailable on this OS version or target profile
 * - BILLING_UNAVAILABLE / PURCHASE_*: shared across expo-pico-iap and expo-pico-subscription
 * - CANCELLED: the user or the system cancelled a call that is not a purchase
 * - NOT_SIGNED_IN: the call needs a signed-in PICO user
 * - NOT_FOUND: the service has no record of the requested item
 * - All packages use these codes exclusively — no package-local raw Error is permitted
 */
exports.PicoErrorCode = {
    // ─── Service availability ──────────────────────────────────────────────────
    SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
    NOT_IMPLEMENTED: 'NOT_IMPLEMENTED',
    NOT_SUPPORTED: 'NOT_SUPPORTED',
    // ─── SDK lifecycle ────────────────────────────────────────────────────────
    INITIALIZATION_FAILED: 'INITIALIZATION_FAILED',
    // ─── Caller errors ────────────────────────────────────────────────────────
    INVALID_ARGUMENT: 'INVALID_ARGUMENT',
    PERMISSION_DENIED: 'PERMISSION_DENIED',
    // ─── Transport ────────────────────────────────────────────────────────────
    NETWORK_ERROR: 'NETWORK_ERROR',
    TIMEOUT: 'TIMEOUT',
    // ─── Billing (shared: expo-pico-iap + expo-pico-subscription) ─────────────
    BILLING_UNAVAILABLE: 'BILLING_UNAVAILABLE',
    PURCHASE_CANCELLED: 'PURCHASE_CANCELLED',
    PURCHASE_ALREADY_OWNED: 'PURCHASE_ALREADY_OWNED',
    PRODUCT_NOT_FOUND: 'PRODUCT_NOT_FOUND',
    // ─── Call outcome ─────────────────────────────────────────────────────────
    CANCELLED: 'CANCELLED',
    NOT_SIGNED_IN: 'NOT_SIGNED_IN',
    NOT_FOUND: 'NOT_FOUND',
    // ─── Fallback ─────────────────────────────────────────────────────────────
    UNKNOWN: 'UNKNOWN',
};
class PicoServiceError extends Error {
    constructor(params) {
        super(params.message);
        this.name = 'PicoServiceError';
        this.code = params.code;
        this.packageName = params.packageName;
        this.methodName = params.methodName;
        this.cause = params.cause;
        // Ensure correct prototype chain for instanceof checks
        Object.setPrototypeOf(this, PicoServiceError.prototype);
    }
}
exports.PicoServiceError = PicoServiceError;
function isPicoServiceError(err) {
    return err instanceof PicoServiceError;
}
// ─── Error factories ─────────────────────────────────────────────────────────
/**
 * Native module or SDK service not available in this build. Common causes:
 * mobile flavor active, an unavailable service on non-PICO hardware, or a
 * missing native module. Gradle resolves PPS dependencies during the Android
 * build. An unfinished native method must use NOT_IMPLEMENTED instead.
 * Thrown synchronously by guardService(), not by native bridge.
 */
function serviceUnavailableError(pkg, method) {
    return new PicoServiceError({
        code: exports.PicoErrorCode.SERVICE_UNAVAILABLE,
        packageName: pkg,
        methodName: method,
        message: `${pkg}: ${method}() requires the PICO Platform SDK, which is not present in this build`,
    });
}
/**
 * Method exists in public API but native wiring is not yet complete.
 * Used for explicit seams that are deferred by design, not by unavailability.
 */
function notImplementedError(pkg, method, docUrl) {
    return new PicoServiceError({
        code: exports.PicoErrorCode.NOT_IMPLEMENTED,
        packageName: pkg,
        methodName: method,
        message: `${pkg}: ${method}() is not yet implemented. See ${docUrl}`,
    });
}
/**
 * Feature is unsupported on this OS version, target profile, or device class.
 * Distinct from NOT_IMPLEMENTED — the feature may never be supported here.
 */
function notSupportedError(pkg, method, reason) {
    return new PicoServiceError({
        code: exports.PicoErrorCode.NOT_SUPPORTED,
        packageName: pkg,
        methodName: method,
        message: `${pkg}: ${method}() is not supported — ${reason}`,
    });
}
/** Caller passed an invalid argument. */
function invalidArgumentError(pkg, method, detail) {
    return new PicoServiceError({
        code: exports.PicoErrorCode.INVALID_ARGUMENT,
        packageName: pkg,
        methodName: method,
        message: `${pkg}: ${method}() invalid argument — ${detail}`,
    });
}
/**
 * Prefixes Kotlin puts at the start of a rejection message, and the code each
 * one means. A prefix that is already a `PicoErrorCode` name (`NOT_IMPLEMENTED`,
 * `SERVICE_UNAVAILABLE`, `CANCELLED`, `PURCHASE_CANCELLED`, ...) maps to itself
 * and needs no row. Add a row only for a native prefix with another name.
 */
const NATIVE_PREFIX_ALIASES = {
    // PPS 1.x has no such service or option, so the call can never work here.
    NOT_IN_PPS_1_0: exports.PicoErrorCode.NOT_SUPPORTED,
    UNSUPPORTED_FILTER: exports.PicoErrorCode.NOT_SUPPORTED,
    // The PPS native library did not load, so its enum values cannot be read.
    PPS_ENUM_UNAVAILABLE: exports.PicoErrorCode.SERVICE_UNAVAILABLE,
    UNKNOWN_SKU: exports.PicoErrorCode.PRODUCT_NOT_FOUND,
    ROOM_NOT_FOUND: exports.PicoErrorCode.NOT_FOUND,
    // The React host has no application context or foreground activity yet.
    NO_CONTEXT: exports.PicoErrorCode.INITIALIZATION_FAILED,
    NO_ACTIVITY: exports.PicoErrorCode.INITIALIZATION_FAILED,
    // The app manifest has no `pvr.app.id`, so the push client cannot register.
    PICO_APP_ID_MISSING: exports.PicoErrorCode.INITIALIZATION_FAILED,
    // PICO Spatial SDK tracking support states, from @expo-pico/spatial.
    NOT_IN_FULL_SPACE: exports.PicoErrorCode.NOT_SUPPORTED,
    DEVICE_NOT_SUPPORTED: exports.PicoErrorCode.NOT_SUPPORTED,
    NOT_SPATIAL_PLATFORM: exports.PicoErrorCode.NOT_SUPPORTED,
    WITHOUT_PERMISSION: exports.PicoErrorCode.PERMISSION_DENIED,
    SDK_NOT_LINKED: exports.PicoErrorCode.SERVICE_UNAVAILABLE,
};
/**
 * `PREFIX: detail`, optionally behind the Java class name. Nitro rejects a
 * Kotlin Promise with a plain Error whose message is the throwable's
 * `toString()`, so `IllegalStateException("NOT_SIGNED_IN: ...")` arrives as
 * `java.lang.IllegalStateException: NOT_SIGNED_IN: ...`.
 */
const NATIVE_PREFIX_PATTERN = /^(?:[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*: )?([A-Z][A-Z0-9_]*): /;
function codeFromNativeMessage(nativeMessage) {
    const prefix = NATIVE_PREFIX_PATTERN.exec(nativeMessage)?.[1];
    if (prefix === undefined)
        return exports.PicoErrorCode.UNKNOWN;
    if (Object.prototype.hasOwnProperty.call(NATIVE_PREFIX_ALIASES, prefix)) {
        return NATIVE_PREFIX_ALIASES[prefix];
    }
    if (Object.prototype.hasOwnProperty.call(exports.PicoErrorCode, prefix)) {
        return exports.PicoErrorCode[prefix];
    }
    return exports.PicoErrorCode.UNKNOWN;
}
/**
 * Normalizes a native module rejection into a typed PicoServiceError.
 * A recognized structured `code` wins. Without one, the code comes from the
 * prefix at the start of the native message (see `NATIVE_PREFIX_ALIASES`),
 * and anything else is UNKNOWN.
 */
function nativeRejectionError(pkg, method, nativeCode, nativeMessage) {
    const explicitCode = Object.prototype.hasOwnProperty.call(exports.PicoErrorCode, nativeCode)
        ? exports.PicoErrorCode[nativeCode]
        : exports.PicoErrorCode.UNKNOWN;
    const code = explicitCode === exports.PicoErrorCode.UNKNOWN ? codeFromNativeMessage(nativeMessage) : explicitCode;
    return new PicoServiceError({
        code,
        packageName: pkg,
        methodName: method,
        message: `${pkg}: ${method}() failed — ${nativeMessage}`,
    });
}
// ─── Guards ──────────────────────────────────────────────────────────────────
/**
 * Throws SERVICE_UNAVAILABLE synchronously if the service is not available.
 * Call at the top of every public method (sync and async) before touching native.
 */
function guardService(isAvailable, pkg, method) {
    if (!isAvailable)
        throw serviceUnavailableError(pkg, method);
}
/**
 * Wraps a native Promise, normalizing any rejection into a PicoServiceError.
 * Every async method that calls into native must use this wrapper — never
 * catch native rejections inline.
 */
function wrapNativeCall(pkg, method, call) {
    return call.catch((err) => {
        throw nativeRejectionError(pkg, method, err?.code ?? 'UNKNOWN', err?.message ?? 'Unknown native error');
    });
}
