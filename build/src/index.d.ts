export type { IapProduct, IapPurchase } from './types';
export declare function isIapAvailable(): boolean;
export declare function getIapSdkVersion(): string;
export declare function getProducts(skus: string[]): Promise<import("./PicoIap.nitro").IapProduct[]>;
/** Consumes the purchased product `sku` so it can be bought again. */
export declare function consumePurchase(sku: string): Promise<void>;
export declare function getPurchaseHistory(): Promise<import("./PicoIap.nitro").IapPurchase[]>;
export declare function isProductPurchased(sku: string): Promise<boolean>;
/** Opens the PICO purchase dialog for `sku`. Rejects with `PURCHASE_CANCELLED` when the user closes it. */
export declare function purchase(sku: string): Promise<import("./PicoIap.nitro").IapPurchase>;
//# sourceMappingURL=index.d.ts.map