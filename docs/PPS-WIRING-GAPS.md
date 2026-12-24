# Wiring audit — TypeScript surface vs. the real PPS SDK

Compares each package's public API against the signatures in
[PPS-API-SURFACE.md](./PPS-API-SURFACE.md), which came from the published
artifacts. "Missing" means PPS offers it and the family does not; "unbacked"
means the family exposes it and PPS has no such call.

## Unbacked — exposed but nothing in PPS implements it

**None.** The exports that had no PPS call behind them were removed in 3.0.0:
`getAccountLinkStatus()`, `cancelSubscription()`, the social accept / decline /
remove / block / unblock / pending-request calls and their three listeners, the
rooms mutations and matchmaking, and the `@expo-pico/rtc` and
`@expo-pico/storage` packages. The 3.0.0 changelog lists what to use instead.

## Missing — real PPS calls with no TypeScript surface

**None.** Every call in the per-service tables of
[PPS-API-SURFACE.md](./PPS-API-SURFACE.md) now has a TypeScript surface.

Signatures and payload field names throughout came from `javap` on the
published AARs rather than inference. That mattered more than expected — the
proto package is `com.bytedance.pico.matrix.proto.v2` (not `…sdk.*.bean`),
`QueryProductSubscriptionStatusResponse.IsFreeTrial` carries a capital `I`, and
`SentInviteInfo` is snake_case (`is_active`, `lobby_session_id`). None of those
are guessable, and none would fail until an Android build.

### Pagination — resolved

`NextInfo(hasNext, nextId, bodyParams)` round-trips through an opaque
`nextPageToken` using the `encode()` / `decodeCursor()` pair in
`HybridPicoSocial`. This was never actually undecided: `getFriendList` had been
doing it since the Nitro migration. The token is emitted only when `hasNext` is
true, so "no token" and "no further pages" are the same state and callers never
read `hasNext`.

`getInvitableUsers`, `getSentInvites` and `getDestinations` all use it.

### `purchaseProduct(Product, Map)` — resolved

`subscribe()` resolves the SKU to a `Product` before purchasing and passes
`promoCode` through the extras map. See `HybridPicoSubscription.subscribe`.

### Closed in this pass

| Package   | Export                      | PPS call                                                                                                                                                                                                                   |
| --------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `account` | `getAdultStatus()`          | `isAdult()` → `IsAdultResponse.adultStatus`. Exposed as tri-state `'unknown' \| 'minor' \| 'adult'` rather than a boolean: PPS distinguishes "not verified" from "confirmed minor", and an age gate needs that difference. |
| `account` | `getAuthorizedScopes()`     | `getAuthorizedScopes()` → `.authorizedScopes`                                                                                                                                                                              |
| `account` | `requestAuthScopes(scopes)` | `requestAuthScopes(List<String>)` → `.authorizedScopes`, which may be narrower than requested since the user can decline individually.                                                                                     |
| `account` | `cancelAuthorization()`     | `cancelAuthorization()` → `Task<Unit>`                                                                                                                                                                                     |
| `iap`     | `isProductPurchased(sku)`   | `queryProductPurchaseStatus(String)` → `.purchased` (nullable Wire `Boolean`; absent means false).                                                                                                                         |

## Services with no package at all

| Artifact                       | Entry point                                                                     | Notes                                                                                                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `platform-service-entitlement` | `PicoEntitlementClient.getEntitlementClient` → `entitlementCheck(boolean)`      | DRM / ownership verification. `expo-pico-core` already declares an `entitlementCheck` capability flag, so the plugin knows about it while no package implements it. |
| `platform-service-compliance`  | `PicoComplianceClient.getComplianceClient` → `detectSensitive(int, String)`     | Content moderation for UGC.                                                                                                                                         |
| `platform-service-sport`       | `PicoSportClient.getSportClient` → `getUserInfo / getDailySummary / getSummary` | Fitness data.                                                                                                                                                       |
| `platform-service-speech`      | `PicoSpeechClient.getSportClient` → ASR engine                                  | On-device speech recognition. Note the misnamed getter.                                                                                                             |

## Confirmed correct

- **rooms** — `getFriendsAndRooms()` pages through
  `IFriendClient.getFriendsAndRooms` / `getNextFriendsAndRooms`. PICO publishes
  no artifact for room mutations or matchmaking, so the package has none.
- **rtc, storage** — no such artifacts exist on the repo, so no package wraps
  them. `@expo-pico/app-kit` covers voice on Fishjam and device-local storage
  on MMKV.
- **social** accept / decline / remove / block / unblock — absent from
  `IFriendClient`, so not exported. The user does these in the PICO system UI.
- **subscription has no separate client** — correct, it lives on `IapClient`.

## Two shape mismatches that will bite the Kotlin bridge

1. `purchaseProduct(Product, Map<String,String>)` takes a **`Product` message
   and an extras map**, not a SKU string. The TS `purchase(sku: string)` cannot
   map one-to-one; the bridge has to fetch or construct a `Product` first.
2. Pagination is `NextInfo(hasNext, nextId, bodyParams)` passed back into
   `getNext…` methods. The family models pagination as
   `nextPageToken?: string`. A token string can carry a serialised `NextInfo`,
   but the bridge owns that encoding and it needs deciding before the Kotlin
   is written.
