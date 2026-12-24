package com.margelo.nitro.expopico.rooms

import com.pico.pps.sdk.friend.LoadFriendsAndRoomsResponse

internal fun LoadFriendsAndRoomsResponse.toFriendsAndRoomsPage(): FriendsAndRoomsPage {
  return FriendsAndRoomsPage(
    entries = userAndRoomList.map { it.toFriendAndRoom() }.toTypedArray(),
    nextCursor = nextInfo.toFriendsAndRoomsCursor(),
  )
}
