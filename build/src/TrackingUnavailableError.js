"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TrackingUnavailableError = void 0;
const platform_service_common_1 = require("@expo-pico/platform-service-common");
const CODES = {
    'without-permission': platform_service_common_1.PicoErrorCode.PERMISSION_DENIED,
    'device-not-supported': platform_service_common_1.PicoErrorCode.NOT_SUPPORTED,
    'not-in-full-space': platform_service_common_1.PicoErrorCode.NOT_SUPPORTED,
    'not-spatial-platform': platform_service_common_1.PicoErrorCode.NOT_SUPPORTED,
    'sdk-not-linked': platform_service_common_1.PicoErrorCode.SERVICE_UNAVAILABLE,
    'native-module-unavailable': platform_service_common_1.PicoErrorCode.SERVICE_UNAVAILABLE,
    unknown: platform_service_common_1.PicoErrorCode.UNKNOWN,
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
class TrackingUnavailableError extends platform_service_common_1.PicoServiceError {
    constructor(packageName, methodName, supportState) {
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
exports.TrackingUnavailableError = TrackingUnavailableError;
//# sourceMappingURL=TrackingUnavailableError.js.map