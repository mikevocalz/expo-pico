import React, { useEffect } from 'react';
import { LayerContext, type Layer } from '@reactvision/react-viro/dist/components/UI/internal/layout';
import {
  ViroBox,
  ViroNode,
  ViroQuad,
  ViroUI,
  ViroUIButton,
  ViroUICard,
  ViroUIDropdown,
  ViroUIIconButton,
  ViroUIImage,
  ViroUIPressable,
  ViroUIRow,
  ViroUIScrollView,
  ViroUISlider,
  ViroUIText,
  ViroUITitle,
  ViroUIToggle,
} from '@reactvision/react-viro';

import { City } from './Environment';
import { bodyNeeds, eyeGazeNeeds, hasHaptics, hasPassthrough, tick } from './headset';
import { onArc, type Vec3 } from './layout';
import { At, Label, ScenesButton } from './parts';
import {
  STUDIO_HOME,
  useShowcase,
  type GalleryTab,
  type ObjectTint,
  type StudioState,
} from './showcase.store';

const TABS: readonly GalleryTab[] = ['All', 'Controls', 'Images', 'PICO'];
const TINTS: Record<ObjectTint, string> = {
  'Sky blue': 'tintSky',
  Violet: 'tintViolet',
  Mint: 'tintMint',
};
const GALLERY_W = 1.36;
const INNER = GALLERY_W - 0.14;
/** Rows leave the scroll bar its own strip. */
const ROW = INNER - 0.1;
const OBJECT_SIZE = 0.24;
/** `ViroEventSource.EYE_GAZE`, which react-viro 3.6.0 does not export. */
const EYE_GAZE = 12;

const IMAGES: readonly { source: number; title: string }[] = [
  { source: require('../../assets/showcase/studio.png'), title: 'Layout studio' },
  { source: require('../../assets/showcase/panorama.png'), title: '360° video' },
  { source: require('../../assets/showcase/screen.png'), title: 'Spatial screen' },
];

type Patch = (patch: Partial<StudioState>) => void;

/** Rows for each group. An array, because the scroll view stacks its direct children. */
function galleryRows(studio: StudioState, patch: Patch): React.JSX.Element[] {
  const shows = (tab: GalleryTab) => studio.tab === 'All' || studio.tab === tab;
  const rows: React.JSX.Element[] = [];
  if (shows('Controls')) {
    rows.push(
      <ViroUIRow key="size" width={ROW}>
        <ViroUIText text="Object size" width={0.4} lines={1} />
        <ViroUISlider
          width={0.5}
          min={0.5}
          max={1.5}
          steps={10}
          value={studio.size}
          onChange={(size) => patch({ size })}
        />
      </ViroUIRow>,
      <ViroUIRow key="shadow" width={ROW}>
        <ViroUIText text="Shadow" width={0.4} lines={1} />
        <ViroUIToggle value={studio.shadow} onChange={(shadow) => patch({ shadow })} />
      </ViroUIRow>,
      <ViroUIRow key="tint" width={ROW}>
        <ViroUIText text="Color" width={0.4} lines={1} />
        <ViroUIDropdown
          width={0.5}
          options={Object.keys(TINTS)}
          value={studio.tint}
          onChange={(tint) => patch({ tint: tint as ObjectTint })}
        />
      </ViroUIRow>
    );
  }
  if (shows('Images')) {
    rows.push(
      <ViroUIRow key="images" width={ROW}>
        {IMAGES.map((image, index) => (
          <ViroUIPressable
            key={index}
            width={0.3}
            height={0.235}
            onPress={() => {
              tick();
              patch({ lightbox: index });
            }}
          >
            <ViroUIImage source={image.source} width={0.3} height={0.235} />
          </ViroUIPressable>
        ))}
      </ViroUIRow>
    );
  }
  if (shows('PICO')) {
    rows.push(
      <ViroUIRow key="gaze" width={ROW}>
        <ViroUIText text="Eye tracking data" width={0.42} lines={1} />
        <ViroUIText text={eyeGazeNeeds()} width={0.54} lines={2} align="right" />
      </ViroUIRow>,
      <ViroUIRow key="body" width={ROW}>
        <ViroUIText text="Body tracking" width={0.42} lines={1} />
        <ViroUIText text={bodyNeeds()} width={0.54} lines={2} align="right" />
      </ViroUIRow>,
      <ViroUIRow key="haptics" width={ROW}>
        <ViroUIText
          text={hasHaptics() ? 'Controller vibration' : 'No vibration in this build'}
          width={0.6}
          lines={1}
        />
        <ViroUIButton
          label="Pulse"
          width={0.3}
          disabled={!hasHaptics()}
          onPress={() => tick(0.8, 80)}
        />
      </ViroUIRow>,
      <ViroUIRow key="room" width={ROW}>
        <ViroUIText
          text={hasPassthrough() ? 'Show my room' : 'No passthrough in this build'}
          width={0.7}
          lines={1}
        />
        <ViroUIToggle
          value={studio.room}
          disabled={!hasPassthrough()}
          onChange={(room) => patch({ room })}
        />
      </ViroUIRow>
    );
  }
  return rows;
}

