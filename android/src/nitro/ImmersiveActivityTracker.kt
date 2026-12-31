package com.margelo.nitro.expopico.picocore

import android.app.Activity
import android.app.ActivityManager
import android.app.Application
import android.content.Intent
import android.os.Bundle
import android.util.Log
import expo.modules.pico.BuildConfig
import java.lang.ref.WeakReference

/**
 * Holds the live instance of this app's immersive activity (Viro's
 * `.VRActivity`, found by the plugin's [IMMERSIVE_ACTIVITY_META] marker), and
 * keeps the app's 2D panels out of the space while that activity is front.
 *
 * The React context's current activity cannot answer this: VRActivity and
 * MainActivity share one ReactHost, and the late `MainActivity.onPause` that
 * follows an XR entry leaves the host pointing at the panel while the immersive
 * activity is in front. Lifecycle callbacks see the real instance.
 *
 * Panel hiding ([panels], [immersiveFront]): PICO OS 6's shared space keeps
 * the app's other tasks' window containers visible beside the immersive scene,
 * and multi-resume means no pause/stop ever reaches them — on OS 5 the runtime
 * handed a `pvr.app.type=vr` activity the whole display itself. When the marked
 * activity resumes, every tracked panel's task moves to the back, and any panel
 * that starts while the scene is front is pushed back at onStart. Because the
 * reorder leaves the panels behind Home, a finishing teardown restores them to
 * the front ([restorePending], [maybeRestorePanelWindows]) so exiting the
 * scene returns to the 2D app instead of the launcher. Hiding runs on the
 * `pico-swan` profile and on OS 6 hardware under any declared mode
 * ([hidePanels]); OS 5's runtime and the other flavors keep the platform's
 * own task handling.
 *
 * Callbacks run on the main thread; [immersiveActivity] is read from Nitro's
 * threads, hence the volatile reference.
 *
 * Public so the plugin-written `MainApplication.onCreate` can install it before
 * any activity exists; [PicoCorePackage] installs it again as a fallback.
 */
object ImmersiveActivityTracker : Application.ActivityLifecycleCallbacks {
  private var installed = false
  private var immersiveClass: String? = null

  @Volatile
  private var current: WeakReference<Activity>? = null

  /**
   * Weak refs to this app's other activities — the 2D panels. PICO OS 6's
   * shared space keeps them on the spatial desktop while the immersive
   * activity runs (multi-resume, so no pause/stop ever reaches them); OS 5
   * handed a `pvr.app.type=vr` activity the whole display and the runtime
   * hid them itself. While the immersive activity is front, their tasks go
   * to the back so the windows leave the space. Each task stays in
   * recents, so finishing the scene returns the user to the panel.
   */
  private val panels = mutableSetOf<WeakReference<Activity>>()

  /** Whether any panel was ever seen; lets restore skip apps with no 2D panel at all. */
  private var sawPanel = false

  /** True between the immersive activity's resume and its next pause. Main thread only. */
  private var immersiveFront = false

  /**
   * Armed when the immersive activity resumes (which is when panels are
   * hidden); consumed the first time it is stopped or destroyed while
   * finishing. moveTaskToBack leaves the panel tasks behind Home, so leaving
   * the scene without restoring them drops the user on the launcher instead
   * of back in the 2D app.
   */
  private var restorePending = false

  /** Kept for ActivityManager lookups while restoring panel tasks. */
  @Volatile
  private var application: Application? = null

  /**
   * OS 6's shared space keeps panel windows beside the scene, so hiding is on
   * for the `pico-swan` profile and for any build running on OS 6 hardware
   * (`ro.build.display.id` carries the PICO OS version). OS 5's runtime hands
   * a `pvr.app.type=vr` activity the whole display and restores the panel
   * itself, and Quest and mobile keep the platform's own task handling.
   */
  private val hidePanels =
    BuildConfig.PICO_XR_MODE == "pico-swan" || isPicoOs6Hardware()

  private fun isPicoOs6Hardware(): Boolean {
    if (!PicoDevice.isPicoDevice) return false
    val major = android.os.Build.DISPLAY.substringBefore('.').toIntOrNull() ?: return false
    return major >= 6
  }

  /** Registers once per process. A build with no marked activity registers nothing. */
  @JvmStatic
  @Synchronized
  fun install(application: Application) {
    if (installed) return
    installed = true
    this.application = application
    immersiveClass = application.immersiveActivityName() ?: return
    application.registerActivityLifecycleCallbacks(this)
  }

