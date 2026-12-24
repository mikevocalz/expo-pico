import { useEffect } from 'react';
import { Platform } from 'react-native';
import { ViroMaterials } from '@reactvision/react-viro';
import { Asset } from 'expo-asset';
import { ViroRivePanel } from 'viro-rive';

import { useShowcase } from './showcase.store';
import { PALETTE } from './theme';

export const RIVE_LOADER_MATERIAL = 'sceneLoaderRive';

/** Pixels across the square texture: about 25 per degree on the loader card. */
const RESOLUTION = 512;

ViroMaterials.createMaterials({
  [RIVE_LOADER_MATERIAL]: { lightingModel: 'Constant', diffuseColor: '#FFFFFF' },
});

let panel: ViroRivePanel | null = null;
/** Kept here because a loader can mount before the panel exists. */
let onScreen = false;

async function open(created: ViroRivePanel): Promise<void> {
  const [asset] = await Asset.loadAsync(require('../../assets/rive/loader/loader.riv'));
  if (!asset?.localUri) throw new Error('loader.riv has no local file');
  await created.load(
    {
      uri: asset.localUri,
      artboard: 'RiveLoader',
      stateMachine: 'Loader',
      viewModel: 'RiveLoader',
    },
    {
      material: RIVE_LOADER_MATERIAL,
      width: RESOLUTION,
      height: RESOLUTION,
      background: parseInt(`FF${PALETTE.card.slice(1)}`, 16),
    }
  );
}

/**
 * Opens the Rive loader for as long as the immersive scene is mounted, so it is
 * ready before the first scene is chosen. A build or device that cannot play it
 * keeps `riveLoader` false, and the loader shows its GIF.
 */
export function useRiveLoader(): void {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let created: ViroRivePanel;
    try {
      created = new ViroRivePanel();
    } catch (error) {
      console.warn('Showcase: the Rive loader is not in this build', error);
      return;
    }
    panel = created;
    created.setPlaying(onScreen);
    open(created)
      .then(() => {
        if (panel === created) useShowcase.getState().setRiveLoader(true);
      })
      .catch((error: unknown) => {
        if (panel === created) console.warn('Showcase: the Rive loader did not open', error);
      });
    return () => {
      panel = null;
      useShowcase.getState().setRiveLoader(false);
      created.close();
    };
  }, []);
}

/** Runs the animation only while a loader is on screen. */
export function usePlayRiveLoader(): void {
  useEffect(() => {
    const show = (visible: boolean): void => {
      onScreen = visible;
      panel?.setPlaying(visible);
    };
    show(true);
    return () => show(false);
  }, []);
}
