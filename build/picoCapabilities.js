"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPicoCapabilities = getPicoCapabilities;
exports.refreshPicoCapabilities = refreshPicoCapabilities;
exports.loadPicoCapabilities = loadPicoCapabilities;
exports.logPicoCapabilities = logPicoCapabilities;
const NONE = {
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
let xr = { handTracking: false, passthrough: false };
let xrProbe = null;
let cached = null;
// Each entry: probe key on the capability table, expo-pico-* module
// import, and a function that returns true when the underlying native
// bridge has resolved. We keep the require() lazy so a non-Pico build
// or stripped flavor can opt out by deleting the require call without
// touching this map.
function probeOne(key, loadModule, predicate) {
    try {
        const m = loadModule();
        if (!m)
            return false;
        return predicate(m);
    }
    catch {
        return false;
    }
}
function safeBoolean(value) {
    try {
        if (typeof value === 'function')
            return Boolean(value());
        return Boolean(value);
    }
    catch {
        return false;
    }
}
function buildCapabilities() {
    return {
        ...NONE,
        ...xr,
        account: probeOne('account', () => require('@expo-pico/account'), (m) => safeBoolean(m.isAccountAvailable)),
        iap: probeOne('iap', () => require('@expo-pico/iap'), (m) => safeBoolean(m.isIapAvailable)),
        achievement: probeOne('achievement', () => require('@expo-pico/achievements'), (m) => safeBoolean(m.isAchievementsAvailable)),
        leaderboard: probeOne('leaderboard', () => require('@expo-pico/leaderboards'), (m) => safeBoolean(m.isLeaderboardsAvailable)),
        friend: probeOne('friend', () => require('@expo-pico/rooms'), (m) => safeBoolean(m.isRoomsAvailable)),
        push: probeOne('push', () => require('@expo-pico/notifications'), (m) => safeBoolean(m.isNotificationsAvailable)),
        social: probeOne('social', () => require('@expo-pico/social'), (m) => safeBoolean(m.isSocialAvailable)),
        // Voice runs on Fishjam; PICO publishes no RTC artifact for Android apps.
        // True when @fishjam-cloud/ts-client loads. Joining a room also needs a
        // peer token from your backend; see the picoRtc.ts header.
        rtc: probeOne('rtc', () => {
            const pkg = '@fishjam-cloud' + '/ts-client';
            // Indirect-name require so Metro static analysis doesn't bail
            // when the package isn't installed yet.
            // eslint-disable-next-line no-eval
            return eval('require')(pkg);
        }, (m) => typeof m?.FishjamClient === 'function'),
        subscription: probeOne('subscription', () => require('@expo-pico/subscription'), (m) => safeBoolean(m.isSubscriptionAvailable)),
        haptics: probeOne('haptics', () => require('@expo-pico/core'), (m) => safeBoolean(m.isHapticsAvailable)),
        windowContainer: probeOne('windowContainer', () => require('@expo-pico/spatial'), (m) => safeBoolean(m.getSpatialCapabilities)
            ? Boolean(m.getSpatialCapabilities?.()?.spatialSdkAvailable)
            : false),
        eyeGaze: probeOne('eyeGaze', () => require('@expo-pico/spatial'), (m) => safeBoolean(m.isEyeGazeAvailable)),
        bodyTracking: probeOne('bodyTracking', () => require('@expo-pico/spatial'), (m) => safeBoolean(m.isBodyTrackingAvailable)),
    };
}
let watchingSpaceState = false;
// eyeGaze and bodyTracking are only true in Full Space, so the snapshot is
// rebuilt whenever @expo-pico/spatial reports a space-state change. The
// subscription lasts for the life of the app.
function watchSpaceState() {
    if (watchingSpaceState)
        return;
    try {
        require('@expo-pico/spatial').addSpaceStateListener(() => {
            cached = buildCapabilities();
        });
        watchingSpaceState = true;
    }
    catch {
        // @expo-pico/spatial is not installed, so there is nothing to watch.
    }
}
async function probeXr() {
    let next = { handTracking: false, passthrough: false };
    try {
        const { isCapabilityAvailable } = require('@expo-pico/core');
        const [handTracking, passthrough] = await Promise.all([
            isCapabilityAvailable('handTracking'),
            isCapabilityAvailable('passthrough'),
        ]);
        next = { handTracking: handTracking === true, passthrough: passthrough === true };
    }
    catch {
        // @expo-pico/core is missing or its native library is absent: both stay false.
    }
    xr = next;
    cached = buildCapabilities();
}
// One check per app run. What it reads (the build's declarations, the
// headset's system features, the linked renderer) does not change while the
// app is alive.
function loadXrCapabilities() {
    if (!xrProbe)
        xrProbe = probeXr();
    return xrProbe;
}
function getPicoCapabilities() {
    if (!cached)
        cached = buildCapabilities();
    watchSpaceState();
    // Not awaited: probeXr() never rejects, and it rebuilds the cache itself.
    loadXrCapabilities();
    return cached;
}
function refreshPicoCapabilities() {
    cached = buildCapabilities();
    return cached;
}
/**
 * Resolves with the snapshot once `handTracking` and `passthrough` have their
 * answers from `@expo-pico/core`. `bootPico()` awaits this.
 */
async function loadPicoCapabilities() {
    await loadXrCapabilities();
    return refreshPicoCapabilities();
}
function logPicoCapabilities() {
    const caps = getPicoCapabilities();
    console.log('[pico] runtime capabilities:\n' +
        Object.keys(caps)
            .map((k) => `  ${caps[k] ? 'yes' : 'no '} ${k}`)
            .join('\n'));
}
//# sourceMappingURL=picoCapabilities.js.map