  /** The immersive activity when it is alive and not finishing, else null. */
  internal fun immersiveActivity(): Activity? =
    current?.get()?.takeUnless { it.isFinishing || it.isDestroyed }

  private fun isImmersive(activity: Activity): Boolean =
    activity.componentName.className == immersiveClass

  private fun hidePanelWindows() {
    val iterator = panels.iterator()
    while (iterator.hasNext()) {
      val panel = iterator.next().get()
      if (panel == null || panel.isFinishing || panel.isDestroyed) {
        iterator.remove()
      } else {
        panel.moveTaskToBack(true)
      }
    }
  }

  /**
   * Brings the panel tasks back to the front when the scene is torn down.
   * moveTaskToBack pushed them behind Home, so nothing surfaces them on its
   * own: VRActivity.finish() would leave the user on the launcher. Only runs
   * while the immersive activity is finishing — a stop that keeps it alive
   * (OS home pressed inside the scene) must not steal the space back.
   */
  private fun maybeRestorePanelWindows(activity: Activity) {
    if (!restorePending || !activity.isFinishing) return
    restorePending = false
    val manager = application?.getSystemService(ActivityManager::class.java) ?: return
    // moveTaskToFront needs MANAGE_ACTIVITY_TASKS (signature) on PICO, so the
    // relaunch is the real path there. One intent per activity class: a stale
    // duplicate instance must not spawn a second window container.
    val relaunched = mutableSetOf<Class<*>>()
    var restored = false
    val iterator = panels.iterator()
    while (iterator.hasNext()) {
      val panel = iterator.next().get()
      if (panel == null || panel.isDestroyed) {
        iterator.remove()
        continue
      }
      try {
        manager.moveTaskToFront(panel.taskId, 0)
        restored = true
      } catch (t: Throwable) {
        if (!relaunched.add(panel.javaClass)) continue
        Log.w("ImmersiveActivityTracker", "moveTaskToFront failed; relaunching the panel", t)
        // Clone the activity's own intent so detail panels keep their
        // component and props extras; a bare Intent(cls) would self-close.
        val relaunch =
          (panel.intent?.let { Intent(it) } ?: Intent(panel, panel.javaClass))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
        try {
          panel.startActivity(relaunch)
          restored = true
        } catch (t2: Throwable) {
          Log.w("ImmersiveActivityTracker", "could not restore the panel task", t2)
        }
      }
    }
    // Every panel may have been reclaimed while hidden; a bare finish would
    // strand the user on the launcher, so relaunch the app itself.
    if (!restored && sawPanel) {
      val app = application ?: return
      app.packageManager.getLaunchIntentForPackage(app.packageName)?.let {
        app.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }
  }

  override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
    if (isImmersive(activity)) {
      current = WeakReference(activity)
    } else {
      panels.add(WeakReference(activity))
      sawPanel = true
    }
  }

  override fun onActivityStarted(activity: Activity) {
    // A panel surfacing while the scene is front must never render inside
    // it. If the system still delivers its resume, VRActivity's own
    // callback finishes the scene under the mutual-exclusion contract. The
    // immersiveActivity() guard lets the exit path's own panel relaunch
    // through: by the time it starts, the scene is already finishing.
    if (hidePanels && immersiveFront && !isImmersive(activity) && immersiveActivity() != null) {
      activity.moveTaskToBack(true)
    }
  }

  override fun onActivityResumed(activity: Activity) {
    if (!isImmersive(activity)) return
    immersiveFront = true
    restorePending = true
    if (hidePanels) hidePanelWindows()
  }

  override fun onActivityPaused(activity: Activity) {
    if (isImmersive(activity)) immersiveFront = false
  }

  override fun onActivityStopped(activity: Activity) {
    if (hidePanels && isImmersive(activity)) maybeRestorePanelWindows(activity)
  }

  override fun onActivityDestroyed(activity: Activity) {
    if (current?.get() === activity) {
      current = null
      immersiveFront = false
      if (hidePanels) maybeRestorePanelWindows(activity)
    }
    val iterator = panels.iterator()
    while (iterator.hasNext()) {
      if (iterator.next().get() === activity) iterator.remove()
    }
  }

  override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
}
