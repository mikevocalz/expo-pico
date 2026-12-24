import {
  guardService,
  wrapNativeCall,
  resolveHybridObject,
} from '@expo-pico/platform-service-common';
import { PicoSubscription, type SubscribeOptions } from './PicoSubscription.nitro';

export type {
  SubscriptionPeriod,
  EntitlementStatus,
  SubscriptionProduct,
  ActiveSubscription,
  SubscriptionEntitlement,
  SubscribeOptions,
} from './types';

const PKG = '@expo-pico/subscription';

function native(): PicoSubscription | null {
  return resolveHybridObject('PicoSubscription', () => new PicoSubscription());
}

export function isSubscriptionAvailable(): boolean {
  return native()?.available ?? false;
}

export function getSubscriptionSdkVersion(): string {
  return native()?.sdkVersion ?? 'unavailable';
}

export async function getSubscriptionProducts(skus: string[]) {
  guardService(isSubscriptionAvailable(), PKG, 'getSubscriptionProducts');
  return wrapNativeCall(PKG, 'getSubscriptionProducts', native()!.getSubscriptionProducts(skus));
}

export async function getActiveSubscriptions() {
  guardService(isSubscriptionAvailable(), PKG, 'getActiveSubscriptions');
  return wrapNativeCall(PKG, 'getActiveSubscriptions', native()!.getActiveSubscriptions());
}

export async function getSubscriptionEntitlement(sku: string) {
  guardService(isSubscriptionAvailable(), PKG, 'getSubscriptionEntitlement');
  return wrapNativeCall(
    PKG,
    'getSubscriptionEntitlement',
    native()!.getSubscriptionEntitlement(sku)
  );
}

/** Opens the PICO purchase dialog for `options.sku`. Rejects with `PURCHASE_CANCELLED` when the user backs out. */
export async function subscribe(options: SubscribeOptions): Promise<void> {
  guardService(isSubscriptionAvailable(), PKG, 'subscribe');
  await wrapNativeCall(PKG, 'subscribe', native()!.subscribe(options));
}
