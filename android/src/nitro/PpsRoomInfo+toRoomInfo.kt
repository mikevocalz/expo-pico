package com.margelo.nitro.expopico.rooms

import com.bytedance.pico.matrix.proto.v2.RoomInfo as PpsRoomInfo

/**
 * Copies the eight fields the PPS `RoomInfo` message declares and nothing
 * else. Returns null for a message without an `id`, which cannot be named in
 * a later call.
 */
internal fun PpsRoomInfo.toRoomInfo(): RoomInfo? {
  val roomId = id ?: return null
  return RoomInfo(
    roomId = roomId.toString(),
    applicationId = applicationId,
    name = name,
    description = description,
    type = type?.toDouble(),
    maxUsers = maxUser?.toDouble(),
    joinPolicy = joinPolicy?.toDouble(),
    isLocked = isLocked,
  )
}
