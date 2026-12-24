package com.margelo.nitro.expopico.social

import com.bytedance.pico.matrix.proto.v2.OpenUserInfo

/**
 * Null when PPS sent the user without an open user id, since nothing else
 * identifies a user to this API. Every other field is passed through as PPS
 * sent it, absent included.
 */
internal fun OpenUserInfo.toSocialUser(): SocialUser? {
  val id = openUid
  if (id.isNullOrEmpty()) return null
  return SocialUser(
    userId = id,
    displayName = displayName,
    avatarUrl = avatarUrl,
    presenceStatus = presenceStatus?.toDouble(),
    isJoinable = presenceIsJoinable,
    presenceDestinationApiName = presenceDestinationApi,
    presenceLobbySessionId = presenceLobbySession,
    presenceMatchSessionId = presenceMatchSession,
    presenceExtra = presenceExtra,
    presenceDeepLinkMessage = presenceDeepLinkMsg,
    presencePackage = presencePackage,
  )
}
