import {
  addAppFunctionHandlers,
  capabilities,
  getPicoRuntimeInfo,
  isHapticsAvailable,
  isPassthroughAvailable,
  pulseHaptic,
  setPassthrough,
  type AppFunctionHandler,
  type PicoFoveationLevel,
} from '@expo-pico/core';

const FOVEATION_LEVELS: readonly PicoFoveationLevel[] = ['off', 'low', 'medium', 'high', 'dynamic'];

type CheckResult = { ok: true; value?: unknown } | { ok: false; error: string };

async function check(run: () => Promise<unknown>): Promise<CheckResult> {
  try {
    const value = await run();
    return value === undefined ? { ok: true } : { ok: true, value };
  } catch (error) {
    // Native errors carry a Java stack after the first line; the first line is the message.
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message.split('\n')[0] ?? message };
  }
}

/**
 * The example's App Functions, keyed by the ids declared under `appFunctions`
 * in app.config.ts. Android 16 (PICO OS 6) can call them without the app on
 * screen: `yarn pico:app-function invoke --device <serial> --function getRuntimeInfo`.
 */
export const APP_FUNCTION_HANDLERS: Readonly<Record<string, AppFunctionHandler>> = {
  /** What this build targets and what it runs on. Leaves out the app id and key. */
  getRuntimeInfo: () => {
    const info = getPicoRuntimeInfo();
    return {
      xrMode: info.xrMode,
      appType: info.appType,
      spatialMode: info.spatialMode,
      targetProfile: info.targetProfile,
      isPicoDevice: info.isPicoDevice,
      picoOsVersion: info.picoOsVersion,
      deviceModel: info.deviceModel,
    };
  },

  /**
   * Calls the renderer's passthrough, haptics and foveation methods on the live
   * immersive view and reports what each one answered, so a device or emulator
   * run can check them without a controller:
   * `yarn pico:app-function invoke --device <serial> --function runXrChecks
   * --params '{"passthrough":true,"foveation":"high"}'`.
   * Each call fails on its own; the rest still run. Outside the immersive scene
   * the calls fail with the renderer's "no view" message.
   */
  runXrChecks: async (parameters) => {
    const passthrough = parameters.passthrough !== false;
    const foveation = parameters.foveation ?? 'high';
    if (!FOVEATION_LEVELS.includes(foveation as PicoFoveationLevel))
      throw new Error(`INVALID_ARGUMENT: foveation must be one of ${FOVEATION_LEVELS.join(', ')}.`);
    return {
      available: { passthrough: isPassthroughAvailable(), haptics: isHapticsAvailable() },
      passthrough: await check(() => setPassthrough(passthrough)),
      passthroughActive: await check(() => capabilities.display.isPassthroughActive()),
      haptics: await check(() => pulseHaptic('both', 0.5, 50)),
      foveation: await check(() =>
        capabilities.display.setFoveationLevel(foveation as PicoFoveationLevel)
      ),
    };
  },
};

/** Starts answering App Function calls. Called once from index.js. */
export function registerAppFunctions(): void {
  addAppFunctionHandlers(APP_FUNCTION_HANDLERS);
}
