import React from 'react';
import { ViroImage, ViroNode, ViroUI } from '@reactvision/react-viro';

import { useTargetFocus } from '../scene/xrInput';

import { City } from './Environment';
import { tick } from './headset';
import { EYE_Y, onArc } from './layout';
import { At, Label, Plate } from './parts';
import { useShowcase, type SceneId } from './showcase.store';

const DISTANCE = 2.2;
const WIDTH = 0.84;
const IMAGE_H = (WIDTH * 501) / 640;
const TEXT_H = 0.3;
const HEIGHT = IMAGE_H + TEXT_H;
const IMAGE_Y = HEIGHT / 2 - IMAGE_H / 2;
const TEXT_TOP = HEIGHT / 2 - IMAGE_H;

interface SceneCard {
  id: SceneId;
  angle: number;
  title: string;
  detail: string;
  image: number;
}

const CARDS: readonly SceneCard[] = [
  {
    id: 'studio',
    angle: -26,
    title: 'Layout studio',
    detail: 'Move panels, try every control and pick up a 3D object.',
    image: require('../../assets/showcase/studio.png'),
  },
  {
    id: 'panorama',
    angle: 0,
    title: '360° video',
    detail: 'Stand inside the footage and look in any direction.',
    image: require('../../assets/showcase/panorama.png'),
  },
  {
    id: 'screen',
    angle: 26,
    title: 'Spatial screen',
    detail: 'Watch on a floating 16:9 screen you can resize.',
    image: require('../../assets/showcase/screen.png'),
  },
  {
    id: 'persona-call',
    angle: 52,
    title: 'Persona calling',
    detail: 'A spatial call with a GaussianExpo persona at 1.5 m.',
    image: require('../../assets/showcase/persona-call.png'),
  },
];

/**
 * One pane. Being looked at or pointed at lifts and outlines it; only a pinch,
 * trigger or press opens it.
 */
function Pane({ card }: { card: SceneCard }): React.JSX.Element {
  const open = useShowcase((s) => s.open);
  const { focused, onHover } = useTargetFocus();
  const scale = focused ? 1.05 : 1;
  return (
    <At pose={onArc(card.angle, DISTANCE)}>
      <ViroNode
        scale={[scale, scale, scale]}
        onHover={onHover}
        onClick={() => {
          tick();
          open(card.id);
        }}
      >
        <Plate width={WIDTH} height={HEIGHT} radius={0.05} lit={focused} />
        <ViroImage
          source={card.image}
          position={[0, IMAGE_Y - 0.02, 0.003]}
          width={WIDTH - 0.04}
          height={IMAGE_H - 0.04}
          renderingOrder={ViroUI.ORDER.highlight}
        />
        <Label
          text={card.title}
          position={[0, TEXT_TOP - 0.06, 0.006]}
          width={WIDTH - 0.1}
          size={0.07}
          bold
        />
        <Label
          text={card.detail}
          position={[0, TEXT_TOP - 0.185, 0.006]}
          width={WIDTH - 0.1}
          size={0.042}
          lines={2}
          color={ViroUI.THEME.secondaryText}
        />
      </ViroNode>
    </At>
  );
}

/** The first screen: three panes, one per scene. */
export function SelectorScene(): React.JSX.Element {
  return (
    <ViroNode>
      <City />
      <At pose={onArc(0, DISTANCE, EYE_Y + HEIGHT / 2 + 0.24)}>
        <Label text="Choose a scene" width={1.8} size={0.12} bold align="center" />
        <Label
          text="Look or point at one, then pinch or press to open it."
          position={[0, -0.12, 0]}
          width={2.2}
          size={0.05}
          align="center"
          color={ViroUI.THEME.secondaryText}
        />
      </At>
      {CARDS.map((card) => (
        <Pane key={card.id} card={card} />
      ))}
    </ViroNode>
  );
}
