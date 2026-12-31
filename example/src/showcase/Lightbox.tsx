import React from 'react';
import { Image } from 'react-native';
import {
  LayerContext,
  type Layer,
} from '@reactvision/react-viro/dist/components/UI/internal/layout';
import {
  ViroUI,
  ViroUICard,
  ViroUIIconButton,
  ViroUIImage,
  ViroUIRow,
  ViroUIText,
  ViroUITitle,
} from '@reactvision/react-viro';

import { fitText } from './fitText';
import { onArc } from './layout';
import { At } from './parts';

export interface LightboxImage {
  source: number;
  title: string;
  /** Width / height. Resolved from the asset when not supplied. */
  aspect?: number;
}

const MAX_W = 1.9;
const MAX_H = 1.25;
const PAD = 0.07;

/** The layer a dropdown's open list uses, so the lightbox draws over every card. */
const POPUP_LAYER: Layer = {
  card: ViroUI.ORDER.popup,
  highlight: ViroUI.ORDER.popup,
  text: ViroUI.ORDER.popupText,
};

function aspectOf(image: LightboxImage): number {
  if (image.aspect) return image.aspect;
  const { width, height } = Image.resolveAssetSource(image.source) ?? {};
  return width && height ? width / height : 16 / 9;
}

interface LightboxProps {
  images: readonly LightboxImage[];
  index: number;
  /** Metres from the viewer; the card floats a step nearer than the scene's cards. */
  distance: number;
  onSelect: (index: number) => void;
  onClose: () => void;
}

/** An image blown up on its own card, with paging when there is more than one. */
export function Lightbox({ images, index, distance, onSelect, onClose }: LightboxProps) {
  const image = images[index];
  if (!image) return null;
  const aspect = aspectOf(image);
  const w = Math.min(MAX_W, MAX_H * aspect);
  const h = w / aspect;
  const many = images.length > 1;
  const step = (dir: number) => onSelect((index + images.length + dir) % images.length);
  const near = Math.max(0.6, distance - 0.6);
  return (
    <LayerContext.Provider value={POPUP_LAYER}>
      <At pose={onArc(0, near)}>
        <ViroUICard width={w + PAD * 2} readFrom={near}>
          <ViroUIRow width={w}>
            <ViroUITitle
              text={fitText(image.title, w - 0.16, { fontSize: 60, bold: true })}
              width={w - 0.16}
              lines={1}
            />
            <ViroUIIconButton icon="close" onPress={onClose} />
          </ViroUIRow>
          <ViroUIImage source={image.source} width={w} height={h} />
          {many && (
            <ViroUIRow width={w}>
              <ViroUIIconButton icon="chevron-left" onPress={() => step(-1)} />
              <ViroUIText text={`${index + 1} / ${images.length}`} width={w - 0.3} align="center" />
              <ViroUIIconButton icon="chevron-right" onPress={() => step(1)} />
            </ViroUIRow>
          )}
        </ViroUICard>
      </At>
    </LayerContext.Provider>
  );
}
