package com.margelo.nitro.expopico.account

import com.margelo.nitro.core.Promise
import com.pico.pps.sdk.auth.ISignInClient
import com.pico.pps.sdk.auth.PicoSignInClient
import com.pico.pps.sdk.auth.SignInApiAvailableChecker
import com.bytedance.pico.matrix.proto.v2.AUTH_TYPE
import com.bytedance.pico.matrix.proto.v2.AuthScopeRequest
import com.bytedance.pico.matrix.proto.v2.SignInRequest

/**
 * `PicoAccount` over `ISignInClient` from `com.pico.pps:platform-service-auth`.
 *
 * Payloads are Square Wire protobuf messages, so every field is a nullable
 * Java reference. The converters in this package omit a field PPS left unset.
 *
 * `getUserInfo()` and `getAccessToken()` carry `@Deprecated` in the 1.1.2
 * artifact in favour of `signIn` and `sendAuthScopesRequest`. They are the
 * two calls that read an existing session without showing UI, so
 * `getUserProfile()` and `getAccessToken()` keep using them.
 */
class HybridPicoAccount : HybridPicoAccountSpec() {

  private val client: ISignInClient?
    get() {
      if (!PicoPps.sdkPresent) return null
      val context = PicoPps.context() ?: return null
      try {
        return PicoSignInClient.getSignInClient(context)
      } catch (_: Throwable) {
        return null
      }
    }

  private val checker: SignInApiAvailableChecker?
    get() {
      if (!PicoPps.sdkPresent) return null
      val context = PicoPps.context() ?: return null
      try {
        return SignInApiAvailableChecker.getInstance(context)
      } catch (_: Throwable) {
        return null
      }
    }

  override val available: Boolean
    get() = client != null

  /**
   * The PPS line this build compiled against.
   *
   * Deliberately the pinned constant rather than something read off the
   * device: `expo-pico-core` pins each `com.pico.pps:*` service to a
   * single version, so this is what is actually on the classpath. Reporting a
   * device-side number here would describe the PICO OS service, which is a
   * different thing and is what `sdkStatus` covers.
   */
  override val sdkVersion: String
    get() = if (PicoPps.sdkPresent) PPS_VERSION else ""

  /**
   * Why the service is or is not usable, as a short stable token the JS
   * layer can branch on.
   */
  override val sdkStatus: String
    get() = when {
      !PicoPps.sdkPresent -> "SDK_NOT_LINKED"
      PicoPps.context() == null -> "CONTEXT_UNAVAILABLE"
      client == null -> "CLIENT_UNAVAILABLE"
      checker?.isSignInAvailable == false -> "API_UNAVAILABLE"
      else -> "READY"
    }

  /**
   * `ISignInClient.signIn`. A cancelled sign-in rejects with `CANCELLED` and
   * a failed one rejects with the SDK's error, so a resolved promise always
   * means the user is signed in.
   */
  override fun login(): Promise<PicoLoginResult> {
    val signIn = client ?: return Promise.rejected(PicoPps.unavailable("login"))
    // An empty scope list asks for the default set. AUTH_TYPE selects what the
    // response carries back; ACCESS_TOKEN matches what getAccessToken() reads.
    val request = SignInRequest(emptyList(), AUTH_TYPE.ACCESS_TOKEN)
    return Promise.async { signIn.signIn(request).await("login").toPicoLoginResult() }
  }

  /** `ISignInClient.signOut`. */
  override fun logout(): Promise<Unit> {
    val signIn = client ?: return Promise.rejected(PicoPps.unavailable("logout"))
    return Promise.async { signIn.signOut().await("logout") }
  }

  /** `ISignInClient.getUserInfo`. */
  override fun getUserProfile(): Promise<PicoUserProfile> {
    val signIn = client ?: return Promise.rejected(PicoPps.unavailable("getUserProfile"))
    return Promise.async {
      val user = signIn.getUserInfo().await("getUserProfile").loginUser
        ?: throw IllegalStateException("NOT_SIGNED_IN: no user is signed in")
      return@async user.toPicoUserProfile()
    }
  }

