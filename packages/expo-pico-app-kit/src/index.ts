// Single import surface for the entire expo-pico-* stack.
//
//   import { bootPico, getPicoCapabilities, haptics, onGaze, account } from '@expo-pico/app-kit';
//
// A wrapper whose package is not installed, or whose native side is absent
// from the build, resolves false, returns a no-op subscription or rejects;
// each wrapper's file says which. getPicoCapabilities() reports what is
// present.

export { bootPico, type BootOptions } from './picoBoot';

export {
  getPicoCapabilities,
  refreshPicoCapabilities,
  loadPicoCapabilities,
  logPicoCapabilities,
  type PicoCapabilities,
} from './picoCapabilities';

export { haptics, type HapticHand } from './picoHaptics';

export {
  setWindowContainerProperties,
  type WindowProperties,
  onGaze,
  getGazeSnapshot,
  type GazePose,
  onBody,
  type BodyJoint,
  requestFullSpace,
  exitFullSpace,
  type Subscription,
} from './picoSpatial';

export {
  account,
  iap,
  achievement,
  leaderboard,
  friend,
  push,
  social,
  subscription,
} from './picoServices';

// Device-local storage on react-native-mmkv. PICO publishes no player
// cloud-storage service; see picoStorage.ts.
export {
  picoStorage,
  getString,
  setString,
  getNumber,
  setNumber,
  getBoolean,
  setBoolean,
  getJSON,
  setJSON,
  remove as removeStorageEntry,
  useStorageEntry,
} from './picoStorage';

// Voice on Fishjam. PICO publishes no RTC service; see picoRtc.ts.
export {
  picoRtc,
  joinChannel as rtcJoin,
  leaveChannel as rtcLeave,
  setLocalMuted as rtcSetMuted,
  setOutputVolume as rtcSetVolume,
  onUserJoined as rtcOnUserJoined,
  onUserLeft as rtcOnUserLeft,
  useRtcChannel,
  type RtcJoinOptions,
  type RtcChannelState,
  type RtcUserSnapshot,
} from './picoRtc';

export {
  picoNotifications,
  getPermissionStatus as getNotificationPermissionStatus,
  requestPermissions as requestNotificationPermissions,
  registerForPush,
  onNotificationReceived,
  onNotificationOpened,
  useNotificationPermission,
  usePushToken,
  useIncomingNotification,
  type NotificationPermissionStatus,
} from './picoNotifications';
