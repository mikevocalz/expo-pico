import React, { Component, lazy, Suspense, useEffect, useRef } from 'react';
import {
  ViroNode,
  ViroScene,
  ViroUIButton,
  ViroUICard,
  ViroUILightRig,
  ViroUIText,
  ViroUITitle,
} from '@reactvision/react-viro';

import { XrController } from '../scene/xrInput';
import { writeHeadPose } from '../persona-call/tracking';

import './theme';
import { City } from './Environment';
import { showRoom } from './headset';
import { onArc } from './layout';
import { At, ScenesButton } from './parts';
import { useRiveLoader } from './riveLoader';
import { SceneLoader } from './SceneLoader';
import { SelectorScene } from './SelectorScene';
import { useShowcase, type SceneId } from './showcase.store';
import { createLookDown, headingOf, viewer } from './viewer';

const SCENES: Record<SceneId, React.LazyExoticComponent<() => React.JSX.Element>> = {
  studio: lazy(() => import('./StudioScene')),
  panorama: lazy(() => import('./PanoramaScene')),
  screen: lazy(() => import('./ScreenScene')),
  'persona-call': lazy(() => import('../persona-call/PersonaCallScene')),
};

function SceneFailed(): React.JSX.Element {
  const open = useShowcase((s) => s.open);
  const retry = useShowcase((s) => s.retryScene);
  return (
    <>
      <City />
      <At pose={onArc(0, 2)}>
        <ViroUICard readFrom={2}>
          <ViroUITitle text="This scene didn't open" />
          <ViroUIText text="Try it again, or choose another one." />
          <ViroUIButton label="Try again" onPress={retry} />
          <ViroUIButton label="Scenes" tone="secondary" onPress={() => open('selector')} />
        </ViroUICard>
      </At>
    </>
  );
}

/** Keeps a scene that throws from taking the immersive activity with it. */
class SceneBoundary extends Component<{ children: React.ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    console.error('Showcase scene failed', error);
  }

  override render(): React.ReactNode {
    return this.state.failed ? <SceneFailed /> : this.props.children;
  }
}

function Opening({ id }: { id: SceneId }): React.JSX.Element {
  return (
    <>
      <SceneLoader scene={id} cover={id === 'persona-call'} />
      <ScenesButton pose={onArc(0, 1.6, 0.72)} distance={1.6} />
    </>
  );
}

/**
 * The loader stays until the scene has something to show. It is not the
 * Suspense fallback, and it is hidden, not unmounted: in Viro's reconciler
 * a removed subtree's native nodes stay drawn, so the loader would float
 * over the scene forever.
 */
function OpenScene({ id }: { id: SceneId }): React.JSX.Element {
  const ready = useShowcase((s) => s.ready);
  const Scene = SCENES[id];
  return (
    <>
      <Suspense fallback={null}>
        <Scene />
      </Suspense>
      {/* `visible` alone leaves the text node drawn on this build — the
          label's visibility change never reaches the renderer. Park the
          loader well under the floor as well; position updates do apply. */}
      <ViroNode visible={!ready} position={ready ? [0, -100, 0] : [0, 0, 0]}>
        <Opening id={id} />
      </ViroNode>
    </>
  );
}

/**
 * The immersive root: the scene selector, or the one scene it opened. Only one
 * is mounted at a time, so a video that is left stops and frees its decoder.
 */
export function ShowcaseScene(): React.JSX.Element {
  const destination = useShowcase((s) => s.destination);
  const attempt = useShowcase((s) => s.sceneAttempt);
  const chrome = useShowcase((s) => s.chrome);
  const modal = useShowcase((s) => s.studio.lightbox !== null);
  const room = useShowcase(
    (s) => s.destination === 'studio' || (s.destination === 'screen' && s.surroundings === 'room')
  );

  useEffect(() => showRoom(room), [room]);
  useRiveLoader();

  const lookDown = useRef(createLookDown()).current;
  useEffect(() => lookDown.reset(), [chrome, lookDown]);

  return (
    <ViroScene
      onCameraTransformUpdate={({ position, forward, up }) => {
        writeHeadPose(position, forward, up);
        viewer.heading = headingOf(forward);
        if (!chrome && lookDown.update(forward)) useShowcase.getState().setChrome(true);
      }}
    >
      <XrController hidden={modal} showModel={destination !== 'persona-call'} />
      <ViroUILightRig shadowsAt={[0, 1.2, -2]} brightness={0.9} />
      {destination === 'selector' ? (
        <SelectorScene />
      ) : (
        <SceneBoundary key={`${destination}:${attempt}`}>
          <OpenScene id={destination} />
        </SceneBoundary>
      )}
    </ViroScene>
  );
}
