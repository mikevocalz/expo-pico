'use strict';
module.exports = {
  isNativeSplatPassAvailable: function () {
    return false;
  },
  registerSplatPass: async function () {
    throw new Error('ViroSplatPass native module not available in test environment');
  },
  unregisterSplatPass: async function () {},
};