function Gallery({ studio, patch }: { studio: StudioState; patch: Patch }): React.JSX.Element {
  return (
    <ViroUICard width={GALLERY_W} readFrom={studio.distance}>
      <ViroUIRow width={INNER}>
        <ViroUITitle text="Component gallery" width={INNER - 0.2} lines={1} />
        <ViroUIIconButton
          icon="settings"
          tone={studio.layoutOpen ? 'primary' : 'secondary'}
          onPress={() => patch({ layoutOpen: !studio.layoutOpen })}
        />
      </ViroUIRow>
      <ViroUIRow width={INNER}>
        {TABS.map((tab) => (
          <ViroUIButton
            key={tab}
            label={tab}
            width={0.275}
            tone={tab === studio.tab ? 'primary' : 'secondary'}
            onPress={() => patch({ tab })}
          />
        ))}
      </ViroUIRow>
      <ViroUIScrollView key={studio.tab} width={INNER} height={0.62}>
        {galleryRows(studio, patch)}
      </ViroUIScrollView>
    </ViroUICard>
  );
}

function LayoutCard({ studio, patch }: { studio: StudioState; patch: Patch }): React.JSX.Element {
  return (
    <ViroUICard width={0.86} readFrom={studio.distance}>
      <ViroUIRow width={0.72}>
        <ViroUITitle text="Layout" width={0.5} lines={1} />
        <ViroUIIconButton icon="close" onPress={() => patch({ layoutOpen: false })} />
      </ViroUIRow>
      <ViroUIText text={`Distance ${studio.distance.toFixed(1)} m`} width={0.72} lines={1} />
      <ViroUISlider
        width={0.64}
        min={1.6}
        max={3}
        steps={14}
        value={studio.distance}
        onChange={(distance) => patch({ distance })}
      />
      <ViroUIText text={`Side angle ${Math.round(studio.sideAngle)}°`} width={0.72} lines={1} />
      <ViroUISlider
        width={0.64}
        min={34}
        max={54}
        steps={10}
        value={studio.sideAngle}
        onChange={(sideAngle) => patch({ sideAngle })}
      />
      <ViroUIButton
        label="Reset layout"
        tone="secondary"
        onPress={() => patch({ distance: STUDIO_HOME.distance, sideAngle: STUDIO_HOME.sideAngle })}
      />
    </ViroUICard>
  );
}

const LIGHTBOX_W = 1.6;
const LIGHTBOX_IMG_W = LIGHTBOX_W - 0.14;
const LIGHTBOX_IMG_H = (LIGHTBOX_IMG_W * 501) / 640;
/** The layer a dropdown's open list uses, so the lightbox draws over every card. */
const POPUP_LAYER: Layer = {
  card: ViroUI.ORDER.popup,
  highlight: ViroUI.ORDER.popup,
  text: ViroUI.ORDER.popupText,
};

