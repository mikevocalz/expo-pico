import React from 'react';
import { ViroMaterials, ViroQuad } from '@reactvision/react-viro';

import { EYE_Y, onArc, type Vec3 } from './layout';
import { At, Label } from './parts';
import { RIVE_LOADER_MATERIAL, usePlayRiveLoader } from './riveLoader';
import { useShowcase, type SceneId } from './showcase.store';

ViroMaterials.createMaterials({
  // Opaque near-field blocker: native post-opaque passes (splats) depth-
  // test against scene geometry, so this hides staged-but-not-ready
  // content behind the loader instead of letting it bleed through.
  loaderCover: { lightingModel: 'Constant', diffuseColor: '#000000' },
});

const POSE = onArc(0, 1.6, EYE_Y);
const ART: Vec3 = [0, 0.06, 0.004];

const LABELS: Record<SceneId, string> = {
  studio: 'Opening layout studio',
  panorama: 'Opening 360° video',
  screen: 'Opening spatial screen',
  'persona-call': 'Opening persona calling',
};

/**
 * Loader for a scene, kept up until the scene reports it is ready. Rive
 * draws it live (`riveLoader.ts`); where Rive cannot run, only the label
 * shows. The art is never a still image or a GIF: ViroImage/ViroAnimatedImage
 * resolve their texture asynchronously, and a texture that lands after the
 * loader hides still draws — ViroAnimatedImage also null-derefs in
 * onSourceLoaded when the node unmounts mid-load (virocore).
 */
export function SceneLoader({
  scene,
  cover,
}: {
  scene: SceneId;
  /** Fill the view until ready — for scenes whose content depth-tests. */
  cover?: boolean;
}): React.JSX.Element {
  const live = useShowcase((s) => s.riveLoader);
  const ready = useShowcase((s) => s.ready);
  usePlayRiveLoader();
  return (
    <At pose={POSE}>
      {cover ? (
        // Between the viewer and the personas (~1.5 m): a 6×6 quad at
        // ~1.2 m fills the lens, hiding staged splat content until
        // `ready` zeroes it. Art + label move in front of it.
        <ViroQuad
          position={[0, 0, 0.4]}
          width={ready ? 0 : 6}
          height={ready ? 0 : 6}
          materials={['loaderCover']}
          renderingOrder={1}
          shadowCastingBitMask={0}
        />
      ) : null}
      {live ? (
        <ViroQuad
          position={cover ? [ART[0], ART[1], 0.55] : ART}
          // Parent-node visible/position changes never reach already-drawn
          // nodes on this build; zeroing the quad's own size does apply.
          width={ready ? 0 : 0.6}
          height={ready ? 0 : 0.6}
          materials={[RIVE_LOADER_MATERIAL]}
          renderingOrder={2}
        />
      ) : null}
      {/* No still-image fallback: ViroImage's async texture can resolve
          after the parent ViroNode flips to invisible, and then it draws
          anyway — the same mid-load race the GIF had, without the crash. */}
      <Label
        text={ready ? '' : LABELS[scene]}
        position={[0, -0.31, cover ? 0.558 : 0.008]}
        width={0.76}
        size={0.05}
        align="center"
      />
    </At>
  );
}
