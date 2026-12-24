// Runtime capability probe for the expo-pico-* stack.
//
// Every field is the answer of a call into the package that owns the feature:
// `is{Name}Available()` on a platform-service package, the Spatial SDK support
// state from @expo-pico/spatial, or @expo-pico/core's capability check. A
// field is false when its package is not installed, when the package throws on
// import, or when the probe says no. No field is a constant.
//
// The synchronous probes run on the first read and the result is cached, so
// every UI surface can read the snapshot without waiting.

export type PicoCapabilities = {
  // PICO Platform Service packages. True when the package's own
  // is{Name}Available() says its PPS client resolved.
  account: boolean;
  iap: boolean;
  achievement: boolean;
  leaderboard: boolean;
  friend: boolean;
  push: boolean;
  social: boolean;
  // Voice on Fishjam: true when @fishjam-cloud/ts-client loads.
  rtc: boolean;
  subscription: boolean;
  // Controller haptics through @expo-pico/core. This snapshot is taken on the
  // 2D panel, where it is false; haptics.isAvailable() reads the live answer.
  haptics: boolean;
  // PICO Spatial SDK 6 (window/gaze/body), linked by enableSpatialSdk.
  // eyeGaze and bodyTracking are true only while the SDK reports the
  // stream as supported, which needs Full Space.
  windowContainer: boolean;
  eyeGaze: boolean;
  bodyTracking: boolean;
  // @expo-pico/core's isCapabilityAvailable('handTracking') and
  // ('passthrough'): the app declared the capability, the headset reports its
  // system feature, and the linked Viro renderer has the call. Unlike haptics
  // this does not depend on the immersive scene being open. The check is
  // asynchronous, so both are false until bootPico() resolves, or until the
  // answer to the first getPicoCapabilities() read arrives.
  handTracking: boolean;
  passthrough: boolean;
};

const NONE: PicoCapabilities = {
  account: false,
  iap: false,
  achievement: false,
  leaderboard: false,
  friend: false,
  push: false,
  social: false,
  rtc: false,
  subscription: false,
  haptics: false,
  windowContainer: false,
  eyeGaze: false,
  bodyTracking: false,
  handTracking: false,
  passthrough: false,
};

// The last answers from @expo-pico/core's asynchronous capability check.
// buildCapabilities() copies them in, so a synchronous rebuild keeps them.
type XrCapabilities = Pick<PicoCapabilities, 'handTracking' | 'passthrough'>;
let xr: XrCapabilities = { handTracking: false, passthrough: false };
let xrProbe: Promise<void> | null = null;

let cached: PicoCapabilities | null = null;

// Each entry: probe key on the capability table, expo-pico-* module
// import, and a function that returns true when the underlying native
// bridge has resolved. We keep the require() lazy so a non-Pico build
// or stripped flavor can opt out by deleting the require call without
// touching this map.
function probeOne<T extends keyof PicoCapabilities>(
  key: T,
  loadModule: () => any,
  predicate: (m: any) => boolean
): boolean {
  try {
    const m = loadModule();
    if (!m) return false;
    return predicate(m);
  } catch {
    return false;
  }
}

function safeBoolean(value: any): boolean {
  try {
    if (typeof value === 'function') return Boolean(value());
    return Boolean(value);
  } catch {
    return false;
  }
}

