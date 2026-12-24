# expo-pico-subscription

[![PPS 1.x bridged](https://img.shields.io/badge/PPS_1.x-bridged-1F6F3F?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

PICO subscriptions for Expo apps. Reads renewing products, opens the purchase
dialog for one, and reads the subscription state PPS reports for a SKU. PPS
serves all three through its IAP client.

> Part of the [`expo-pico`](https://github.com/mikevocalz/expo-pico) package family.

## Requires a signed-in PICO account

Entitlements are per-account, so sign in with `@expo-pico/account`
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
- Runtime target: PICO headsets, New Architecture. Not yet run on one.

## Runtime diagnostics

To check whether the `subscription` SDK class is on the classpath at runtime:

```ts
import { getPlatformSdkProbe, isPlatformSdkPresent } from '@expo-pico/core';

if (isPlatformSdkPresent()) {
  const probe = await getPlatformSdkProbe();
  console.log('subscription SDK present:', probe.subscription);
}
```

Or run `npx expo-pico-doctor --fail-on-warning` before prebuild to catch misconfigs early.

## Install

```sh
yarn add "github:mikevocalz/expo-pico#release/core" "github:mikevocalz/expo-pico#release/platform-service-common" "github:mikevocalz/expo-pico#release/subscription" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

Add the plugin to `app.config.ts`:

```ts
plugins: [
  ['@expo-pico/core', { ... }],
  '@expo-pico/subscription',
]
```

The plugin declares the `com.picovr.payment.BILLING` permission. `@expo-pico/iap`
declares the same one, and with both installed it is written once.

## API

```ts
import {
  isSubscriptionAvailable,
  getSubscriptionProducts,
  subscribe,
  getSubscriptionEntitlement,
  getSubscriptions,
} from '@expo-pico/subscription';
```

| Function                          | PPS call                                                                                           | Result                                                                                                                                       |
| --------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `isSubscriptionAvailable()`       | `PicoIapClient.getIapClient(context)`                                                              | `true` when the client resolves.                                                                                                             |
| `getSubscriptionSdkVersion()`     | none                                                                                               | The pinned artifact version. `''` when the PPS classes are not on the classpath, `'unavailable'` when the native module is not in the build. |
| `getSubscriptionProducts(skus)`   | `IapClient.getProductList(skus, bodyParams)`, every page                                           | The products with `isContinuous` set, as `SubscriptionProduct[]`.                                                                            |
| `subscribe({ sku })`              | `getProductList`, then `IapClient.purchaseProduct(Product, Map)`                                   | `void`. Rejects with `PRODUCT_NOT_FOUND` or `PURCHASE_CANCELLED`.                                                                            |
| `getSubscriptionEntitlement(sku)` | `IapClient.queryProductSubscriptionStatus(sku)`                                                    | `SubscriptionEntitlement`.                                                                                                                   |
| `getSubscriptions()`              | `IapClient.getPurchasedProductList(bodyParams)`, every page, then one status call per distinct SKU | `SubscriptionEntitlement[]`, without SKUs PPS reports no state for.                                                                          |

### Check entitlement

```ts
const entitlement = await getSubscriptionEntitlement('premium_monthly');
if (entitlement.status === 'valid' || entitlement.status === 'grace-period') {
  // unlock premium features
}
```

`SubscriptionEntitlement` is the PPS status response field for field:

| Field          | PPS field      | Notes                                                                                                   |
| -------------- | -------------- | ------------------------------------------------------------------------------------------------------- |
| `sku`          | `sku`          | The SKU you asked for when PPS names none.                                                              |
| `status`       | `status`       | `'default' \| 'valid' \| 'invalid' \| 'grace-period' \| 'pause' \| 'expired' \| 'cancel'`               |
| `periodType`   | `periodType`   | `'invalid' \| 'none' \| 'hour' \| 'day' \| 'week' \| 'month' \| 'quarter' \| 'year'`                    |
| `cancelReason` | `cancelReason` | `'default' \| 'user-cancels-expiration' \| 'deductionfailed-expired' \| 'no-main-application-interest'` |
| `startTime`    | `startTime`    | As sent. The artifact does not state the unit.                                                          |
| `endTime`      | `endTime`      | As sent. The artifact does not state the unit.                                                          |
| `outerId`      | `outerID`      | The developer-side id configured for the product.                                                       |
| `isFreeTrial`  | `IsFreeTrial`  |                                                                                                         |
| `nextPeriod`   | `nextPeriod`   | As sent. The artifact does not say what it counts.                                                      |

Every field but `sku` is absent when PPS sent none. The three unions list the
members of the PPS enums in the 1.1.2 artifact, lowercased; a value outside
them arrives as absent.

`SubscriptionProduct` is `{ sku, title?, description?, formattedPrice?, price?,
priceMicros?, originalPrice?, currency?, periodType?, trialPeriodUnit?,
trialPeriodValue? }`. `periodType` and `trialPeriodUnit` are integers here:
`Product` types them as `Integer` with no enum beside them.

### Subscribe

```ts
await subscribe({ sku: 'premium_monthly' });
const entitlement = await getSubscriptionEntitlement('premium_monthly');
```

`subscribe()` resolves with nothing once the PICO purchase dialog completes and
rejects with `PURCHASE_CANCELLED` when the user closes it. Read the entitlement
afterwards.

### Manage or cancel

The app cannot cancel a subscription. `IapClient` in
`com.pico.pps:platform-service-iap:1.1.2` has seven methods (`getProductList`,
two `purchaseProduct` overloads, `queryProductPurchaseStatus`,
`getPurchasedProductList`, `consumeProduct`, `queryProductSubscriptionStatus`)
and none of them cancels. The user manages and cancels subscriptions in the
PICO Store, which `launchStore()` from `@expo-pico/social` opens:

```ts
import { launchStore } from '@expo-pico/social';

await launchStore();
```

`cancelSubscription()` was removed in 3.0 because it rejected on every call.
Replace it with a "Manage subscription" button that calls `launchStore()`, then
re-read `getSubscriptionEntitlement(sku)` when the app returns to the
foreground.

Types: `SubscriptionProduct`, `SubscriptionEntitlement`, `SubscriptionStatus`,
`SubscriptionPeriodType`, `SubscriptionCancelReason`, `SubscribeOptions`.

## Removed in 3.0

3.0 is the pending major version; see [Migrating to 3.0](../../docs/MIGRATING-TO-3.0.md).

| Removed API                                                         | Why                                                                                                   | Use instead                                                                                                            |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `cancelSubscription()`                                              | `IapClient` has no cancel call. The method rejected on every call.                                    | `launchStore()` from `@expo-pico/social`, then re-read `getSubscriptionEntitlement(sku)`.                              |
| `getActiveSubscriptions()`                                          | Renamed. The result includes expired and cancelled subscriptions.                                     | `getSubscriptions()`, which resolves `SubscriptionEntitlement[]`. Filter on `status`.                                  |
| `EntitlementStatus`                                                 | Replaced by the PPS enum, member for member. `'not-subscribed'` merged PPS's `default` and `invalid`. | `SubscriptionStatus`: `active` is `valid`, `in-grace` is `grace-period`, `paused` is `pause`, `cancelled` is `cancel`. |
| `ActiveSubscription`, `SubscriptionEntitlement.currentSubscription` | `SubscriptionEntitlement` is flat.                                                                    | The fields on `SubscriptionEntitlement`.                                                                               |
| `currentPeriodStartMs`, `currentPeriodEndMs`, `expiresAtMs`         | They multiplied the PPS value by 1000, an assumption about its unit.                                  | `startTime` and `endTime`, as PPS sends them.                                                                          |
| `orderId`, `purchaseToken`                                          | Both were `outerID`.                                                                                  | `outerId`.                                                                                                             |
| `autoRenewing`                                                      | It was `nextPeriod > 0`, a guess.                                                                     | `nextPeriod`.                                                                                                          |
| `SubscriptionPeriod`, `SubscriptionProduct.period`                  | The mapping turned every unknown period into `'monthly'`.                                             | `periodType`.                                                                                                          |
| `SubscriptionProduct.trialDays`, `introductoryFormattedPrice`       | Renamed to the fields PPS sends.                                                                      | `trialPeriodUnit` and `trialPeriodValue`; `originalPrice`.                                                             |
| `SubscribeOptions.promoCode`                                        | The 1.1.2 client reads no `promoCode` key from the purchase extras, so the option did nothing.        | Nothing.                                                                                                               |

### Changed in 3.0

- `SubscriptionProduct.title`, `description`, `formattedPrice`, `priceMicros`
  and `currency` are optional. They used to read `''` or `0` when PPS sent
  nothing.
- New `SubscriptionEntitlement.periodType`, `cancelReason` and `isFreeTrial`.
- `getSubscriptions()` reads every page of the purchase list.

## Limitations

- The app cannot cancel, pause or change a subscription. See
  [Manage or cancel](#manage-or-cancel).
- `getSubscriptions()` makes one status call per purchased SKU, because PPS
  has no call that lists subscriptions.
- PICO publishes no description of what each `status` means for access. Decide
  which members unlock content in your app, and confirm on a headset.
- `startTime`, `endTime` and `nextPeriod` are passed through as PPS sends them.
  Their units have not been read on a headset.
- Not run on a headset.

## Subscription vs IAP

| Concern                                | Package                  |
| -------------------------------------- | ------------------------ |
| Consumable/durable one-time purchase   | `expo-pico-iap`          |
| Recurring billing + entitlement period | `expo-pico-subscription` |

## Requirements

- `@expo-pico/core >= 2.0.0` (peer)
- Expo SDK 58 or 59
- New Architecture
- Android only

## Native artifacts

This package needs `com.pico.pps:platform-service-iap` on the Android classpath and compiles against
it as `compileOnly`. `@expo-pico/core` declares every `com.pico.pps`
coordinate once, in the app module, so installing this package next to other
`@expo-pico/*` packages never produces a second declaration of the same
artifact.

`platform-service-iap` is shared with `@expo-pico/iap`. Installing both emits one line.

See [docs/PPS-ARTIFACTS.md](https://github.com/mikevocalz/expo-pico/blob/main/docs/PPS-ARTIFACTS.md)
for the full artifact list and the two cases that can still duplicate
(a vendored AAR shadowing the Maven copy, and version skew).

## Links

- Top-level [README](https://github.com/mikevocalz/expo-pico#readme)
