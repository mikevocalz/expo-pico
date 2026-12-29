import { Android, type HybridObject } from 'react-native-nitro-modules';

export interface RivePanelSource {
  /** `file://` URI or absolute path of a `.riv` on the device. */
  uri: string;
  artboard: string;
  stateMachine: string;
  viewModel: string;
}

export interface RivePanelTarget {
  /** Name passed to `ViroMaterials.createMaterials`. */
  material: string;
  /** Texture size in pixels. */
  width: number;
  height: number;
  /** ARGB color painted behind the artwork. */
  background: number;
}

/**
 * One Rive state machine drawn by Rive's own Android runtime into the diffuse
 * texture of a Viro material. The texture is Viro's `AndroidViewTexture`, so
 * nothing is copied through JavaScript.
 */
// Android only: on other platforms `new ViroRivePanel()` throws.
@Android({ language: 'kotlin', implementation: { className: 'HybridViroRivePanel' } })
export declare class ViroRivePanel extends HybridObject {
  constructor();

  /**
   * Loads the file, puts its texture on the material and draws the first
   * frame. Paused until `setPlaying(true)`. A quad copies its materials when
   * it mounts, so mount it after this resolves.
   *
   * Rejects when no Viro view is on screen, the material is not registered,
   * the renderer gives no surface, or Rive cannot read the file.
   */
  load(source: RivePanelSource, target: RivePanelTarget): Promise<void>;
  setPlaying(playing: boolean): void;
  /** Frees Rive and the texture. Unmount the quad first. The panel cannot be loaded again. */
  close(): void;
}

export * from '#nitro/ViroRivePanel';
