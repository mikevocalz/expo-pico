/**
 * Finds platform-service and spatial surface that cannot do what its name says: a method
 * that rejects with `NOT_IMPLEMENTED` / `NOT_IN_PPS_1_0`, or a listener that
 * hands back `NULL_SUBSCRIPTION` (`NULL_SUB` in app-kit) without ever subscribing.
 *
 * Issue #52: a feature either performs a real operation or stays off the
 * public surface. `audit-native-bridge.mjs --strict` fails on any finding.
 */

/**
 * Packages held to the rule: `core`, the platform-service packages, `spatial`
 * and `app-kit`. Add a package here once its surface is clean.
 */
export const GUARDED_PACKAGES = [
  'core',
  'account',
  'iap',
  'subscription',
  'achievements',
  'leaderboards',
  'social',
  'notifications',
  'rooms',
  'spatial',
  'app-kit',
];

const REJECTION = /\b(NOT_IMPLEMENTED|NOT_IN_PPS_1_0)\b/;
const NULL_SUBSCRIPTION = /\bNULL_SUB(?:SCRIPTION)?\b/;
const SCOPED_FILE = new RegExp(
  `^packages/expo-pico-(${GUARDED_PACKAGES.join('|')})/` +
    String.raw`(android/src/nitro/.+\.(kt|java)|src/.+\.tsx?)$`
);

function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

/** True for the Kotlin, Java and TypeScript sources the rule covers. Tests are not. */
export function isUnbackedSurfaceScope(rel) {
  const path = rel.split('\\').join('/');
  if (path.includes('__tests__') || path.includes('__jest_stubs__')) return false;
  return SCOPED_FILE.test(path);
}

/**
 * @param {string} rel repo-relative path
 * @param {string} text file contents
 * @returns {string[]} one message per finding, empty when the file is clean
 */
export function findUnbackedSurface(rel, text) {
  if (!isUnbackedSurfaceScope(rel)) return [];
  const code = stripComments(text);
  const findings = [];

  const rejection = code.match(REJECTION);
  if (rejection) {
    findings.push(`${rel}: ${rejection[1]} rejection (remove the method or back it with PPS)`);
  }

  // A listener may return NULL_SUBSCRIPTION when the native module is absent,
  // as long as the same function also returns a real subscription.
  for (const body of code.split(/\bexport\s+(?:async\s+)?function\b/).slice(1)) {
    if (!NULL_SUBSCRIPTION.test(body)) continue;
    const name = body.match(/^\s*(\w+)/)?.[1] ?? 'listener';
    const returns = body.match(/\breturn\b(?!\s+NULL_SUB(?:SCRIPTION)?\b)/g) ?? [];
    if (returns.length === 0) {
      findings.push(`${rel}: ${name}() only ever returns NULL_SUBSCRIPTION (it never fires)`);
    }
  }
  if (/=>\s*NULL_SUB(?:SCRIPTION)?\b/.test(code)) {
    findings.push(`${rel}: arrow listener returns NULL_SUBSCRIPTION (it never fires)`);
  }
  return findings;
}
