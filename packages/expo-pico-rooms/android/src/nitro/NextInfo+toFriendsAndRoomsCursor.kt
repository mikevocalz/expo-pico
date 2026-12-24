package com.margelo.nitro.expopico.rooms

import com.pico.pps.sdk.base.common.NextInfo

/** Null when PPS reports no further page. `nextId` is a 64-bit id, so it travels as a string. */
internal fun NextInfo.toFriendsAndRoomsCursor(): FriendsAndRoomsCursor? {
  if (!hasNext) return null
  return FriendsAndRoomsCursor(
    nextId = nextId.toString(),
    bodyParams = bodyParams,
  )
}
