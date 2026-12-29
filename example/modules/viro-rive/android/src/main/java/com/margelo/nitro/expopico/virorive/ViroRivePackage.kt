package com.margelo.nitro.expopico.virorive

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

/** Loads libViroRive.so, which registers `ViroRivePanel`. Has no React Native modules or views. */
class ViroRivePackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    emptyList()

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()

  companion object {
    init {
      ViroRiveOnLoad.initializeNative()
    }
  }
}
