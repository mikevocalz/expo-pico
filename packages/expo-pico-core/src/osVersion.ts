import ExpoPicoModule from './ExpoPicoModule';

/** PICO OS version as numbers. `patch` is 0 when the OS reports none. */
export interface PicoOsVersion {
  major: number;
  minor: number;
  patch: number;
}

// Anchored at the start so an AOSP build ID that merely contains digits
// ("UKQ1.240227.001") is not read as a PICO OS version.
const OS_VERSION_PATTERN = /^(?:PICO\s*OS\s*|PUI\s*)?v?(\d{1,4})\.(\d{1,4})(?:\.(\d{1,4}))?(?!\d)/i;
const REQUESTED_VERSION_PATTERN = /^(\d{1,4})(?:\.(\d{1,4}))?(?:\.(\d{1,4}))?$/;

function toVersion(match: RegExpExecArray): PicoOsVersion {
  return { major: Number(match[1]), minor: Number(match[2] ?? 0), patch: Number(match[3] ?? 0) };
}

/**
 * The headset's PICO OS version, parsed from `picoOsVersion`.
 *
 * `null` on non-PICO hardware and when the OS reports a string that is not a
 * version. Use `getPicoRuntimeInfo().picoOsVersion` for the unparsed string.
 */
export function getPicoOsVersion(): PicoOsVersion | null {
  const match = OS_VERSION_PATTERN.exec(ExpoPicoModule.picoOsVersion?.trim() ?? '');
  return match ? toVersion(match) : null;
}

/**
 * Whether the headset runs at least the given PICO OS version, for example
 * `isPicoOsVersionAtLeast('5.15')` or `isPicoOsVersionAtLeast('6')`.
 *
 * `false` whenever {@link getPicoOsVersion} is `null`, so shared code can call
 * it on phones and Quest. Throws a `TypeError` for anything but one to three
 * dot-separated numbers: a typo would otherwise read as "unsupported".
 */
export function isPicoOsVersionAtLeast(version: string): boolean {
  const match = REQUESTED_VERSION_PATTERN.exec(version);
  if (!match) {
    throw new TypeError(
      `isPicoOsVersionAtLeast() expects a version such as "5.15" or "6", got ${JSON.stringify(version)}.`
    );
  }
  const current = getPicoOsVersion();
  if (!current) return false;
  const wanted = toVersion(match);
  if (current.major !== wanted.major) return current.major > wanted.major;
  if (current.minor !== wanted.minor) return current.minor > wanted.minor;
  return current.patch >= wanted.patch;
}
