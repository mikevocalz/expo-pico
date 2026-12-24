package com.margelo.nitro.expopico.social

import com.bytedance.pico.matrix.proto.v2.SentInviteInfo

/**
 * `SentInviteInfo` has six fields and this passes each one through. It has no
 * sent or expiry time. `id` is a 64-bit integer, so it travels as a string.
 */
internal fun SentInviteInfo.toSentInvite(): SentInvite {
  return SentInvite(
    id = id?.toString(),
    isActive = is_active,
    lobbySessionId = lobby_session_id,
    matchSessionId = match_session_id,
    destination = destination?.toPicoDestination(),
    recipient = recipient?.toSocialUser(),
  )
}
