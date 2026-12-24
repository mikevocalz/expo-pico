import { type HybridObject } from 'react-native-nitro-modules';
/**
 * The PPS `SubscriptionStatus` enum, member for member. PICO publishes no
 * description of what each state means for access.
 */
export type SubscriptionStatus = 'default' | 'valid' | 'invalid' | 'grace-period' | 'pause' | 'expired' | 'cancel';
/** The PPS `PeriodType` enum, member for member. */
export type SubscriptionPeriodType = 'invalid' | 'none' | 'hour' | 'day' | 'week' | 'month' | 'quarter' | 'year';
/** The PPS `SubscriptionCancelReason` enum, member for member. */
export type SubscriptionCancelReason = 'default' | 'user-cancels-expiration' | 'deductionfailed-expired' | 'no-main-application-interest';
/**
 * A renewing product, as the PPS `Product` message describes it.
 *
 * An optional field is absent when PPS sent none.
 */
export interface SubscriptionProduct {
    sku: string;
    /** `Product.name`. */
    title?: string;
    description?: string;
    /** Display price with its currency symbol, as PPS formats it. */
    formattedPrice?: string;
    /** `Product.price`: a decimal string in major currency units, such as `"9.99"`. */
    price?: string;
    /** `price` times one million. Absent when `price` is absent or does not parse. */
    priceMicros?: number;
    /** `Product.originalPrice`, as PPS sends it. */
    originalPrice?: string;
    currency?: string;
    /** `Product.periodType`: an integer. The artifact publishes no names for its values. */
    periodType?: number;
    /** `Product.trialPeriodUnit`: an integer. The artifact publishes no names for its values. */
    trialPeriodUnit?: number;
    /** `Product.trialPeriodValue`: the trial length, counted in `trialPeriodUnit`. */
    trialPeriodValue?: number;
}
/**
 * What PPS reports for one subscription SKU: the
 * `QueryProductSubscriptionStatusResponse` message.
 *
 * An optional field is absent when PPS sent none, or sent an enum value this
 * artifact version does not know.
 */
export interface SubscriptionEntitlement {
    sku: string;
    status?: SubscriptionStatus;
    periodType?: SubscriptionPeriodType;
    cancelReason?: SubscriptionCancelReason;
    /** `startTime`, as PPS sends it. The artifact does not state the unit. */
    startTime?: number;
    /** `endTime`, as PPS sends it. The artifact does not state the unit. */
    endTime?: number;
    /** The developer-side id configured for the product. */
    outerId?: string;
    isFreeTrial?: boolean;
    /** `nextPeriod`, as PPS sends it. The artifact does not say what it counts. */
    nextPeriod?: number;
}
export interface SubscribeOptions {
    sku: string;
}
/**
 * PICO subscriptions, which PPS serves through its IAP client.
 *
 * Android only: PICO OS is Android. On other platforms `new PicoSubscription()` throws,
 * and the package's resolver turns that into its native-absent default.
 */
export declare class PicoSubscription extends HybridObject {
    constructor();
    /** False when the PICO IAP service is not in this build. */
    readonly available: boolean;
    readonly sdkVersion: string;
    /**
     * The renewing products among `skus`, read page by page until PPS reports
     * no more. A SKU whose product is not renewing is left out.
     */
    getSubscriptionProducts(skus: string[]): Promise<SubscriptionProduct[]>;
    /**
     * The subscription state of every SKU the signed-in user has purchased,
     * leaving out SKUs PPS reports no state for (absent or `'default'`).
     *
     * PPS has no call that lists subscriptions, so this reads the whole
     * purchased-product list and then asks for each SKU's state, one call per
     * SKU.
     */
    getSubscriptions(): Promise<SubscriptionEntitlement[]>;
    /** The subscription state PPS reports for `sku`. */
    getSubscriptionEntitlement(sku: string): Promise<SubscriptionEntitlement>;
    /**
     * Opens the PICO purchase dialog for `options.sku`.
     *
     * @throws `PRODUCT_NOT_FOUND` when no product is published for the SKU.
     * @throws `PURCHASE_CANCELLED` when the user closes the dialog.
     */
    subscribe(options: SubscribeOptions): Promise<void>;
}
export * from '#nitro/PicoSubscription';
//# sourceMappingURL=PicoSubscription.nitro.d.ts.map