/** PICO OS version as numbers. `patch` is 0 when the OS reports none. */
export interface PicoOsVersion {
    major: number;
    minor: number;
    patch: number;
}
/**
 * The headset's PICO OS version, parsed from `picoOsVersion`.
 *
 * `null` on non-PICO hardware and when the OS reports a string that is not a
 * version. Use `getPicoRuntimeInfo().picoOsVersion` for the unparsed string.
 */
export declare function getPicoOsVersion(): PicoOsVersion | null;
/**
 * Whether the headset runs at least the given PICO OS version, for example
 * `isPicoOsVersionAtLeast('5.15')` or `isPicoOsVersionAtLeast('6')`.
 *
 * `false` whenever {@link getPicoOsVersion} is `null`, so shared code can call
 * it on phones and Quest. Throws a `TypeError` for anything but one to three
 * dot-separated numbers: a typo would otherwise read as "unsupported".
 */
export declare function isPicoOsVersionAtLeast(version: string): boolean;
//# sourceMappingURL=osVersion.d.ts.map