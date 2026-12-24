// Boot-time wiring. Call once from app/_layout.tsx inside a useEffect.
//
// 1. Builds the capability cache (synchronous probes against every
//    expo-pico-* native module). Subsequent calls to getPicoCapabilities()
//    return this snapshot — UI surfaces can read it without re-probing.
// 2. Logs the capability table once so dev builds surface which AARs
//    landed.
// 3. Asks the Pico Spatial SDK to apply the requested 2D panel
//    dimensions via setWindowContainerProperties. No-op when the
//    Spatial SDK AAR is absent; the manifest <layout> defaults apply
//    on first install and Pico caches the user's manual resize after
//    that.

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

  // Fire-and-forget the panel resize. We don't await — if the legacy
  // PVR-prefixed Spatial SDK AAR isn't on the classpath, the call
  // rejects fast and we don't want to block boot on a network-ish
  // error path. (Distinct from the modern PPS Maven deps, which
  // expo-pico-core resolves automatically.)
  if (Object.keys(options).length > 0) {
    setWindowContainerProperties(options).catch(() => {
      /* picoSpatial already warned once */
    });
  }

  return caps;
}
