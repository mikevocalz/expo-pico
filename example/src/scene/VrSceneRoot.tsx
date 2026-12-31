import React, { useEffect } from 'react';
import { BackHandler, findNodeHandle, StyleSheet } from 'react-native';
import { ViroVRSceneNavigator } from '@reactvision/react-viro';

import { exitImmersiveScene } from '@expo-pico/core';

import { ShowcaseScene } from '../showcase/ShowcaseScene';
import { useShowcase } from '../showcase/showcase.store';
import { setSceneNavTag } from '../persona-call/sceneNav';
import { writeHandFrame } from '../persona-call/tracking';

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
      // Native render passes (splat-pass et al.) address this navigator's
      // choreographer by its view tag. findNodeHandle on the component
      // itself resolves the outer View wrapper; `_component` is the inner
      // VRTVRSceneNavigator (a VRT3DSceneNavigator) the bridge expects.
      ref={(navigator) => {
        const inner = navigator
          ? (navigator as unknown as { _component: object | null })._component
          : null;
        setSceneNavTag(inner ? (findNodeHandle(inner) ?? null) : null);
      }}
      initialScene={INITIAL_SCENE}
      handTrackingEnabled
      // 25-joint OpenXR frames (with orientations where the runtime emits
      // them) land in the persona-call tracking bus, not in React state.
      onHandUpdate={(e) => {
        const at = Date.now() / 1000;
        writeHandFrame('left', e.nativeEvent.left as never, at);
        writeHandFrame('right', e.nativeEvent.right as never, at);
      }}
      style={styles.navigator}
    />
  );
}

const styles = StyleSheet.create({
  navigator: { flex: 1 },
});
