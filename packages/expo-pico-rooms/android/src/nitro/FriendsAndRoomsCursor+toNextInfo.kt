package com.margelo.nitro.expopico.rooms

import com.pico.pps.sdk.base.common.NextInfo

/** A cursor only exists for a page that reported `hasNext`, so the flag is restored as true. */
internal fun FriendsAndRoomsCursor.toNextInfo(): NextInfo {
  val id = nextId.toLongOrNull()
    ?: throw IllegalArgumentException(
      "INVALID_ARGUMENT: cursor.nextId '$nextId' is not a 64-bit integer. Pass the " +
        "nextCursor of a FriendsAndRoomsPage unchanged."
    )
  return NextInfo(true, id, bodyParams)
}
