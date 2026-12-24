package com.margelo.nitro.expopico.social

import com.pico.pps.sdk.social.LaunchAppOptions as PpsLaunchAppOptions

/** Sets only the fields the caller gave; the PPS builder leaves the rest unset. */
internal fun LaunchAppOptions.toPpsLaunchAppOptions(): PpsLaunchAppOptions {
  val builder = PpsLaunchAppOptions.Builder()
  targetAppId?.let { builder.targetAppId(it) }
  targetPackageName?.let { builder.targetPackageName(it) }
  deepLinkMessage?.let { builder.deepLinkMessage(it) }
  return builder.build()
}
