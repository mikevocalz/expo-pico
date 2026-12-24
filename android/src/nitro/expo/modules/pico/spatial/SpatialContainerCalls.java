package expo.modules.pico.spatial;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.pico.spatial.core.container.ContextExtKt;
import com.pico.spatial.core.container.Form;
import com.pico.spatial.core.container.SpatialContainer;
import com.pico.spatial.core.container.SpatialContainerApis;
import com.pico.spatial.core.container.SpatialContainerManager;
import com.pico.spatial.core.container.SpatialContainerType;
import com.pico.spatial.core.container.Stage;
import com.pico.spatial.core.container.StageProperties;
import com.pico.spatial.core.container.WindowContainer;
import com.pico.spatial.core.container.WindowContainerProperties;

import kotlin.Unit;

/**
 * Every call into `com.pico.spatial.core.container`, checked with javap
 * against com.pico.spatial.core:core:6.3.4.
 *
 * Java on purpose. SpatialContainerManager's statics are public on the JVM
 * (@JvmStatic), but R8 left Kotlin metadata on the class that marks it
 * internal, so Kotlin refuses to call it. Java reads only the bytecode. The
 * same holds for the `$spatialsdk_core_core` members used here: they are the
 * SDK's Kotlin-internal registration calls, which its Compose `ui` artifacts
 * normally make. This package does not link `ui`, so it registers the two
 * containers it opens itself. Several of these classes carry
 * `@RestrictTo(LIBRARY_GROUP_PREFIX)`, hence the lint suppression.
 *
 * Callers must check SpatialContainerBridge.status first and catch Throwable:
 * on PICO OS 5 these calls fail with NoClassDefFoundError.
 */
@SuppressLint("RestrictedApi")
final class SpatialContainerCalls {
  private SpatialContainerCalls() {}

  /** The three subclasses of the SDK's `SpatialContainer.OpenResult`. */
  interface StageOpenListener {
    /** `OpenResult.Allowed`. */
    void onAllowed();

    /** `OpenResult.NotAllowed`. */
    void onNotAllowed();

    /** `OpenResult.Failure` with its `resultCode` and `error`. */
    void onFailure(int resultCode, @Nullable Throwable error);
  }

  /**
   * `SpatialContainerManager.openWindowContainer` throws
   * "WindowContainer(name) not registered" for a name its registry does not
   * hold, so the name is registered first.
   */
  static void openWindowContainer(
      @NonNull Context context,
      @NonNull String name,
      @NonNull Class<? extends Activity> target,
      @Nullable String tag) {
    SpatialContainerManager manager = SpatialContainerManager.INSTANCE;
    if (!manager.isContainerRegistered$spatialsdk_core_core(
        name, SpatialContainerType.WINDOW_CONTAINER)) {
      manager.registerWindowContainer$spatialsdk_core_core(
          new WindowContainerProperties(
              name, null, null, null, null, null, null, null, null, null, null, target),
          (containerId, properties) -> new WindowContainer(containerId, properties));
    }
    SpatialContainerManager.openWindowContainer(context, name, target, tag, null);
  }

  static void closeWindowContainer(@NonNull String name, @Nullable String tag) {
    SpatialContainerManager.closeWindowContainer(name, tag);
  }

  /** `SpaceState.name()`: UNKNOWN, SHARED_SPACE or FULL_SPACE. */
  @NonNull
  static String selfSpaceStateName(@NonNull Context context) {
    return ContextExtKt.getSelfSpaceState(context).name();
  }

  /**
   * Registers a Stage named `name` that hosts `target`, unless the name is
   * registered already, and asks the OS to open it.
   *
   * `onStateEvent` runs for every `SpatialContainerStateEvent` of the Stage
   * the OS creates (ON_STAGED, ON_UNSTAGED, focus and sight changes), on the
   * thread the SDK dispatches it on.
   *
   * The SDK reports the result through `listener` only when the framework
   * call returns. It catches a throw from that call and drops it, and then
   * `listener` is never called.
   */
  static void openStage(
      @NonNull Context context,
      @NonNull String name,
      @NonNull Class<? extends Activity> target,
      @NonNull Runnable onStateEvent,
      @NonNull StageOpenListener listener) {
    SpatialContainerManager manager = SpatialContainerManager.INSTANCE;
    if (!manager.isContainerRegistered$spatialsdk_core_core(name, SpatialContainerType.STAGE)) {
      manager.registerStage$spatialsdk_core_core(
          new StageProperties(name, null, null, null, target, null, null, null),
          (containerId, properties) -> {
            Stage stage = new Stage(containerId, properties);
            // The SDK calls this factory from a framework callback with no
            // catch of its own, so nothing may escape from here.
            try {
              stage.getStateObservable().addObserver((owner, event) -> onStateEvent.run());
            } catch (Throwable error) {
              Log.w("ExpoPicoSpatial", "Stage state observer not registered", error);
            }
            return stage;
          });
    }
    SpatialContainerManager.openStageForResult(
        context,
        name,
        null,
        null,
        null,
        null,
        null,
        null,
        result -> {
          if (result instanceof SpatialContainer.OpenResult.Allowed) {
            listener.onAllowed();
          } else if (result instanceof SpatialContainer.OpenResult.NotAllowed) {
            listener.onNotAllowed();
          } else if (result instanceof SpatialContainer.OpenResult.Failure) {
            listener.onFailure(
                result.getResultCode(), ((SpatialContainer.OpenResult.Failure) result).getError());
          } else {
            listener.onFailure(result.getResultCode(), null);
          }
          return Unit.INSTANCE;
        });
  }

  /** What `SpatialContainerManager.closeStage(name)` calls, keeping its boolean. */
  static boolean closeStage(@NonNull String name) {
    return SpatialContainerApis.closeSpatialContainer(name, null, SpatialContainerType.STAGE);
  }

  /**
   * `{minWidth, maxWidth, minHeight, maxHeight, minDepth, maxDepth}` in dp for
   * the form of the WindowContainer hosting `activity`.
   *
   * @throws IllegalStateException when the SDK holds no container for it.
   */
  @NonNull
  static int[] windowContainerSystemConstraints(@NonNull Activity activity) {
    SpatialContainer container = ContextExtKt.retrieveSpatialContainer(activity);
    Form form = null;
    if (container instanceof WindowContainer) {
      form = ((WindowContainer) container).getProperties().getForm();
    }
    return SpatialContainerManager.getWindowContainerSystemConstraints(
        form == null ? Form.PLANAR : form);
  }

  /**
   * Resizes the container hosting `activity`. The SDK keeps its current depth.
   *
   * @throws IllegalStateException when the SDK holds no container for it.
   */
  static void resizeWindowContainer(@NonNull Activity activity, int width, int height) {
    SpatialContainerManager.resizeWindowContainer(containerId(activity), width, height);
  }

  /**
   * Minimizes or restores the container hosting `activity`. The SDK returns
   * false, after logging why, when no Stage is open or it holds no container
   * with this id.
   */
  static boolean setWindowContainerMinimized(@NonNull Activity activity, boolean minimized) {
    int id = containerId(activity);
    return minimized
        ? SpatialContainerManager.minimizeWindowContainerById(id)
        : SpatialContainerManager.restoreWindowContainerById(id);
  }

  private static int containerId(@NonNull Activity activity) {
    return ContextExtKt.retrieveSpatialContainer(activity).getContainerId$spatialsdk_core_core();
  }
}
