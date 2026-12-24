package com.margelo.nitro.expopico.social

import com.pico.pps.sdk.base.common.NextInfo

/** Null when PPS reports no further page. `nextId` is a 64-bit id, so it travels as a string. */
internal fun NextInfo.toSocialPageCursor(): SocialPageCursor? {
  if (!hasNext) return null
  return SocialPageCursor(
    nextId = nextId.toString(),
    bodyParams = bodyParams,
  )
}
