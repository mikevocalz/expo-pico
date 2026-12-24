export type PicoCapabilities = {
    account: boolean;
    iap: boolean;
    achievement: boolean;
    leaderboard: boolean;
    friend: boolean;
    push: boolean;
    social: boolean;
    rtc: boolean;
    subscription: boolean;
    haptics: boolean;
    windowContainer: boolean;
    eyeGaze: boolean;
    bodyTracking: boolean;
    handTracking: boolean;
    passthrough: boolean;
};
export declare function getPicoCapabilities(): PicoCapabilities;
export declare function refreshPicoCapabilities(): PicoCapabilities;
/**
 * Resolves with the snapshot once `handTracking` and `passthrough` have their
 * answers from `@expo-pico/core`. `bootPico()` awaits this.
 */
export declare function loadPicoCapabilities(): Promise<PicoCapabilities>;
export declare function logPicoCapabilities(): void;
//# sourceMappingURL=picoCapabilities.d.ts.map