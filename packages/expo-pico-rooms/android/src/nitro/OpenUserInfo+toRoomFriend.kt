package com.margelo.nitro.expopico.rooms

import com.bytedance.pico.matrix.proto.v2.OpenUserInfo

/** Returns null for a user without an `openUid`, the only stable identifier. */
internal fun OpenUserInfo.toRoomFriend(): RoomFriend? {
  val userId = openUid ?: return null
  return RoomFriend(
    userId = userId,
    displayName = displayName,
    avatarUrl = avatarUrl,
  )
}
