---
'@expo-pico/platform-service-common': minor
'@expo-pico/notifications': patch
'@expo-pico/iap': patch
'@expo-pico/subscription': patch
---

Native rejections now carry their real error code. `wrapNativeCall` only recognised `NOT_IMPLEMENTED:`, so `SERVICE_UNAVAILABLE:`, `NOT_IN_PPS_1_0:`, `CANCELLED:`, `NOT_SIGNED_IN:`, `UNKNOWN_SKU:`, `UNSUPPORTED_FILTER:`, `ROOM_NOT_FOUND:`, `PPS_ENUM_UNAVAILABLE:`, `NO_CONTEXT:` and `NO_ACTIVITY:` all reached JS as `UNKNOWN`. They now map to `SERVICE_UNAVAILABLE`, `NOT_SUPPORTED`, `PRODUCT_NOT_FOUND`, `INITIALIZATION_FAILED` and three new codes: `CANCELLED`, `NOT_SIGNED_IN` and `NOT_FOUND`. A cancelled `purchase()` or `subscribe()` rejects with `PURCHASE_CANCELLED`. Code that matched these failures on `UNKNOWN` needs the new code.

`registerForPushNotifications()` passed an empty app ID, which the PICO push client refuses with `101 appId is empty!`. It now reads the ID from the `pvr.app.id` manifest meta-data and rejects with `INITIALIZATION_FAILED` when `platformService.picoAppId` is not set. Not verified on a headset.
