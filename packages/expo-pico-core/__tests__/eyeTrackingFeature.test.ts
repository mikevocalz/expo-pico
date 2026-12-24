import { PICO_FEATURES } from '../plugin/src/constants';
import { PICO_EYE_TRACKING_FEATURES } from '../src/eyeTrackingPermission';

// The plugin writes the PICO eye tracking uses-feature; the runtime asks
// PackageManager for it before prompting (capabilityFeatureNames.test.ts covers
// the Kotlin capability snapshot). PICO's docs name the permission
// (com.picovr.permission.EYE_TRACKING) but no uses-feature string, so the
// runtime accepts both names in use here and the plugin's name comes first.

describe('PICO eye tracking feature name', () => {
  it('the runtime checks the name the plugin declares, first', () => {
    expect(PICO_EYE_TRACKING_FEATURES[0]).toBe(PICO_FEATURES.EYE_TRACKING);
  });

  it('the runtime also accepts picovr.software.eye_tracking', () => {
    expect(PICO_EYE_TRACKING_FEATURES).toContain('picovr.software.eye_tracking');
  });
});
