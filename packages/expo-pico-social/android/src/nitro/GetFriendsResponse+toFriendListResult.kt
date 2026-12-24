package com.margelo.nitro.expopico.social

import com.pico.pps.sdk.friend.GetFriendsResponse

internal fun GetFriendsResponse.toFriendListResult(): FriendListResult {
  return FriendListResult(
    friends = friendList.orEmpty().mapNotNull { it.toSocialUser() }.toTypedArray(),
    nextCursor = nextInfo?.toSocialPageCursor(),
  )
}
