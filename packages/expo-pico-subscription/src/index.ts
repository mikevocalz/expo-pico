import {
  guardService,
  wrapNativeCall,
  resolveHybridObject,
} from '@expo-pico/platform-service-common';
import { PicoSubscription, type SubscribeOptions } from './PicoSubscription.nitro';

export type {
  SubscriptionStatus,
  SubscriptionPeriodType,
  SubscriptionCancelReason,
  SubscriptionProduct,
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

/** The subscription state of every purchased SKU PPS reports one for. */
export async function getSubscriptions() {
  guardService(isSubscriptionAvailable(), PKG, 'getSubscriptions');
  return wrapNativeCall(PKG, 'getSubscriptions', native()!.getSubscriptions());
}

export async function getSubscriptionEntitlement(sku: string) {
  guardService(isSubscriptionAvailable(), PKG, 'getSubscriptionEntitlement');
  return wrapNativeCall(
    PKG,
    'getSubscriptionEntitlement',
    native()!.getSubscriptionEntitlement(sku)
  );
}

/** Opens the PICO purchase dialog for `options.sku`. Rejects with `PURCHASE_CANCELLED` when the user closes it. */
export async function subscribe(options: SubscribeOptions): Promise<void> {
  guardService(isSubscriptionAvailable(), PKG, 'subscribe');
  await wrapNativeCall(PKG, 'subscribe', native()!.subscribe(options));
}
