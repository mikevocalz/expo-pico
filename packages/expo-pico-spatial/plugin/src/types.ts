export interface PicoSpatialPluginOptions {
  /**
   * Adds the PICO Spatial SDK 6.3.4 `core` and `tracking` artifacts (public on
   * the Volcengine Maven) to the pico and dual flavors. Every native call in
   * this package needs them: WindowContainers, Full Space, window properties,
   * eye gaze and body tracking. On PICO OS 5 those calls still report
   * `not-spatial-platform`. Linking the SDK also marks the app as spatial on OS 6.
   * @default false
   */
  enableSpatialSdk?: boolean;
  /**
   * Writes `<uses-feature android:name="pico.software.spatialanchor">` to the
   * manifest. A declaration only: this package has no anchor API.
   * @default false
   */
  anchorPersistence?: boolean;
  /**
   * Writes `<uses-feature android:name="pico.software.scene">` to the
   * manifest. A declaration only: this package has no scene mesh API.
   * @default false
   */
  sceneMeshEnabled?: boolean;
  /**
   * PICO Spatial Tools SDK version injected into buildscript.ext.
   * @default '2.1.0'
   */
  spatialToolsVersion?: string;
}

export interface ResolvedPicoSpatialOptions {
  enableSpatialSdk: boolean;
  anchorPersistence: boolean;
  sceneMeshEnabled: boolean;
  spatialToolsVersion: string;
}

export const SPATIAL_DEFAULTS: ResolvedPicoSpatialOptions = {
  enableSpatialSdk: false,
  anchorPersistence: false,
  sceneMeshEnabled: false,
  spatialToolsVersion: '2.1.0',
};

export function resolveSpatialOptions(
  options: PicoSpatialPluginOptions = {}
): ResolvedPicoSpatialOptions {
  return { ...SPATIAL_DEFAULTS, ...options };
}
