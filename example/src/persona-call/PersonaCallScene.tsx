/**
 * Experience 04 — Spatial Persona Calling.
 *
 * A Vision Pro-style spatial call: the remote persona is world-anchored
 * ahead of the viewer, dragged with gaze + pinch inside comfortable
 * limits, and voiced through a spatial emitter parked at her mouth. Her
 * final GaussianExpo asset is still being produced — until it lands, the
 * scene shows an honest presence anchor (a position marker, never a
 * substitute character) and runs the full call + animation contract
 * against the nonvisual fixture.
 *
 * Stereoscopic splat pixels need the Viro spatial avatar pass bridged to
 * JS/native (virocore#137 native side exists; no bridge surface yet) —
 * docs/EXPERIENCE-04-SPATIAL-PERSONA-CALL.md tracks that workstream.
 */

import React, { useEffect } from 'react';
import { ViroMaterials, ViroNode, ViroQuad, ViroSphere } from '@reactvision/react-viro';

import { useTargetFocus } from '../scene/xrInput';
import { useShowcase } from '../showcase/showcase.store';
import { onArc } from '../showcase/layout';
import { At, ScenesButton } from '../showcase/parts';

import { CallPlate } from './callPlate';
import { selfPreviewPose, type Vec3 } from './layout';
import { usePersonaCall } from './personaCall.store';
import { headBus } from './tracking';

const CHROME_IDLE_MS = 6000;
/** Cap on holding the loader for the manifest — a manifest is small. */
const ASSET_READY_WAIT_MS = 8000;

ViroMaterials.createMaterials({
  personaAnchor: { lightingModel: 'Constant', diffuseColor: '#1D4A5E' },
  personaAnchorLit: { lightingModel: 'Constant', diffuseColor: '#4FE3FF' },
  personaSelf: { lightingModel: 'Constant', diffuseColor: '#22434F' },
});

/**
 * Her place in the world: a thin floor ring under the eye point marks the
 * anchor while the splat asset is pending, brightening under gaze/grab.
 * An invisible quad carries the hit area so she is grabbable by her
 * volume, not just the markers. Nothing here pretends to be a person.
 */
function PresenceAnchor(): React.JSX.Element {
  const grabbing = usePersonaCall((s) => s.grabbing);
  const remoteAsset = usePersonaCall((s) => s.remoteAsset);
  const { focused, onHover } = useTargetFocus();
  const s = usePersonaCall.getState();
  const lit = focused || grabbing;
  return (
    <ViroNode
      onHover={onHover}
      dragType="ReportOnly"
      onDrag={(to) => s.movePersona(to as Vec3)}
      onClickState={(state) => {
        if (state === 1) s.setGrabbing(true);
        else s.setGrabbing(false);
      }}
      onClick={() => s.pokeChrome()}
    >
      {/* invisible bust-sized hit volume — gaze/pinch land anywhere on her */}
      <ViroQuad
        position={[0, -0.35, 0]}
        width={0.62}
        height={1.15}
        materials={['showcaseHit']}
        highAccuracyEvents
      />
      {remoteAsset === 'loaded' ? null : (
        <>
          {/* floor ring, 1 m below the eye point */}
          <ViroSphere
            position={[0, -1.0, 0]}
            radius={0.24}
            scale={[1, 0.04, 1]}
            materials={[lit ? 'personaAnchorLit' : 'personaAnchor']}
            shadowCastingBitMask={0}
          />
          {/* a small presence marker at eye height — a dot, not a head */}
          <ViroSphere
            radius={0.045}
            materials={[lit ? 'personaAnchorLit' : 'personaAnchor']}
            shadowCastingBitMask={0}
          />
        </>
      )}
    </ViroNode>
  );
}

/** The optional look at your own persona — a marker until splats bind. */
function SelfPreview(): React.JSX.Element {
  const pose = selfPreviewPose(headBus.pose);
  return (
    <At pose={{ position: pose.position, yaw: pose.yaw }}>
      <ViroSphere radius={0.09} materials={['personaSelf']} shadowCastingBitMask={0} />
    </At>
  );
}

export default function PersonaCallScene(): React.JSX.Element {
  const persona = usePersonaCall((s) => s.persona);
  const chrome = usePersonaCall((s) => s.chrome);
  const selfPreview = usePersonaCall((s) => s.selfPreview);

  // Loader contract: hold ready until the remote manifest's verdict is
  // in — the avatar asset resolves while the loader is on screen instead
  // of the scene arriving still awaiting it. Bounded so a dead manifest
  // URL can't trap the loader; a late verdict still lands on the plate.
  useEffect(() => {
    let live = true;
    const ready = () => {
      if (live) useShowcase.getState().setReady();
    };
    const cap = setTimeout(ready, ASSET_READY_WAIT_MS);
    void usePersonaCall
      .getState()
      .preloadRemoteAsset()
      .finally(() => {
        clearTimeout(cap);
        ready();
      });
    return () => {
      live = false;
      clearTimeout(cap);
    };
  }, []);

  // Per-frame seam: listener/emitter poses + speech-driven animation.
  useEffect(() => {
    let live = true;
    let raf = 0;
    const tick = () => {
      if (!live) return;
      usePersonaCall.getState().driveFrame();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      live = false;
      cancelAnimationFrame(raf);
    };
  }, []);

  // Auto-hide the controls while idle; any interaction re-pokes them.
  useEffect(() => {
    const t = setInterval(() => usePersonaCall.getState().tickChrome(CHROME_IDLE_MS), 500);
    return () => clearInterval(t);
  }, []);

  // Leaving the scene ends the call and frees the audio graph.
  useEffect(() => () => void usePersonaCall.getState().endCall(), []);

  return (
    <ViroNode>
      <ViroNode position={persona.position} rotation={[0, persona.yaw, 0]}>
        <PresenceAnchor />
        {chrome ? (
          <ViroNode position={[0, -0.62, 0]}>
            <CallPlate distance={1.5} />
          </ViroNode>
        ) : null}
      </ViroNode>
      {selfPreview ? <SelfPreview /> : null}
      <ScenesButton pose={onArc(0, 1.6, 0.62)} distance={1.6} />
    </ViroNode>
  );
}
