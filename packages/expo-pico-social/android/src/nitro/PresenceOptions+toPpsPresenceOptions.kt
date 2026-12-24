package com.margelo.nitro.expopico.social

import com.pico.pps.sdk.social.PresenceOptions as PpsPresenceOptions

/**
 * The PPS builder starts with every string unset, so a field the caller left
 * out stays unset and no empty string is sent in its place.
 */
internal fun PresenceOptions.toPpsPresenceOptions(): PpsPresenceOptions {
  val builder = PpsPresenceOptions.Builder().isJoinable(isJoinable)
  destinationApiName?.let { builder.destinationApiName(it) }
  lobbySessionId?.let { builder.lobbySessionId(it) }
  matchSessionId?.let { builder.matchSessionID(it) }
  extra?.let { builder.extra(it) }
  return builder.build()
}
