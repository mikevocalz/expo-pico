'use strict';
module.exports = {
  // Same layout as the module's HAND_POSE_FLOATS (SkinnedHands.h).
  HAND_POSE_FLOATS: 12 + 3 + 2 * (1 + 12 + 9 + 9 + 20 * 12),
  isNativeSplatPassAvailable: function () {
    return false;
  },
  registerSplatPass: async function () {
    throw new Error('ViroSplatPass native module not available in test environment');
  },
  unregisterSplatPass: async function () {},
  prepareSplatRenderThread: function () {
    return false;
  },
};
