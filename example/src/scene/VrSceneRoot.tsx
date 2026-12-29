import React, { useEffect } from 'react';
import { BackHandler, StyleSheet } from 'react-native';
import { ViroVRSceneNavigator } from '@reactvision/react-viro';

import { exitImmersiveScene } from '@expo-pico/core';

import { ShowcaseScene } from '../showcase/ShowcaseScene';
import { useShowcase } from '../showcase/showcase.store';

const INITIAL_SCENE = { scene: ShowcaseScene };

/**
 * Root component for `VRActivity`, registered as `"VRQuestScene"` from
 * index.js. This is the only immersive scene on PICO and on Meta Horizon
 * (Quest 3/3S, Meta VR Glasses): HomeScreen starts VRActivity through
 * `enterImmersiveScene()` on both.
 *
 * Viro auto-registers its own `ViroQuestEntryPoint` under that name on import,
 * but that component renders whatever `VRQuestNavigatorBridge.getIntent()`
 * returns — and the intent is only ever set by `ViroXRSceneNavigator` on its
 * Quest-gated path, immediately before it calls `VRLauncher.launchVRScene()`.
 * `ViroPlatform.isQuest` matches `Build.MANUFACTURER`/`BRAND` against Oculus
 * and Meta, so it is false on PICO: nothing sets an intent, and VRActivity
 * mounts with no scene and sits on a blank loading screen forever.
 *
 * Overriding the registration is the documented escape hatch — Viro's own
 * entry point says apps "can call AppRegistry.registerComponent('VRQuestScene',
 * ...) to override". Rendering the scene directly also drops the bridge
 * indirection, which only exists to ferry a scene across the panel/activity
 * split that PICO does not use.
 *
 * The scene is `ShowcaseScene`: a selector with three panes, and the scene it
 * opens (docs/adr/0002). Phones keep `InteractiveCubeScene` via XrScreen.
 *
 * Hardware back leaves a scene for the selector. From the selector it calls
 * `exitImmersiveScene()` from `@expo-pico/core`, which finishes this activity
 * and returns to the 2D panel.
 */
export function VrSceneRoot(): React.JSX.Element {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const { destination, open } = useShowcase.getState();
      if (destination !== 'selector') {
        open('selector');
        return true;
      }
      // Not react-viro's exitVRScene(): it delegates to a VRLauncher native
      // module the Viro plugin never generates, and is a documented no-op
      // without it — which is why back did nothing here.
      void exitImmersiveScene();
      return true;
    });
    return () => {
      sub.remove();
      // Nothing is mounted now, so a scene left open has to load again.
      const { destination, open } = useShowcase.getState();
      open(destination);
    };
  }, []);

  // Meta VR Glasses ship without controllers, so hands are the default input
  // there; Quest and PICO still accept controllers alongside.
  return (
    <ViroVRSceneNavigator
      initialScene={INITIAL_SCENE}
      handTrackingEnabled
      style={styles.navigator}
    />
  );
}

const styles = StyleSheet.create({
  navigator: { flex: 1 },
});
