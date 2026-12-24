package com.margelo.nitro.expopico.rooms

import com.bytedance.pico.matrix.proto.v2.UserAndRoom

internal fun UserAndRoom.toFriendAndRoom(): FriendAndRoom {
  return FriendAndRoom(
    friend = userInfo?.toRoomFriend(),
    room = roomInfo?.toRoomInfo(),
  )
}
