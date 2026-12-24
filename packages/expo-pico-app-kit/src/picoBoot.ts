// Boot-time wiring. Call once from app/_layout.tsx inside a useEffect.
//
// 1. Builds the capability cache (synchronous probes against every
//    expo-pico-* native module). Subsequent calls to getPicoCapabilities()
//    return this snapshot — UI surfaces can read it without re-probing.
// 2. Logs the capability table once so dev builds surface which AARs
//    landed.
// 3. Applies the requested window size or minimized state with
//    setWindowContainerProperties. Resolves false, and the manifest
//    <layout> size stays, when the Spatial SDK is not linked.

import {
  refreshPicoCapabilities,
  logPicoCapabilities,
  type PicoCapabilities,
} from './picoCapabilities';
import { setWindowContainerProperties, type WindowProperties } from './picoSpatial';

export type BootOptions = WindowProperties;

let booted = false;

export async function bootPico(options: BootOptions = {}): Promise<PicoCapabilities> {
  if (booted) {
    return refreshPicoCapabilities();
  }
  booted = true;

  const caps = refreshPicoCapabilities();
  if (__DEV__) logPicoCapabilities();

  // Not awaited: boot does not wait on the window call, which resolves false
  // instead of rejecting.
  if (Object.keys(options).length > 0) {
    void setWindowContainerProperties(options);
  }

  return caps;
}
