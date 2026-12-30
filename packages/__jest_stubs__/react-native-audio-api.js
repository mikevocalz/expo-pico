'use strict';
// No audio hardware in tests: AudioRecorder absent keeps the mic path
// inert, AudioManager.permission request resolves so mounts don't hang.
module.exports = {
  AudioRecorder: undefined,
  AudioManager: {
    requestRecordingPermissions: function () {
      return Promise.resolve(true);
    },
  },
};