/** The gallery image blown up on its own card, over a dimmed scene. */
function Lightbox({ studio, patch }: { studio: StudioState; patch: Patch }): React.JSX.Element | null {
  const index = studio.lightbox;
  const image = index === null ? undefined : IMAGES[index];
  if (index === null || !image) return null;
  const close = () => patch({ lightbox: null });
  const step = (dir: number) => patch({ lightbox: (index + IMAGES.length + dir) % IMAGES.length });
  return (
    <LayerContext.Provider value={POPUP_LAYER}>
      <At pose={onArc(0, studio.distance - 0.45)}>
        <ViroUICard width={LIGHTBOX_W} readFrom={studio.distance - 0.45}>
          <ViroUIRow width={LIGHTBOX_IMG_W}>
            <ViroUITitle text={image.title} width={LIGHTBOX_IMG_W - 0.16} lines={1} />
            <ViroUIIconButton icon="close" onPress={close} />
          </ViroUIRow>
          <ViroUIImage source={image.source} width={LIGHTBOX_IMG_W} height={LIGHTBOX_IMG_H} />
          <ViroUIRow width={LIGHTBOX_IMG_W}>
            <ViroUIIconButton icon="chevron-left" onPress={() => step(-1)} />
            <ViroUIText text={`${index + 1} / ${IMAGES.length}`} width={LIGHTBOX_IMG_W - 0.3} align="center" />
            <ViroUIIconButton icon="chevron-right" onPress={() => step(1)} />
          </ViroUIRow>
        </ViroUICard>
      </At>
    </LayerContext.Provider>
  );
}

/** Says what is on the object: the eye-gaze ray, or a controller or hand. */
function SpatialObject({ studio }: { studio: StudioState }): React.JSX.Element {
  const target = useShowcase((s) => s.target);
  const setTarget = useShowcase((s) => s.setTarget);
  const { position } = onArc(studio.sideAngle, studio.distance);
  const size = OBJECT_SIZE * studio.size;
  const start: Vec3 = [position[0], 1.3, position[2]];
  const note =
    target === null ? 'Point at the cube' : target === 'gaze' ? 'You are looking at it' : 'Drag me';
  return (
    <>
      <ViroNode
        key={`${studio.distance}:${studio.sideAngle}`}
        position={start}
        dragType="FixedDistance"
        onDrag={() => undefined}
        onHover={(over, _position, source) => {
          const eyes = (source as unknown) === EYE_GAZE;
          setTarget(over ? (eyes ? 'gaze' : 'pointer') : null);
        }}
      >
        <ViroBox
          width={size}
          height={size}
          length={size}
          rotation={[12, 35, 0]}
          materials={[TINTS[studio.tint]]}
          shadowCastingBitMask={studio.shadow ? 1 : 0}
        />
      </ViroNode>
      <At pose={onArc(studio.sideAngle, studio.distance, 0.86)}>
        <Label text={note} width={0.8} size={0.05} align="center" color={ViroUI.THEME.text} />
      </At>
    </>
  );
}

/** Panels, controls and a 3D object, all placed by the same layout maths. */
export default function StudioScene(): React.JSX.Element {
  const studio = useShowcase((s) => s.studio);
  const patch = useShowcase((s) => s.setStudio);
  const setReady = useShowcase((s) => s.setReady);
  useEffect(setReady, [setReady]);

  if (studio.lightbox !== null) return <Lightbox studio={studio} patch={patch} />;

  return (
    <>
      {studio.room ? (
        <ViroQuad
          position={[0, 0, -2]}
          rotation={[-90, 0, 0]}
          width={8}
          height={8}
          arShadowReceiver
          ignoreEventHandling
        />
      ) : (
        <City />
      )}
      <At pose={onArc(0, studio.distance)}>
        <Gallery studio={studio} patch={patch} />
      </At>
      {studio.layoutOpen && (
        <At pose={onArc(-studio.sideAngle, studio.distance)}>
          <LayoutCard studio={studio} patch={patch} />
        </At>
      )}
      <SpatialObject studio={studio} />
      <ScenesButton pose={onArc(0, studio.distance, 0.5)} distance={studio.distance} />
    </>
  );
}
