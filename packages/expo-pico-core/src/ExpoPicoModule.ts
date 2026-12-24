import { resolvePicoCore, resolvePicoRuntime } from './hybrid';

import type { PicoCore, PicoPermissionStatus } from './PicoCore.nitro';
import type { PicoRuntime } from './PicoRuntime.nitro';
import type {
  PicoCapabilitySnapshotEntry,
  PicoDeclaredCapabilities,
  PicoFoveationLevel,
  PicoHighRateSensor,
} from './types';

/**
 * Nitro-backed replacement for the former Expo Modules default export.
 *
 * Keeps the shape the rest of the package consumes: sync properties and
 * `| null` where the Nitro spec has optionals. The undefined/null translation
 * happens here and nowhere else.
 */

function core(): PicoCore | null {
  return resolvePicoCore();
}

function runtime(): PicoRuntime | null {
  return resolvePicoRuntime();
}

/** The PicoRuntime HybridObject, or null when the native library is absent. */
export function getPicoRuntimeAdapter(): PicoRuntime | null {
  return runtime();
}

const nn = <T>(v: T | undefined): T | null => (v === undefined ? null : v);

const UNAVAILABLE = 'PICO native library not present in this build';

function requireRuntime(): PicoRuntime {
  const r = runtime();
  if (!r) throw new Error(UNAVAILABLE);
  return r;
}

const EMPTY_CAPABILITIES: PicoDeclaredCapabilities = {
  handTracking: false,
  passthrough: false,
  sceneUnderstanding: false,
  eyeTracking: false,
  faceTracking: false,
  bodyTracking: false,
  spatialAudio: false,
  foveatedRendering: false,
  highSamplingRateSensors: false,
  boundary: false,
  sceneMesh: false,
  picoSenseController: false,
  motionTracker: false,
  controllerHaptics: false,
  openXrLoader: false,
  ndkAbiFilters: false,
  developerTools: false,
  entitlementCheck: false,
};

const ExpoPicoModule = {
  // ── Build + device identity ───────────────────────────────────────────────
  get isPicoBuild(): boolean {
    return core()?.isPicoBuild ?? false;
  },
  get isPicoDevice(): boolean {
    return core()?.isPicoDevice ?? false;
  },
  get spatialMode(): string {
    return core()?.spatialMode ?? 'none';
  },
  get targetProfile(): string {
    return core()?.targetProfile ?? 'unknown';
  },
  get containerMode(): string {
    return core()?.containerMode ?? 'none';
  },
  get xrMode(): string {
    return core()?.xrMode ?? 'mobile';
  },
  get appType(): string {
    return core()?.appType ?? '2d';
  },
  get picoAppId(): string | null {
    return nn(core()?.picoAppId);
  },
  get picoAppKey(): string | null {
    return nn(core()?.picoAppKey);
  },
  get hasPlatformIdentity(): boolean {
    return core()?.hasPlatformIdentity ?? false;
  },
  get hasIapIdentity(): boolean {
    return core()?.hasIapIdentity ?? false;
  },
  get picoOsVersion(): string | null {
    return nn(core()?.picoOsVersion);
  },
  get deviceModel(): string | null {
    return nn(core()?.deviceModel);
  },
  get emulatorOptimizations(): boolean {
    return core()?.emulatorOptimizations ?? false;
  },
  get swanRuntimeInitialized(): boolean {
    return core()?.swanRuntimeInitialized ?? false;
  },
  get os5RuntimeInitialized(): boolean {
    return core()?.os5RuntimeInitialized ?? false;
  },

  // ── Platform SDK reflection probe ─────────────────────────────────────────
  get platformSdkPresent(): boolean {
    return core()?.platformSdkPresent ?? false;
  },
  get platformSdkVersion(): string | null {
    return nn(core()?.platformSdkVersion);
  },

  // ── Prebuild-declared config ──────────────────────────────────────────────
  get declaredCapabilities(): PicoDeclaredCapabilities {
    return core()?.declaredCapabilities ?? EMPTY_CAPABILITIES;
  },
  get declaredRefreshRates(): number[] {
    return core()?.declaredRefreshRates ?? [];
  },
  get declaredTargetDevices(): string[] {
    return core()?.declaredTargetDevices ?? [];
  },

  // ── Runtime introspection ─────────────────────────────────────────────────
  async hasSystemFeature(name: string): Promise<boolean> {
    return (await core()?.hasSystemFeature(name)) ?? false;
  },
  async getDeclaredFeatures() {
    return (await core()?.getDeclaredFeatures()) ?? [];
  },
  async getDeclaredPermissions() {
    return (await core()?.getDeclaredPermissions()) ?? [];
  },
  async getPlatformSdkProbe(): Promise<Record<string, boolean>> {
    return (await core()?.getPlatformSdkProbe()) ?? {};
  },
  async enterImmersiveScene(): Promise<boolean> {
    return (await core()?.enterImmersiveScene()) ?? false;
  },

  async exitImmersiveScene(): Promise<boolean> {
    return (await core()?.exitImmersiveScene()) ?? false;
  },

  async requestImmersivePermission(permission: string): Promise<PicoPermissionStatus> {
    return (await core()?.requestImmersivePermission(permission)) ?? 'no_immersive_activity';
  },

  async hasImmersiveActivity(): Promise<boolean> {
    return (await core()?.hasImmersiveActivity()) ?? false;
  },

  async getCapabilitySnapshot(): Promise<PicoCapabilitySnapshotEntry[]> {
    const entries = (await core()?.getCapabilitySnapshot()) ?? [];
    // The spec uses optionals; types.ts uses nulls. Normalise per entry —
    // scalars are handled by nn() but nested structs need mapping.
    return entries.map((e) => ({
      name: e.name,
      declared: e.declared,
      systemFeature: nn(e.systemFeature),
      systemFeatureAvailable: nn(e.systemFeatureAvailable),
      sdkClassFound: nn(e.sdkClassFound),
      sdkAvailable: e.sdkAvailable,
      fullyAvailable: e.fullyAvailable,
    }));
  },
  async isCapabilityAvailable(name: Parameters<PicoCore['isCapabilityAvailable']>[0]) {
    return nn(await core()?.isCapabilityAvailable(name));
  },

  // ── XR display ────────────────────────────────────────────────────────────
  async getSupportedRefreshRates(): Promise<number[] | null> {
    return nn(await runtime()?.getSupportedRefreshRates());
  },
  async setFoveationLevel(level: PicoFoveationLevel): Promise<boolean> {
    return requireRuntime().setFoveationLevel(level);
  },
  async setPassthroughEnabled(enabled: boolean): Promise<boolean> {
    return requireRuntime().setPassthroughEnabled(enabled);
  },
  async isPassthroughActive(): Promise<boolean | null> {
    return nn(await runtime()?.isPassthroughActive());
  },

  // ── Hand tracking ─────────────────────────────────────────────────────────
  async enableHandTracking(): Promise<boolean> {
    return requireRuntime().enableHandTracking();
  },
  async disableHandTracking(): Promise<boolean> {
    return requireRuntime().disableHandTracking();
  },

  // ── Controller haptics ────────────────────────────────────────────────────
  async triggerHaptic(
    hand: 'left' | 'right',
    amplitude: number,
    durationMs: number
  ): Promise<boolean> {
    return requireRuntime().triggerHaptic(hand, amplitude, durationMs);
  },

  // ── Sensors ───────────────────────────────────────────────────────────────
  async getHighRateSensors(): Promise<PicoHighRateSensor[]> {
    return (await runtime()?.getHighRateSensors()) ?? [];
  },
};

export default ExpoPicoModule;
