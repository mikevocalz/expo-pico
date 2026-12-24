import { type HybridObject } from 'react-native-nitro-modules';
/**
 * A product, as the PPS `Product` message describes it.
 *
 * An optional field is absent when PPS sent none.
 */
export interface IapProduct {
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
    currency?: string;
    /** `Product.isContinuous`: true for a product that renews. */
    isContinuous?: boolean;
}
/**
 * A purchase, as the PPS `PurchasedProduct` message describes it.
 *
 * An optional field is absent when PPS sent none.
 */
export interface IapPurchase {
    sku: string;
    /** `PurchasedProduct.purchaseId`. */
    purchaseId?: string;
    /** `PurchasedProduct.grantTime`, as PPS sends it. The artifact does not state the unit. */
    grantTime?: number;
    /** `PurchasedProduct.expirationTime`, as PPS sends it. The artifact does not state the unit. */
    expirationTime?: number;
    /** The developer-side id configured for the product. */
    outerId?: string;
    orderComment?: string;
}
/**
 * PICO in-app purchases.
 *
 * Android only: PICO OS is Android. On other platforms `new PicoIap()` throws,
 * and the package's resolver turns that into its native-absent default.
 */
export declare class PicoIap extends HybridObject {
    constructor();
    /** False when the PICO IAP service is not in this build. */
    readonly available: boolean;
    readonly sdkVersion: string;
    /**
     * Products published for `skus`, read page by page until PPS reports no
     * more. A product PPS returns without a SKU is left out.
     */
    getProducts(skus: string[]): Promise<IapProduct[]>;
    /**
     * Consumes the purchased product `sku` so it can be bought again.
     *
     * @throws when PPS rejects the call, for example for a SKU the user does not own.
     */
    consumePurchase(sku: string): Promise<void>;
    /**
     * The signed-in user's purchased products, read page by page until PPS
     * reports no more.
     */
    getPurchaseHistory(): Promise<IapPurchase[]>;
    /**
     * Opens the PICO purchase dialog for `sku` and resolves with the purchase
     * PPS returns.
     *
     * @throws `PRODUCT_NOT_FOUND` when no product is published for `sku`.
     * @throws `PURCHASE_CANCELLED` when the user closes the dialog.
     */
    purchase(sku: string): Promise<IapPurchase>;
    /** Whether the signed-in user owns `sku`, without reading the purchase list. */
    isProductPurchased(sku: string): Promise<boolean>;
}
export * from '#nitro/PicoIap';
//# sourceMappingURL=PicoIap.nitro.d.ts.map