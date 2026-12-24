package com.margelo.nitro.expopico.social

import com.pico.pps.sdk.social.DestinationsListResult

internal fun DestinationsListResult.toDestinationListResult(): DestinationListResult {
  return DestinationListResult(
    destinations = destinationList.orEmpty().mapNotNull { it.toPicoDestination() }.toTypedArray(),
    nextCursor = nextInfo?.toSocialPageCursor(),
  )
}
