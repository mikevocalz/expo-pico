# expo-pico-subscription

[![partial](https://img.shields.io/badge/PPS_1.x-partial-946200?style=flat-square)](../../README.md#packages)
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
- PICO Platform Service SDK (PPS) linkage: live on `picoDebug` builds. `IapClient` + entitlement helpers from `com.pico.pps:platform-service-iap:1.1.2` (and `…:entitlement:1.0.0`) are pulled automatically from the public Bytedance Maven repo by `expo-pico-core`'s plugin, so no AAR drop is needed. Bridge methods only return `SERVICE_UNAVAILABLE` on the `mobile` flavor, on non-PICO hardware, or if Gradle was offline at prebuild time.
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

Handles subscription product queries, subscription flows and entitlement
verification. Kept separate from `expo-pico-iap` because subscriptions have
a distinct lifecycle (renewal, grace periods, entitlement windows) that does not
apply to one-time consumable/durable products.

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
  getActiveSubscriptions,
} from '@expo-pico/subscription';
```

### Check entitlement

```ts
const entitlement = await getSubscriptionEntitlement('premium_monthly');
if (entitlement.status === 'active') {
  // unlock premium features
}
```

### Subscribe

```ts
await subscribe({ sku: 'premium_monthly' });
const entitlement = await getSubscriptionEntitlement('premium_monthly');
```

`subscribe()` resolves with nothing once the PICO purchase dialog completes and
rejects with `PURCHASE_CANCELLED` when the user backs out. Read the entitlement
afterwards for the period.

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

`cancelSubscription()` was removed in 3.0.0. It always rejected with
`NOT_IN_PPS_1_0`. Replace the call with a "Manage subscription" button that
calls `launchStore()`, then re-read `getSubscriptionEntitlement(sku)` when the
app returns to the foreground.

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
