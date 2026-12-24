import {
  addAppFunctionHandlers,
  getPicoRuntimeInfo,
  type AppFunctionHandler,
} from '@expo-pico/core';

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
};

/** Starts answering App Function calls. Called once from index.js. */
export function registerAppFunctions(): void {
  addAppFunctionHandlers(APP_FUNCTION_HANDLERS);
}
