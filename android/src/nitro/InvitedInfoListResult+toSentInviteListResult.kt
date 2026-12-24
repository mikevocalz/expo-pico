package com.margelo.nitro.expopico.social

import com.pico.pps.sdk.social.InvitedInfoListResult

internal fun InvitedInfoListResult.toSentInviteListResult(): SentInviteListResult {
  return SentInviteListResult(
    invites = inviteInfoList.orEmpty().map { it.toSentInvite() }.toTypedArray(),
    nextCursor = nextInfo?.toSocialPageCursor(),
  )
}