  /** `ISignInClient.getAccessToken`. */
  override fun getAccessToken(): Promise<String> {
    val signIn = client ?: return Promise.rejected(PicoPps.unavailable("getAccessToken"))
    return Promise.async {
      val token = signIn.getAccessToken().await("getAccessToken").accessToken
      if (token.isNullOrEmpty()) {
        throw IllegalStateException("NOT_SIGNED_IN: no access token is available")
      }
      return@async token
    }
  }

  /**
   * `ISignInClient.getIDTokenInfo(iDToken, isOverSea)`.
   *
   * The SDK posts the token to `/oidc/v1/auth/token_info` on
   * `platform-us.picovr.com` when `isOverSea` is true and on
   * `platform-cn.picovr.com` when it is false. It also writes the token and
   * the response body to logcat.
   */
  override fun getIDTokenInfo(idToken: String, isOverseas: Boolean): Promise<PicoIdTokenInfo> {
    val signIn = client ?: return Promise.rejected(PicoPps.unavailable("getIDTokenInfo"))
    return Promise.async {
      signIn.getIDTokenInfo(idToken, isOverseas).await("getIDTokenInfo").toPicoIdTokenInfo()
    }
  }

  /** `ISignInClient.isAdult`. */
  override fun getAdultStatus(): Promise<PicoAdultStatus> {
    val signIn = client ?: return Promise.rejected(PicoPps.unavailable("getAdultStatus"))
    return Promise.async {
      PicoAdultStatus.fromAdultStatus(signIn.isAdult().await("getAdultStatus").adultStatus)
    }
  }

  /** `ISignInClient.getAuthorizedScopes`. An empty list when the user has granted none. */
  override fun getAuthorizedScopes(): Promise<Array<String>> {
    val signIn = client
      ?: return Promise.rejected(PicoPps.unavailable("getAuthorizedScopes"))
    return Promise.async {
      signIn.getAuthorizedScopes().await("getAuthorizedScopes")
        .authorizedScopes.orEmpty().toTypedArray()
    }
  }

  /**
   * `ISignInClient.requestAuthScopes`. Resolves with what was granted, which
   * can be narrower than what was asked for because the user can decline
   * scopes one by one.
   */
  override fun requestAuthScopes(scopes: Array<String>): Promise<Array<String>> {
    val signIn = client
      ?: return Promise.rejected(PicoPps.unavailable("requestAuthScopes"))
    return Promise.async {
      signIn.requestAuthScopes(scopes.toList()).await("requestAuthScopes")
        .authorizedScopes.orEmpty().toTypedArray()
    }
  }

  /**
   * `ISignInClient.sendAuthScopesRequest`: an interactive scope request that
   * also returns credentials.
   */
  override fun sendAuthScopesRequest(
    scopes: Array<String>,
    authType: PicoAuthType,
  ): Promise<PicoAuthScopeResult> {
    val signIn = client
      ?: return Promise.rejected(PicoPps.unavailable("sendAuthScopesRequest"))
    val request = AuthScopeRequest(scopes.toList(), authType.toAuthType())
    return Promise.async {
      signIn.sendAuthScopesRequest(request).await("sendAuthScopesRequest").toPicoAuthScopeResult()
    }
  }

  /** `ISignInClient.cancelAuthorization`. */
  override fun cancelAuthorization(): Promise<Unit> {
    val signIn = client
      ?: return Promise.rejected(PicoPps.unavailable("cancelAuthorization"))
    return Promise.async { signIn.cancelAuthorization().await("cancelAuthorization") }
  }

  // Nitro V1: the spec bridge reads this Companion (backs JS `new PicoAccount()`).
  companion object : HybridPicoAccountSpec.Companion {
    override fun constructor(): HybridPicoAccount = HybridPicoAccount()

    /**
     * This package's PPS service version. Kept in step with
     * `PPS_SERVICE_VERSIONS` in expo-pico-core's `plugin/src/ppsArtifacts.ts`.
     */
    const val PPS_VERSION = "1.1.2"
  }
}
