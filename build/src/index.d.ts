import { type SubscribeOptions } from './PicoSubscription.nitro';
export type { SubscriptionStatus, SubscriptionPeriodType, SubscriptionCancelReason, SubscriptionProduct, SubscriptionEntitlement, SubscribeOptions, } from './types';
export declare function isSubscriptionAvailable(): boolean;
export declare function getSubscriptionSdkVersion(): string;
export declare function getSubscriptionProducts(skus: string[]): Promise<import("./PicoSubscription.nitro").SubscriptionProduct[]>;
/** The subscription state of every purchased SKU PPS reports one for. */
export declare function getSubscriptions(): Promise<import("./PicoSubscription.nitro").SubscriptionEntitlement[]>;
export declare function getSubscriptionEntitlement(sku: string): Promise<import("./PicoSubscription.nitro").SubscriptionEntitlement>;
/** Opens the PICO purchase dialog for `options.sku`. Rejects with `PURCHASE_CANCELLED` when the user closes it. */
export declare function subscribe(options: SubscribeOptions): Promise<void>;
//# sourceMappingURL=index.d.ts.map