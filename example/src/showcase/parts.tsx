import React from 'react';
import {
  ViroNode,
  ViroPolygon,
  ViroText,
  ViroUI,
  ViroUIButton,
  ViroUICard,
} from '@reactvision/react-viro';

import type { Pose, Vec3 } from './layout';
import { useShowcase } from './showcase.store';

/** Text is drawn large and scaled down, which is what keeps it sharp. */
const FONT_SIZE = 48;

interface LabelProps {
  text: string;
  position?: Vec3;
  /** Metres. */
  width: number;
  /** Height of one line's type in metres. 0.035 is one degree at 2 m. */
  size: number;
  color?: string;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  lines?: number;
}

/** Text in the scene that is not on a kit card, sized in metres. */
export function Label({
  text,
  position = [0, 0, 0],
  width,
  size,
  color = ViroUI.THEME.text,
  bold = false,
  align = 'left',
  lines = 1,
}: LabelProps): React.JSX.Element {
  // At scale 1, fontSize 100 is one metre of type.
  const scale = (size * 100) / FONT_SIZE;
  return (
    <ViroText
      text={text}
      position={position}
      scale={[scale, scale, scale]}
      width={width / scale}
      height={(lines * size * 1.3) / scale}
      maxLines={lines}
      textClipMode="ClipToBounds"
      renderingOrder={ViroUI.ORDER.text}
      shadowCastingBitMask={0}
      style={{
        fontFamily: 'sans-serif',
        fontSize: FONT_SIZE,
        color,
        fontWeight: bold ? 'bold' : 'normal',
        textAlign: align,
        textAlignVertical: 'center',
      }}
    />
  );
}

export function At({ pose, children }: { pose: Pose; children: React.ReactNode }) {
  return (
    <ViroNode position={pose.position} rotation={[0, pose.yaw, 0]}>
      {children}
    </ViroNode>
  );
}

interface PlateProps {
  width: number;
  height: number;
  radius: number;
  lit?: boolean;
}

/** A rounded card face with an outline that brightens when it is looked at. */
export function Plate({ width, height, radius, lit = false }: PlateProps): React.JSX.Element {
  const { materials } = ViroUI.useTheme();
  const edge = lit ? 0.012 : 0.006;
  return (
    <>
      <ViroPolygon
        highAccuracyEvents
        vertices={ViroUI.roundedRect(width + edge * 2, height + edge * 2, radius + edge)}
        holes={[]}
        position={[0, 0, -0.004]}
        materials={[lit ? 'showcaseEdgeLit' : 'showcaseEdge']}
        renderingOrder={ViroUI.ORDER.shadow}
        shadowCastingBitMask={0}
      />
      <ViroPolygon
        highAccuracyEvents
        vertices={ViroUI.roundedRect(width, height, radius)}
        holes={[]}
        materials={[materials.card]}
        renderingOrder={ViroUI.ORDER.card}
        shadowCastingBitMask={0}
      />
    </>
  );
}

interface PillProps {
  label: string;
  distance: number;
  onPress: () => void;
}

/** A single button on its own small card. */
function Pill({ label, distance, onPress }: PillProps): React.JSX.Element {
  return (
    <ViroUICard width={0.56} pad={0.03} readFrom={distance}>
      <ViroUIButton label={label} width={0.5} tone="secondary" onPress={onPress} />
    </ViroUICard>
  );
}

/** The one way out of a scene besides the hardware back button. */
export function ScenesButton({ pose, distance }: { pose: Pose; distance: number }) {
  const open = useShowcase((s) => s.open);
  return (
    <At pose={pose}>
      <Pill label="Scenes" distance={distance} onPress={() => open('selector')} />
    </At>
  );
}

export function HideButton({ distance, onPress }: Omit<PillProps, 'label'>) {
  return <Pill label="Hide controls" distance={distance} onPress={onPress} />;
}