function buildCapabilities(): PicoCapabilities {
  return {
    ...NONE,
    ...xr,
    account: probeOne(
      'account',
      () => require('@expo-pico/account'),
      (m) => safeBoolean(m.isAccountAvailable)
    ),
    iap: probeOne(
      'iap',
      () => require('@expo-pico/iap'),
      (m) => safeBoolean(m.isIapAvailable)
    ),
    achievement: probeOne(
      'achievement',
      () => require('@expo-pico/achievements'),
      (m) => safeBoolean(m.isAchievementsAvailable)
    ),
    leaderboard: probeOne(
      'leaderboard',
      () => require('@expo-pico/leaderboards'),
      (m) => safeBoolean(m.isLeaderboardsAvailable)
    ),
    friend: probeOne(
      'friend',
      () => require('@expo-pico/rooms'),
      (m) => safeBoolean(m.isRoomsAvailable)
    ),
    push: probeOne(
      'push',
      () => require('@expo-pico/notifications'),
      (m) => safeBoolean(m.isNotificationsAvailable)
    ),
    social: probeOne(
      'social',
      () => require('@expo-pico/social'),
      (m) => safeBoolean(m.isSocialAvailable)
    ),
    // Voice runs on Fishjam; PICO publishes no RTC artifact for Android apps.
    // True when @fishjam-cloud/ts-client loads. Joining a room also needs a
    // peer token from your backend; see the picoRtc.ts header.
    rtc: probeOne(
      'rtc',
      () => {
        const pkg = '@fishjam-cloud' + '/ts-client';
        // Indirect-name require so Metro static analysis doesn't bail
        // when the package isn't installed yet.
        // eslint-disable-next-line no-eval
        return (eval('require') as (id: string) => unknown)(pkg);
      },
      (m) => typeof m?.FishjamClient === 'function'
    ),
    subscription: probeOne(
      'subscription',
      () => require('@expo-pico/subscription'),
      (m) => safeBoolean(m.isSubscriptionAvailable)
    ),
    haptics: probeOne(
      'haptics',
      () => require('@expo-pico/core'),
      (m) => safeBoolean(m.isHapticsAvailable)
    ),
    windowContainer: probeOne(
      'windowContainer',
      () => require('@expo-pico/spatial'),
      (m) =>
        safeBoolean(m.getSpatialCapabilities)
          ? Boolean(m.getSpatialCapabilities?.()?.spatialSdkAvailable)
          : false
    ),
    eyeGaze: probeOne(
      'eyeGaze',
      () => require('@expo-pico/spatial'),
      (m) => safeBoolean(m.isEyeGazeAvailable)
    ),
    bodyTracking: probeOne(
      'bodyTracking',
      () => require('@expo-pico/spatial'),
      (m) => safeBoolean(m.isBodyTrackingAvailable)
    ),
  };
}

let watchingSpaceState = false;

// eyeGaze and bodyTracking are only true in Full Space, so the snapshot is
// rebuilt whenever @expo-pico/spatial reports a space-state change. The
// subscription lasts for the life of the app.
function watchSpaceState(): void {
  if (watchingSpaceState) return;
  try {
    require('@expo-pico/spatial').addSpaceStateListener(() => {
      cached = buildCapabilities();
    });
    watchingSpaceState = true;
  } catch {
    // @expo-pico/spatial is not installed, so there is nothing to watch.
  }
}

async function probeXr(): Promise<void> {
  let next: XrCapabilities = { handTracking: false, passthrough: false };
  try {
    const { isCapabilityAvailable } = require('@expo-pico/core');
    const [handTracking, passthrough] = await Promise.all([
      isCapabilityAvailable('handTracking'),
      isCapabilityAvailable('passthrough'),
    ]);
    next = { handTracking: handTracking === true, passthrough: passthrough === true };
  } catch {
    // @expo-pico/core is missing or its native library is absent: both stay false.
  }
  xr = next;
  cached = buildCapabilities();
}

// One check per app run. What it reads (the build's declarations, the
// headset's system features, the linked renderer) does not change while the
// app is alive.
function loadXrCapabilities(): Promise<void> {
  if (!xrProbe) xrProbe = probeXr();
  return xrProbe;
}

export function getPicoCapabilities(): PicoCapabilities {
  if (!cached) cached = buildCapabilities();
  watchSpaceState();
  // Not awaited: probeXr() never rejects, and it rebuilds the cache itself.
  loadXrCapabilities();
  return cached;
}

export function refreshPicoCapabilities(): PicoCapabilities {
  cached = buildCapabilities();
  return cached;
}

/**
 * Resolves with the snapshot once `handTracking` and `passthrough` have their
 * answers from `@expo-pico/core`. `bootPico()` awaits this.
 */
export async function loadPicoCapabilities(): Promise<PicoCapabilities> {
  await loadXrCapabilities();
  return refreshPicoCapabilities();
}

export function logPicoCapabilities() {
  const caps = getPicoCapabilities();

  console.log(
    '[pico] runtime capabilities:\n' +
      (Object.keys(caps) as (keyof PicoCapabilities)[])
        .map((k) => `  ${caps[k] ? 'yes' : 'no '} ${k}`)
        .join('\n')
  );
}
