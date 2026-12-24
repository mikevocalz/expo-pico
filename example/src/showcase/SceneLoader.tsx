import React from 'react';
import { ViroAnimatedImage } from '@reactvision/react-viro';

import { EYE_Y, onArc } from './layout';
import { At, Label, Plate } from './parts';
import type { SceneId } from './showcase.store';

const POSE = onArc(0, 1.6, EYE_Y);

const LOADERS: Record<SceneId, { source: number; label: string }> = {
  studio: {
    source: require('../../assets/showcase/loader-studio.gif'),
    label: 'Opening layout studio',
  },
  panorama: {
    source: require('../../assets/showcase/loader-panorama.gif'),
    label: 'Opening 360° video',
  },
  screen: {
    source: require('../../assets/showcase/loader-screen.gif'),
    label: 'Opening spatial screen',
  },
};

/**
 * Shown while a scene suspends, and until the scene reports it is
 * ready. The animation is the Rive loader in `assets/rive/scene-loader`,
 * rendered to frames by the Rive CLI: react-viro 3.6.0 has no Rive panel to
 * play the `.riv` itself.
 */
export function SceneLoader({ scene }: { scene: SceneId }): React.JSX.Element {
  const { source, label } = LOADERS[scene];
  return (
    <At pose={POSE}>
      <Plate width={0.8} height={0.8} radius={0.06} />
      <ViroAnimatedImage
        source={source}
        loop
        position={[0, 0.06, 0.004]}
        width={0.6}
        height={0.6}
        renderingOrder={2}
      />
      <Label text={label} position={[0, -0.31, 0.008]} width={0.76} size={0.05} align="center" />
    </At>
  );
}
