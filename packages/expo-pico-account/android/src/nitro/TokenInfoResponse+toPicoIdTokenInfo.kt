package com.margelo.nitro.expopico.account

import com.pico.pps.sdk.auth.idtoken.TokenInfoResponse

/**
 * PPS parses the token-info JSON with `optString(key, "")` and
 * `optLong(key, 0)`, so a claim the service did not send arrives as an empty
 * string or zero. Those are omitted.
 *
 * `TokenInfoResponse.code` is the service's own result code and is non-zero
 * on a refused token even when the HTTP call succeeded, so it is checked
 * before the claims are read.
 */
internal fun TokenInfoResponse.toPicoIdTokenInfo(): PicoIdTokenInfo {
  if (!isSuccess) {
    val detail = buildString {
      append("getIDTokenInfo failed (code ").append(code).append(")")
      if (em.isNotEmpty()) append(": ").append(em)
      if (et.isNotEmpty()) append(" [").append(et).append("]")
      if (traceId.isNotEmpty()) append(" [traceId ").append(traceId).append("]")
    }
    throw IllegalStateException(detail)
  }
  val claims = data ?: throw IllegalStateException("getIDTokenInfo returned no claims")
  return PicoIdTokenInfo(
    algorithm = claims.alg.ifEmpty { null },
    keyId = claims.kid.ifEmpty { null },
    issuer = claims.iss.ifEmpty { null },
    audience = claims.aud.ifEmpty { null },
    authorizedParty = claims.azp.ifEmpty { null },
    nonce = claims.nonce.ifEmpty { null },
    authContextClass = claims.acr.ifEmpty { null },
    expiresAtSeconds = claims.exp.takeIf { it != 0L }?.toDouble(),
    issuedAtSeconds = claims.iat.takeIf { it != 0L }?.toDouble(),
    authTimeSeconds = claims.authTime.takeIf { it != 0L }?.toDouble(),
    subject = claims.sub.ifEmpty { null },
    nickname = claims.nickname.ifEmpty { null },
    pictureUrl = claims.picture.ifEmpty { null },
  )
}
