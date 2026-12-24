package com.margelo.nitro.expopico.notifications

import android.content.Context
import android.content.pm.PackageManager

/**
 * `<application>` meta-data key for the PICO app ID. `@expo-pico/core`'s config
 * plugin writes it as `@string/pico_app_id`; the name matches
 * `MANIFEST_META.PICO_APP_ID` in that package's `plugin/src/constants.ts`.
 */
private const val PICO_APP_ID_META_DATA = "pvr.app.id"

/**
 * The PICO app ID declared in the app manifest.
 *
 * The plugin's `@string/` reference always reads back as a String. A literal
 * typed into a hand-edited manifest does not when it is all digits: aapt
 * stores it as an int and `getString` returns null, so that case is read too.
 *
 * @throws IllegalStateException with a `PICO_APP_ID_MISSING:` prefix when the
 *   manifest has no usable value.
 */
internal fun Context.requirePicoAppId(): String {
  val metaData = packageManager
    .getApplicationInfo(packageName, PackageManager.GET_META_DATA)
    .metaData
  val appId = metaData?.getString(PICO_APP_ID_META_DATA)?.takeIf { it.isNotBlank() }
    ?: metaData?.getInt(PICO_APP_ID_META_DATA, 0)?.takeIf { it != 0 }?.toString()
  return checkNotNull(appId) {
    "PICO_APP_ID_MISSING: the app manifest has no `$PICO_APP_ID_META_DATA` meta-data, and the " +
      "PICO push service cannot register without the app ID. Set `picoAppId` (or " +
      "`platformService.picoAppId`) in the @expo-pico/core config plugin options, then run " +
      "prebuild again."
  }
}
