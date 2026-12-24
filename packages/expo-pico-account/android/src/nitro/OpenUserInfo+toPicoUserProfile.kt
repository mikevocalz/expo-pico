package com.margelo.nitro.expopico.account

import com.bytedance.pico.matrix.proto.v2.OpenUserInfo

/**
 * Wire strings are nullable and an unset one can also arrive empty, so both
 * read as absent. A user without an `openUid` has no stable identifier and
 * is reported as not signed in.
 */
internal fun OpenUserInfo.toPicoUserProfile(): PicoUserProfile {
  val userId = openUid?.ifEmpty { null }
    ?: throw IllegalStateException("NOT_SIGNED_IN: PPS returned a user without an open user id")
  return PicoUserProfile(
    userId = userId,
    displayName = displayName?.ifEmpty { null },
    avatarUrl = avatarUrl?.ifEmpty { null },
  )
}
