import {
  guardService,
  wrapNativeCall,
  resolveHybridObject,
} from '@expo-pico/platform-service-common';
import { PicoIap } from './PicoIap.nitro';

export type { IapProduct, IapPurchase } from './types';

const PKG = '@expo-pico/iap';

function native(): PicoIap | null {
  return resolveHybridObject('PicoIap', () => new PicoIap());
}

export function isIapAvailable(): boolean {
  return native()?.available ?? false;
}

export function getIapSdkVersion(): string {
  return native()?.sdkVersion ?? 'unavailable';
}

export async function getProducts(skus: string[]) {
  guardService(isIapAvailable(), PKG, 'getProducts');
  return wrapNativeCall(PKG, 'getProducts', native()!.getProducts(skus));
}

/** Consumes the purchased product `sku` so it can be bought again. */
export async function consumePurchase(sku: string): Promise<void> {
  guardService(isIapAvailable(), PKG, 'consumePurchase');
  await wrapNativeCall(PKG, 'consumePurchase', native()!.consumePurchase(sku));
}

export async function getPurchaseHistory() {
  guardService(isIapAvailable(), PKG, 'getPurchaseHistory');
  return wrapNativeCall(PKG, 'getPurchaseHistory', native()!.getPurchaseHistory());
}

export async function isProductPurchased(sku: string) {
  guardService(isIapAvailable(), PKG, 'isProductPurchased');
  return wrapNativeCall(PKG, 'isProductPurchased', native()!.isProductPurchased(sku));
}

/** Opens the PICO purchase dialog for `sku`. Rejects with `PURCHASE_CANCELLED` when the user closes it. */
export async function purchase(sku: string) {
  guardService(isIapAvailable(), PKG, 'purchase');
  return wrapNativeCall(PKG, 'purchase', native()!.purchase(sku));
}
