package com.margelo.nitro.expopico.account

import com.bytedance.pico.matrix.proto.v2.SignInResponse

/**
 * `SignInResponse` has `accessToken`, `refreshToken`, `idToken`, `authCode`
 * and `userInfo`. `login()` asks for `AUTH_TYPE.ACCESS_TOKEN`, so the access
 * token and the user are the fields that request fills.
 */
internal fun SignInResponse.toPicoLoginResult(): PicoLoginResult {
  return PicoLoginResult(
    userId = userInfo?.openUid?.ifEmpty { null },
    accessToken = accessToken?.ifEmpty { null },
  )
}
