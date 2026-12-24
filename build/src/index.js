"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isSubscriptionAvailable = isSubscriptionAvailable;
exports.getSubscriptionSdkVersion = getSubscriptionSdkVersion;
exports.getSubscriptionProducts = getSubscriptionProducts;
exports.getSubscriptions = getSubscriptions;
exports.getSubscriptionEntitlement = getSubscriptionEntitlement;
exports.subscribe = subscribe;
const platform_service_common_1 = require("@expo-pico/platform-service-common");
const PicoSubscription_nitro_1 = require("./PicoSubscription.nitro");
const PKG = '@expo-pico/subscription';
function native() {
    return (0, platform_service_common_1.resolveHybridObject)('PicoSubscription', () => new PicoSubscription_nitro_1.PicoSubscription());
}
function isSubscriptionAvailable() {
    return native()?.available ?? false;
}
function getSubscriptionSdkVersion() {
    return native()?.sdkVersion ?? 'unavailable';
}
async function getSubscriptionProducts(skus) {
    (0, platform_service_common_1.guardService)(isSubscriptionAvailable(), PKG, 'getSubscriptionProducts');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'getSubscriptionProducts', native().getSubscriptionProducts(skus));
}
/** The subscription state of every purchased SKU PPS reports one for. */
async function getSubscriptions() {
    (0, platform_service_common_1.guardService)(isSubscriptionAvailable(), PKG, 'getSubscriptions');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'getSubscriptions', native().getSubscriptions());
}
async function getSubscriptionEntitlement(sku) {
    (0, platform_service_common_1.guardService)(isSubscriptionAvailable(), PKG, 'getSubscriptionEntitlement');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'getSubscriptionEntitlement', native().getSubscriptionEntitlement(sku));
}
/** Opens the PICO purchase dialog for `options.sku`. Rejects with `PURCHASE_CANCELLED` when the user closes it. */
async function subscribe(options) {
    (0, platform_service_common_1.guardService)(isSubscriptionAvailable(), PKG, 'subscribe');
    await (0, platform_service_common_1.wrapNativeCall)(PKG, 'subscribe', native().subscribe(options));
}
//# sourceMappingURL=index.js.map