# expo-pico-subscription

[![live](https://img.shields.io/badge/PPS_1.x-live-1F6F3F?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

PICO platform subscription billing and entitlement for Expo apps.

> Part of the [`expo-pico`](https://github.com/mikevocalz/expo-pico) package family.

## Requires a signed-in PICO account

`@expo-pico/account` is a runtime prerequisite for this package — entitlements are per-account. It is
**not** a code-level import, so nothing here fails to compile without it; calls
simply return no data or `SERVICE_UNAVAILABLE` until a PICO account is connected.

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
- PICO Platform Service SDK (PPS) linkage: live on `picoDebug` builds. `IapClient` from `com.pico.pps:platform-service-iap:1.1.2` is pulled automatically from the public Bytedance Maven repo by `expo-pico-core`'s plugin, so no AAR drop is needed. Bridge methods only return `SERVICE_UNAVAILABLE` on the `mobile` flavor, on non-PICO hardware, or if Gradle was offline at prebuild time.
- Platform: Android only.
- Runtime target: PICO OS 6 (PICO 4, 4 Ultra, Swan), New Architecture.

## Runtime diagnostics

To check whether the `subscription` SDK surface is live at runtime:

```ts
import { getPlatformSdkProbe, isPlatformSdkPresent } from '@expo-pico/core';

if (isPlatformSdkPresent()) {
  const probe = await getPlatformSdkProbe();
  console.log('subscription SDK live:', probe.subscription);
}
```

Or run `npx expo-pico-doctor --fail-on-warning` before prebuild to catch misconfigs early.

Reads renewing products, opens the purchase dialog for one, and reads the
subscription state PPS reports for a SKU. PPS serves all three through its IAP
client; this package is the subscription-shaped view of it.

## Installation

```sh
yarn add "github:mikevocalz/expo-pico#release/core" "github:mikevocalz/expo-pico#release/platform-service-common" "github:mikevocalz/expo-pico#release/subscription" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

Add to `app.config.ts` after `expo-pico-core`:

```ts
plugins: [
  ['@expo-pico/core', { ... }],
  '@expo-pico/subscription',
]
```

If you also use `expo-pico-iap`, both plugins are safe to use together.
The PICO billing permission is injected idempotently.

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

| Function                          | PPS call                                                                                           | Result                                                              |
| --------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `isSubscriptionAvailable()`       | `PicoIapClient.getIapClient(context)`                                                              | `true` when the client resolves.                                    |
| `getSubscriptionSdkVersion()`     | none                                                                                               | The pinned artifact version, or `'unavailable'`.                    |
| `getSubscriptionProducts(skus)`   | `IapClient.getProductList(skus, bodyParams)`, every page                                           | The products with `isContinuous` set, as `SubscriptionProduct[]`.   |
| `subscribe({ sku })`              | `getProductList`, then `IapClient.purchaseProduct(Product, Map)`                                   | `void`. Rejects with `PRODUCT_NOT_FOUND` or `PURCHASE_CANCELLED`.   |
| `getSubscriptionEntitlement(sku)` | `IapClient.queryProductSubscriptionStatus(sku)`                                                    | `SubscriptionEntitlement`.                                          |
| `getSubscriptions()`              | `IapClient.getPurchasedProductList(bodyParams)`, every page, then one status call per distinct SKU | `SubscriptionEntitlement[]`, without SKUs PPS reports no state for. |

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

`cancelSubscription()` was removed in 3.0.0 because it rejected on every call.
Replace it with a "Manage subscription" button that calls `launchStore()`, then
re-read `getSubscriptionEntitlement(sku)` when the app returns to the
foreground.

## Changed in 3.0

- `getActiveSubscriptions()` is now `getSubscriptions()` and resolves
  `SubscriptionEntitlement[]`. It includes expired and cancelled subscriptions;
  filter on `status`.
- `EntitlementStatus` is now `SubscriptionStatus`, the PPS enum member for
  member: `'active'` is `'valid'`, `'in-grace'` is `'grace-period'`, `'paused'`
  is `'pause'`, `'cancelled'` is `'cancel'`. `'not-subscribed'` merged PPS's
  `default` and `invalid`; both are now reported as themselves.
- `ActiveSubscription` and `SubscriptionEntitlement.currentSubscription` are
  gone. Their fields are on `SubscriptionEntitlement`: `currentPeriodStartMs`
  is `startTime`, and `currentPeriodEndMs` and `expiresAtMs` are `endTime`, all
  without the times-1000 the bridge assumed. `orderId` and `purchaseToken` were
  both `outerID`; read `outerId`. `autoRenewing` was `nextPeriod > 0`, a guess;
  read `nextPeriod`.
- `SubscriptionPeriod` and `SubscriptionProduct.period` are gone. The mapping
  turned every unknown period into `'monthly'`. Read `periodType`.
- `SubscriptionProduct.trialDays` is now `trialPeriodUnit` and
  `trialPeriodValue`. `introductoryFormattedPrice` is now `originalPrice`.
- `SubscriptionProduct.title`, `description`, `formattedPrice`, `priceMicros`
  and `currency` are optional. They used to read `''` or `0` when PPS sent
  nothing.
- `SubscribeOptions.promoCode` is gone. The 1.1.2 client reads no `promoCode`
  key from the purchase extras, so the option did nothing.

## Limitations

- The app cannot cancel, pause or change a subscription. See above.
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

This package needs `com.pico.pps:platform-service-iap` on the Android classpath.

**It does not declare it.** `@expo-pico/core` declares every
`com.pico.pps` coordinate once, in the app module, and this package
reaches it through `implementation project(':expo-pico-core')`. So
installing it next to other `@expo-pico/*` packages never produces a
second declaration of the same artifact.

`platform-service-iap` is shared with `@expo-pico/iap`. Installing both emits one line, not two.

See [docs/PPS-ARTIFACTS.md](https://github.com/mikevocalz/expo-pico/blob/main/docs/PPS-ARTIFACTS.md)
for the full artifact list and the two cases that can still duplicate
(a vendored AAR shadowing the Maven copy, and version skew).

## Links

- Top-level [README](https://github.com/mikevocalz/expo-pico#readme)

## License

MIT
