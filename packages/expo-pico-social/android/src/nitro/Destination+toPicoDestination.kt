package com.margelo.nitro.expopico.social

import com.bytedance.pico.matrix.proto.v2.Destination

/** Null when PPS sent the destination without an api name, its only identifier. */
internal fun Destination.toPicoDestination(): PicoDestination? {
  val name = apiName
  if (name.isNullOrEmpty()) return null
  return PicoDestination(
    apiName = name,
    displayName = displayName,
    deepLinkMessage = deepLinkMessage,
  )
}
