package com.margelo.nitro.expopico.social

import com.pico.pps.sdk.social.InvitableUsersListResult

internal fun InvitableUsersListResult.toInvitableUsersResult(): InvitableUsersResult {
  return InvitableUsersResult(
    users = userList.orEmpty().mapNotNull { it.toSocialUser() }.toTypedArray(),
    nextCursor = nextInfo?.toSocialPageCursor(),
  )
}
