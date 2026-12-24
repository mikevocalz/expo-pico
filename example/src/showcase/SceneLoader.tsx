import React from 'react';
import { ViroAnimatedImage, ViroQuad } from '@reactvision/react-viro';

import { EYE_Y, onArc, type Vec3 } from './layout';
import { At, Label, Plate } from './parts';
import { RIVE_LOADER_MATERIAL, usePlayRiveLoader } from './riveLoader';
import { useShowcase, type SceneId } from './showcase.store';

const POSE = onArc(0, 1.6, EYE_Y);
const ART: Vec3 = [0, 0.06, 0.004];

const LABELS: Record<SceneId, string> = {
  studio: 'Opening layout studio',
  panorama: 'Opening 360° video',
  screen: 'Opening spatial screen',
};

/**
 * Suspense fallback for a scene, kept up until the scene reports it is ready.
 * Rive draws it live (`riveLoader.ts`). The GIF, rendered from the same file,
 * stands in until that is ready and where it cannot run.
 */
export function SceneLoader({ scene }: { scene: SceneId }): React.JSX.Element {
  const live = useShowcase((s) => s.riveLoader);
  usePlayRiveLoader();
  return (
    <At pose={POSE}>
      <Plate width={0.8} height={0.8} radius={0.06} />
      {live ? (
        <ViroQuad
          position={ART}
          width={0.6}
          height={0.6}
          materials={[RIVE_LOADER_MATERIAL]}
          renderingOrder={2}
        />
      ) : (
        <ViroAnimatedImage
          source={require('../../assets/showcase/loader.gif')}
          loop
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
