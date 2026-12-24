// Boot-time wiring. Call once from app/_layout.tsx inside a useEffect.
//
// 1. Builds the capability cache: synchronous probes against every
//    expo-pico-* package, then @expo-pico/core's asynchronous check for
//    handTracking and passthrough. Later getPicoCapabilities() calls return
//    this snapshot, so UI surfaces can read it without probing again.
// 2. Logs the capability table once in dev builds.
// 3. Applies the requested window size or minimized state with
//    setWindowContainerProperties. Resolves false, and the manifest
//    <layout> size stays, when the Spatial SDK is not linked.

import {
  loadPicoCapabilities,
  logPicoCapabilities,
  type PicoCapabilities,
} from './picoCapabilities';
import { setWindowContainerProperties, type WindowProperties } from './picoSpatial';

export type BootOptions = WindowProperties;

let booted = false;

export async function bootPico(options: BootOptions = {}): Promise<PicoCapabilities> {
  if (booted) {
    return loadPicoCapabilities();
  }
  booted = true;

  const caps = await loadPicoCapabilities();
  if (__DEV__) logPicoCapabilities();

  // Not awaited: boot does not wait on the window call, which resolves false
  // instead of rejecting.
  if (Object.keys(options).length > 0) {
    void setWindowContainerProperties(options);
  }

  return caps;
}
