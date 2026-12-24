package com.margelo.nitro.expopico.account

import com.bytedance.pico.matrix.proto.v2.AuthScopeResponse

/**
 * Which credential PPS fills follows the requested `AUTH_TYPE`. The ones it
 * leaves unset are omitted.
 */
internal fun AuthScopeResponse.toPicoAuthScopeResult(): PicoAuthScopeResult {
  return PicoAuthScopeResult(
    authorizedScopes = authorizedScopeList.orEmpty().toTypedArray(),
    accessToken = accessToken?.ifEmpty { null },
    refreshToken = refreshToken?.ifEmpty { null },
    idToken = idToken?.ifEmpty { null },
    authCode = authCode?.ifEmpty { null },
    userId = userInfo?.openUid?.ifEmpty { null },
    displayName = userInfo?.displayName?.ifEmpty { null },
  )
}
