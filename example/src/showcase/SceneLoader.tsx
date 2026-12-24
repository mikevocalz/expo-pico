import React from 'react';
import { ViroAnimatedImage } from '@reactvision/react-viro';

import { EYE_Y, onArc } from './layout';
import { At, Label, Plate } from './parts';
import type { SceneId } from './showcase.store';

const POSE = onArc(0, 1.6, EYE_Y);

const LABELS: Record<SceneId, string> = {
  studio: 'Opening layout studio',
  panorama: 'Opening 360° video',
  screen: 'Opening spatial screen',
};

/**
 * Suspense fallback for a scene, kept up until the scene reports it is ready.
 * The artwork is the Rive loader in `assets/rive/loader`, played from its own
 * rendered frames: react-viro 3.6.0 cannot draw a `.riv` inside a scene.
 */
export function SceneLoader({ scene }: { scene: SceneId }): React.JSX.Element {
  return (
    <At pose={POSE}>
      <Plate width={0.8} height={0.8} radius={0.06} />
      <ViroAnimatedImage
        source={require('../../assets/showcase/loader.gif')}
        loop
        position={[0, 0.06, 0.004]}
        width={0.6}
        height={0.6}
        renderingOrder={2}
      />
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
