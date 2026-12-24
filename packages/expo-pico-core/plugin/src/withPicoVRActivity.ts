import type { AndroidConfig } from '@expo/config-plugins';

import { MANIFEST_META } from './constants';
import type { ResolvedPicoOptions } from './types';

/**
 * Reference to the Viro plugin's auto-generated immersive activity. The
 * `@reactvision/react-viro` Expo plugin always emits `.VRActivity` in the
 * app's package when `xRMode` includes `QUEST` (and now `PICO`). Our PICO
 * manifest overlay merges into that activity to add the meta-data PICO OS
 * needs to grant exclusive OpenXR display access, and to drop its
 * intent-filters so it never becomes a launcher tile.
 *
 * Architecture: `MainActivity` stays a 2D panel app (window-container or
 * 2D launcher). The user enters immersive XR via a button that mounts
 * `ViroXRSceneNavigator`, which sets the scene intent on the shared JS
 * bridge and calls `VRLauncher.launchVRScene()` → starts `.VRActivity` →
 * VRActivity mounts `"VRQuestScene"` (auto-registered by @reactvision/
 * react-viro to `ViroQuestEntryPoint`) → that renders ViroVRSceneNavigator
 * with the intent's scene. MainActivity stays alive in the back stack;
 * back-press in VR returns to the panel.
 */
const VR_ACTIVITY_NAME = '.VRActivity';

/**
 * Mark `.VRActivity` as PICO's immersive activity. Idempotent.
 *
 * Mutates:
 *   1. `.VRActivity` <intent-filter>: a single `tools:node="removeAll"`
 *      marker, so the PICO variant drops every intent-filter the main
 *      manifest gave this activity. An older @reactvision/react-viro wrote
 *      MAIN + com.oculus.intent.category.VR there, which PICO OS listed as a
 *      second app-library tile. VRLauncher starts VRActivity with an explicit
 *      intent, and PICO runs it immersive with no intent-filter (checked on a
 *      PICO 4 Ultra, OS 5.15.7), so the activity needs none.
 *   2. `.VRActivity` <meta-data>: `com.pico.spatial.mode=full-space` so the
 *      activity gets the exclusive HMD surface (not a 2D window-container).
 *   3. `.VRActivity` <meta-data>: `pvr.app.type=vr` activity-scope override
 *      so PICO treats VRActivity as immersive even when the app-level type
 *      is `mr` (panel + immersive coexist).
 *
 * Gated on `appType` being `vr` or `mr`: only those host an XR scene.
 */
export function applyVRActivityContract(
  manifest: AndroidConfig.Manifest.AndroidManifest,
  options: ResolvedPicoOptions
): AndroidConfig.Manifest.AndroidManifest {
  if (options.appType !== 'vr' && options.appType !== 'mr') {
    return manifest;
  }

  ensureToolsNamespace(manifest);

  const application = ensureApplication(manifest);
  application.activity = application.activity ?? [];

  let activity = application.activity.find((a: any) => a.$?.['android:name'] === VR_ACTIVITY_NAME);
  if (!activity) {
    activity = {
      $: { 'android:name': VR_ACTIVITY_NAME, 'tools:node': 'merge' },
    } as any;
    application.activity.push(activity);
  } else if (!activity.$?.['tools:node']) {
    activity.$ = { ...activity.$, 'tools:node': 'merge' };
  }

  clearVRActivityIntentFilters(activity);
  // 'full-space' is PICO OS 6's full-environment-takeover mode. 'immersive'
  // is the legacy pre-OS6 value and on OS 6 only gives a contained
  // immersive surface — splats render as a 3D object in front rather than
  // surrounding the user. 'full-space' grants the entire HMD FoV.
  upsertActivityMeta(activity, MANIFEST_META.SPATIAL_MODE, 'full-space');
  upsertActivityMeta(activity, MANIFEST_META.PVR_APP_TYPE, 'vr');

  return manifest;
}

/**
 * Replaces whatever filters `.VRActivity` has in this overlay with one
 * `<intent-filter tools:node="removeAll"/>`. Drops the MAIN + PICO/OpenXR
 * filter older versions of this plugin wrote, and strips main-manifest
 * filters from the merged PICO manifest.
 */
function clearVRActivityIntentFilters(activity: any): void {
  activity['intent-filter'] = [{ $: { 'tools:node': 'removeAll' } }];
}

function upsertActivityMeta(activity: any, name: string, value: string): void {
  activity['meta-data'] = activity['meta-data'] ?? [];
  const existing = activity['meta-data'].find((m: any) => m.$?.['android:name'] === name);
  if (existing) {
    existing.$['android:value'] = value;
  } else {
    activity['meta-data'].push({
      $: { 'android:name': name, 'android:value': value },
    });
  }
}

/**
 * Emit `<layout>` with the default and minimum panel dimensions on
 * `.MainActivity` when the user sets the Horizon-parity panel size in the
 * plugin options. Mirrors expo-horizon-core's `withPanelSize`. Idempotent:
 * re-applying replaces existing `<layout>` attrs with current values.
 *
 * Skipped when no dimension is provided — leaves PICO's default
 * window-container sizing in effect.
 */
export function applyPanelSize(
  manifest: AndroidConfig.Manifest.AndroidManifest,
  options: ResolvedPicoOptions
): AndroidConfig.Manifest.AndroidManifest {
  const attrs: Record<string, string> = {};
  if (options.defaultWidth) attrs['android:defaultWidth'] = options.defaultWidth;
  if (options.defaultHeight) attrs['android:defaultHeight'] = options.defaultHeight;
  if (options.minWidth) attrs['android:minWidth'] = options.minWidth;
  if (options.minHeight) attrs['android:minHeight'] = options.minHeight;
  if (Object.keys(attrs).length === 0) return manifest;

  const application = ensureApplication(manifest);
  application.activity = application.activity ?? [];

  let activity = application.activity.find((a: any) => a.$?.['android:name'] === '.MainActivity');
  if (!activity) {
    activity = {
      $: { 'android:name': '.MainActivity', 'tools:node': 'merge' },
    } as any;
    application.activity.push(activity);
  } else if (!activity.$?.['tools:node']) {
    activity.$ = { ...activity.$, 'tools:node': 'merge' };
  }

  (activity as any).layout = [{ $: attrs }];

  return manifest;
}

function ensureToolsNamespace(manifest: AndroidConfig.Manifest.AndroidManifest): void {
  const root = manifest.manifest;
  root.$ = root.$ ?? ({} as any);
  if (!root.$['xmlns:tools']) {
    root.$['xmlns:tools'] = 'http://schemas.android.com/tools';
  }
  if (!root.$['xmlns:android']) {
    root.$['xmlns:android'] = 'http://schemas.android.com/apk/res/android';
  }
}

function ensureApplication(manifest: AndroidConfig.Manifest.AndroidManifest): any {
  manifest.manifest.application = manifest.manifest.application ?? [];
  if (manifest.manifest.application.length === 0) {
    manifest.manifest.application.push({ $: {} } as any);
  }
  return manifest.manifest.application[0];
}

export default applyVRActivityContract;
