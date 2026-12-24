# expo-pico-iap

[![PPS 1.x bridged](https://img.shields.io/badge/PPS_1.x-bridged-1F6F3F?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

PICO store in-app purchase APIs for Expo apps.

> Part of the [`expo-pico`](https://github.com/mikevocalz/expo-pico) package family.

## Requires a signed-in PICO account

Purchases resolve against the signed-in account, so sign in with `@expo-pico/account`
first. This package does not import it. What PPS answers without a signed-in account has not been checked on a headset. A call PPS fails rejects with the PPS error.

```bash
yarn add "github:mikevocalz/expo-pico#release/core" "github:mikevocalz/expo-pico#release/platform-service-common" "github:mikevocalz/expo-pico#release/account" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

```ts
import { login, isAccountAvailable } from '@expo-pico/account';

if (isAccountAvailable()) {
  await login(); // connect the PICO account before calling into this package
}
```

## Status

- Maturity: alpha
- PICO Platform Service SDK (PPS) linkage: `IapClient` from `com.pico.pps:platform-service-iap:1.1.2` resolves from PICO's public Maven repository during the Gradle build of the `pico` and `dual` variants, through the `@expo-pico/core` config plugin. No local AAR is needed. Calls reject with `SERVICE_UNAVAILABLE` on the `mobile` flavor and on non-PICO hardware.
- Platform: Android only.
- Runtime target: PICO headsets, with a signed-in PICO account. Not yet run on one.

## Install

```bash
yarn add "github:mikevocalz/expo-pico#release/core" "github:mikevocalz/expo-pico#release/platform-service-common" "github:mikevocalz/expo-pico#release/iap" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

## Configure

IAP needs four identity values: `picoAppId`, `picoAppKey`, `picoMerchantId` and `picoPayKey`. `expo-pico-doctor` reports the warning `iap.partial-identity` when only one of `picoMerchantId` and `picoPayKey` is set for a region.

The `@expo-pico/iap` plugin declares the `com.picovr.payment.BILLING` permission.

```ts
// app.config.ts
export default {
  plugins: [
    [
      '@expo-pico/core',
      {
        platformService: {
          picoAppId: process.env.PICO_PLATFORM_APP_ID,
          picoAppKey: process.env.PICO_PLATFORM_APP_KEY,
          // Both required for IAP. Doctor warns on partial identity.
          picoMerchantId: process.env.PICO_MERCHANT_ID,
          picoPayKey: process.env.PICO_PAY_KEY,
          // Optional: Global-region pair. Ships `_foreign` string resources.
          foreign: {
            picoMerchantId: process.env.PICO_MERCHANT_ID_FOREIGN,
            picoPayKey: process.env.PICO_PAY_KEY_FOREIGN,
          },
        },
        buildVariant: 'pico',
        xrMode: 'pico-os5',
      },
    ],
    '@expo-pico/iap',
  ],
};
```

Then: `npx expo prebuild --clean`.

## Usage

```ts
import {
  isIapAvailable,
  getProducts,
  getPurchaseHistory,
  consumePurchase,
  purchase,
} from '@expo-pico/iap';
import { hasIapIdentity } from '@expo-pico/core';

async function buyCurrency() {
  if (!hasIapIdentity() || !isIapAvailable()) {
    throw new Error(
      'IAP not wired. Check platformService.picoMerchantId / picoPayKey in app.config.'
    );
  }

  const products = await getProducts(['gold_1000', 'gold_5000']);
  console.log('Available:', products);

  // Opens the PICO purchase dialog. Rejects with PURCHASE_CANCELLED when the
  // user closes it.
  const purchased = await purchase('gold_1000');

  // Verify purchased.purchaseId with your server before granting anything,
  // then consume by SKU so the product can be bought again.
  await consumePurchase(purchased.sku);
}
```

## API

| Function                  | PPS call                                                         | Result                                                                                                                                       |
| ------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `isIapAvailable()`        | `PicoIapClient.getIapClient(context)`                            | `true` when the client resolves.                                                                                                             |
| `getIapSdkVersion()`      | none                                                             | The pinned artifact version. `''` when the PPS classes are not on the classpath, `'unavailable'` when the native module is not in the build. |
| `getProducts(skus)`       | `IapClient.getProductList(skus, bodyParams)`, every page         | `IapProduct[]`.                                                                                                                              |
| `purchase(sku)`           | `getProductList`, then `IapClient.purchaseProduct(Product, Map)` | The `IapPurchase` PPS returns. Rejects with `PRODUCT_NOT_FOUND` or `PURCHASE_CANCELLED`.                                                     |
| `consumePurchase(sku)`    | `IapClient.consumeProduct(sku)`                                  | `void`. `ConsumeProductResponse` has no fields.                                                                                              |
| `getPurchaseHistory()`    | `IapClient.getPurchasedProductList(bodyParams)`, every page      | `IapPurchase[]`.                                                                                                                             |
| `isProductPurchased(sku)` | `IapClient.queryProductPurchaseStatus(sku)`                      | `boolean`.                                                                                                                                   |

`IapProduct` is `{ sku, title?, description?, formattedPrice?, price?, priceMicros?, currency?, isContinuous? }`.
`IapPurchase` is `{ sku, purchaseId?, grantTime?, expirationTime?, outerId?, orderComment? }`.
Every optional field is absent when PPS sent none. `priceMicros` is `price` times
one million and is absent when `price` does not parse.

Both list calls read page by page: the response carries `hasMore` and a
`bodyParams` cursor, and the bridge keeps calling until `hasMore` is not true.

## Removed in 3.0

3.0 is the pending major version; see [Migrating to 3.0](../../docs/MIGRATING-TO-3.0.md).

| Removed API                            | Why                                                                                                            | Use instead                                    |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `consumePurchase(purchaseId)`          | The 1.1.2 client sends its argument as `CommonProductRequest.sku`, so a purchase id was the wrong value.       | `consumePurchase(sku)`, which resolves `void`. |
| `ConsumeResult`                        | Its `sku` was an empty string and `consumedAtMs` was the device clock. `ConsumeProductResponse` has no fields. | Nothing. The call resolving is the result.     |
| `PurchaseResult`                       | `purchase()` resolves the `IapPurchase` PPS returns.                                                           | `IapPurchase`.                                 |
| `IapPurchase.orderId`, `purchaseToken` | Both were copies of `purchaseId`.                                                                              | `purchaseId`.                                  |
| `IapPurchase.purchasedAtMs`            | It is now the value PPS sends, with no unit conversion.                                                        | `grantTime`.                                   |
| `IapPurchase.isConsumed`               | PPS has no such field. The bridge hard-coded `false`.                                                          | Nothing.                                       |
| `IapProduct.type`, `IapProductType`    | `'consumable'` was a guess from `isContinuous`.                                                                | `isContinuous`.                                |

### Changed in 3.0

- `IapProduct.title`, `description`, `formattedPrice`, `priceMicros` and
  `currency` are optional. They used to read `''` or `0` when PPS sent nothing.
- New `IapProduct.price`, the decimal string PPS sends, and optional
  `IapPurchase.expirationTime`, `outerId` and `orderComment`.
- `getProducts()` and `getPurchaseHistory()` read every page.

## Runtime diagnostics

```ts
import { getPlatformSdkProbe, hasIapIdentity } from '@expo-pico/core';

const probe = await getPlatformSdkProbe();
console.log({
  iapLive: probe.iap,
  identityWired: hasIapIdentity(),
});
```

## Native artifacts

This package needs `com.pico.pps:platform-service-iap` on the Android classpath and compiles against
it as `compileOnly`. `@expo-pico/core` declares every `com.pico.pps`
coordinate once, in the app module, so installing this package next to other
`@expo-pico/*` packages never produces a second declaration of the same
artifact.

`platform-service-iap` is shared with `@expo-pico/subscription`. Installing both emits one line.

See [docs/PPS-ARTIFACTS.md](https://github.com/mikevocalz/expo-pico/blob/main/docs/PPS-ARTIFACTS.md)
for the full artifact list and the two cases that can still duplicate
(a vendored AAR shadowing the Maven copy, and version skew).

## Limitations

- `purchase()` always opens the PICO purchase dialog. PPS has no purchase call
  without it.
- `purchase()` sends an empty extras map. The client reads six keys from it
  (`key_order_comment`, `key_user_unique_id`, `key_iap_item_id` and three
  `key_custom_*` text keys) and this package exposes none of them yet.
- `grantTime` and `expirationTime` are passed through as PPS sends them. The
  artifact does not state their unit, and it has not been read on a headset.
- `Product.addonsType`, `periodType` and the trial fields are not exposed here.
  [`expo-pico-subscription`](../expo-pico-subscription) reads the period and
  trial fields.
- A product or purchase PPS returns without a SKU is left out of the lists.
- Receipt verification is your server's job. This package does not do it.
- Not run on a headset.

## Links

- Top-level [README](https://github.com/mikevocalz/expo-pico#readme)
- Sibling: [`expo-pico-subscription`](../expo-pico-subscription)
