import React from 'react';
import { ViroImage, ViroQuad } from '@reactvision/react-viro';

import { EYE_Y, onArc, type Vec3 } from './layout';
import { At, Label } from './parts';
import { RIVE_LOADER_MATERIAL, usePlayRiveLoader } from './riveLoader';
import { useShowcase, type SceneId } from './showcase.store';

const POSE = onArc(0, 1.6, EYE_Y);
const ART: Vec3 = [0, 0.06, 0.004];

const LABELS: Record<SceneId, string> = {
  studio: 'Opening layout studio',
  panorama: 'Opening 360° video',
  screen: 'Opening spatial screen',
  'persona-call': 'Opening persona calling',
};

/**
 * Suspense fallback for a scene, kept up until the scene reports it is ready.
 * Rive draws it live (`riveLoader.ts`). A still of the same file stands in
 * until that is ready and where it cannot run — not the GIF itself:
 * ViroAnimatedImage's async AnimatedTexture load null-derefs in
 * onSourceLoaded when the node unmounts mid-load (virocore).
 */
export function SceneLoader({ scene }: { scene: SceneId }): React.JSX.Element {
  const live = useShowcase((s) => s.riveLoader);
  usePlayRiveLoader();
  return (
    <At pose={POSE}>
      {live ? (
        <ViroQuad
          position={ART}
          width={0.6}
          height={0.6}
          materials={[RIVE_LOADER_MATERIAL]}
          renderingOrder={2}
        />
      ) : (
        <ViroImage
          source={require('../../assets/showcase/loader-still.png')}
          position={ART}
          width={0.6}
          height={0.6}
          renderingOrder={2}
        />
      )}
      <Label
        text={LABELS[scene]}
        position={[0, -0.31, 0.008]}
        width={0.76}
        size={0.05}
        align="center"
      />
    </At>
  );
}
