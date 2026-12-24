package com.margelo.nitro.expopico.account

import com.bytedance.pico.matrix.proto.v2.AUTH_TYPE

/** The artifact declares exactly these three values. */
internal fun PicoAuthType.toAuthType(): AUTH_TYPE {
  return when (this) {
    PicoAuthType.AUTH_CODE -> AUTH_TYPE.AUTH_CODE
    PicoAuthType.ID_TOKEN -> AUTH_TYPE.ID_TOKEN
    PicoAuthType.ACCESS_TOKEN -> AUTH_TYPE.ACCESS_TOKEN
  }
}
