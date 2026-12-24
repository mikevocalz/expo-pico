package expo.modules.pico

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PicoPlatformSdkDetectorTest {
  @Test
  fun theVersionIsTheVersionNameOfABuildConfigOnTheClasspath() {
    assertEquals("9.9.9-test", PicoPlatformSdkDetector.readVersion())
  }

  @Test
  fun aClassWithoutTheFieldHasNoVersion() {
    assertNull(PicoPlatformSdkDetector.readStringField("com.pvr.platform.BuildConfig", "SDK_VERSION"))
  }
}
