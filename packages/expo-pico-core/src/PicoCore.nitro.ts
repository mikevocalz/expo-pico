import { Android, type HybridObject } from 'react-native-nitro-modules';

/**
 * Build identity, prebuild-declared config, and SDK/capability probing.
 * XR runtime surfaces live in PicoRuntime.
 */

export type PicoXRMode = 'mobile' | 'pico-os5' | 'pico-swan' | 'quest';
export type PicoAppType = 'vr' | 'mr' | '2d';
export type PicoTargetProfile = 'legacy' | 'pico4' | 'pico4ultra' | 'swan' | 'unknown';

/**
 * Outcome of `requestImmersivePermission`. `no_immersive_activity` means the
 * request got no answer: the immersive activity was not alive, so nothing was
 * asked, or it was destroyed before the user answered the dialog.
 */
export type PicoPermissionStatus =
  'granted' | 'denied' | 'never_ask_again' | 'no_immersive_activity';

export type PicoCapabilityName =
  | 'handTracking'
  | 'passthrough'
  | 'sceneUnderstanding'
  | 'eyeTracking'
  | 'faceTracking'
  | 'bodyTracking'
  | 'spatialAudio'
  | 'foveatedRendering'
  | 'highSamplingRateSensors'
  | 'boundary'
  | 'sceneMesh'
  | 'picoSenseController'
  | 'motionTracker'
  | 'controllerHaptics'
  | 'openXrLoader'
  | 'developerTools'
  | 'entitlementCheck';

/** Mirror of the capability flags set at prebuild. */
export interface PicoDeclaredCapabilities {
  handTracking: boolean;
  passthrough: boolean;
  sceneUnderstanding: boolean;
  eyeTracking: boolean;
  faceTracking: boolean;
  bodyTracking: boolean;
  spatialAudio: boolean;
  foveatedRendering: boolean;
  highSamplingRateSensors: boolean;
  boundary: boolean;
  sceneMesh: boolean;
  picoSenseController: boolean;
  motionTracker: boolean;
  controllerHaptics: boolean;
  openXrLoader: boolean;
  ndkAbiFilters: boolean;
  developerTools: boolean;
  entitlementCheck: boolean;
}

/**
 * Capability check. `fullyAvailable` is the only one callers should gate on;
 * it is also false when this package has no native code for the capability,
 * whatever the other fields say.
 */
export interface PicoCapabilitySnapshotEntry {
  name: PicoCapabilityName;
  declared: boolean;
  systemFeature?: string;
  systemFeatureAvailable?: boolean;
  sdkClassFound?: string;
  sdkAvailable: boolean;
  fullyAvailable: boolean;
}

export interface PicoDeclaredFeature {
  name: string;
  required: boolean;
  glEsVersion?: string;
}

export interface PicoDeclaredPermission {
  name: string;
  granted: boolean;
}

// Android only: PICO OS is Android. On other platforms `new PicoCore()` throws,
// which the JS resolver turns into the native-absent defaults.
@Android({ language: 'kotlin', implementation: { className: 'HybridPicoCore' } })
export declare class PicoCore extends HybridObject {
  constructor();

  readonly isPicoBuild: boolean;
  readonly isPicoDevice: boolean;
  readonly spatialMode: string;
  readonly containerMode: string;
  readonly targetProfile: PicoTargetProfile;
  readonly xrMode: PicoXRMode;
  readonly appType: PicoAppType;

  readonly picoAppId?: string;
  readonly picoAppKey?: string;
  readonly hasPlatformIdentity: boolean;
  readonly hasIapIdentity: boolean;

  readonly picoOsVersion?: string;
  readonly deviceModel?: string;
  readonly emulatorOptimizations: boolean;
  readonly swanRuntimeInitialized: boolean;
  readonly os5RuntimeInitialized: boolean;

  readonly platformSdkPresent: boolean;
  readonly platformSdkVersion?: string;

  readonly declaredCapabilities: PicoDeclaredCapabilities;
  readonly declaredRefreshRates: number[];
  readonly declaredTargetDevices: string[];

  hasSystemFeature(name: string): Promise<boolean>;
  getDeclaredFeatures(): Promise<PicoDeclaredFeature[]>;
  getDeclaredPermissions(): Promise<PicoDeclaredPermission[]>;

  /** Per-surface reflection probe: SDK class name -> resolved on classpath. */
  getPlatformSdkProbe(): Promise<Record<string, boolean>>;

  getCapabilitySnapshot(): Promise<PicoCapabilitySnapshotEntry[]>;

  /**
   * Start this app's immersive activity so it takes over the display.
   *
   * PICO and Horizon OS launch an app as a flat 2D panel. An OpenXR renderer
   * drawing inside that panel stays inside it: the panel is still there,
   * floating in the scene, because the scene *is* the panel. Exclusive display
   * needs a separate Activity, which is Viro's `.VRActivity`.
   *
   * The config plugin marks that activity with the
   * `expo.modules.pico.IMMERSIVE_ACTIVITY` meta-data, and this finds it
   * through `PackageManager` by that marker. Its intent filters are renamed
   * or removed so it never shows as a second library tile, so the marker,
   * not a filter, is what identifies it. Resolves `false` on phone builds
   * and when no activity is marked.
   */
  enterImmersiveScene(): Promise<boolean>;

  /** Whether this headset build has a marked immersive activity. */
  hasImmersiveActivity(): Promise<boolean>;

  /**
   * Finish the immersive activity and return to the 2D panel.
   *
   * `react-viro`'s `exitVRScene()` cannot do this here: it delegates to
   * `NativeModules.VRLauncher`, a module the Viro plugin never generates, and
   * is explicitly a no-op when that module is absent — so a back button wired
   * to it does nothing on PICO.
   *
   * Resolves `false` when the immersive activity is not the one in front,
   * which makes it safe to call from a shared back handler: it will not finish
   * the panel by mistake.
   */
  exitImmersiveScene(): Promise<boolean>;

  /**
   * Ask for one runtime permission from the immersive activity itself.
   *
   * `PermissionsAndroid.request` goes through the React context's current
   * activity, and while the immersive activity is in front that can still be
   * the 2D panel's MainActivity. The system then opens the grant dialog in the
   * panel's task, the panel comes forward, and react-viro's VRActivity finishes
   * itself when another activity of the app resumes: XR closed about 0.4 s
   * after entry on a Quest 3S. Asking through the immersive activity keeps the
   * dialog in its task, so the panel never resumes.
   *
   * Resolves without prompting when the permission is already granted, and
   * with `no_immersive_activity` when that activity is not alive.
   */
  requestImmersivePermission(permission: string): Promise<PicoPermissionStatus>;
  /** Undefined when the capability has no system-feature key to check. */
  isCapabilityAvailable(name: PicoCapabilityName): Promise<boolean | undefined>;
}

export * from '#nitro/PicoCore';
