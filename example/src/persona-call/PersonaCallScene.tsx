/**
 * Experience 04 — Spatial Persona Calling.
 *
 * A Vision Pro-style spatial call: the remote persona is world-anchored
 * ahead of the viewer, dragged with gaze + pinch inside comfortable
 * limits, and voiced through a spatial emitter parked at her mouth. Her
 * visible body is a Gaussian splat rendered by `@viro-external/splat-pass`
 * through the choreographer's post-opaque slot — the bundled bust SPZ
 * shows out of the box, `EXPO_PUBLIC_PERSONA_SPLAT_URL` overrides it
 * with a real capture, and when the native bridge is absent the scene
 * falls back to an honest presence anchor (a position marker, never a
 * substitute character).
 */

import React, { useEffect } from 'react';
import {
  Viro360Image,
  ViroMaterials,
  ViroNode,
  ViroQuad,
  ViroSphere,
} from '@reactvision/react-viro';

import { useTargetFocus } from '../scene/xrInput';
import { prepareSplatRenderThread } from '@viro-external/splat-pass';
import { useShowcase } from '../showcase/showcase.store';
import { onArc } from '../showcase/layout';
import { At, ScenesButton } from '../showcase/parts';

import { CallPlate } from './callPlate';
import { PERSONA_ENV } from './env';
import { selfPreviewPose, type Vec3 } from './layout';
import { demoSeatsOf, recordGazeHit, usePersonaCall } from './personaCall.store';
import {
  attachPersonaSplat,
  attachSelfSplat,
  awaitWorldDrawn,
  detachPersonaSplat,
  markSplatSettled,
  syncSeatAvatars,
  whenSplatSettled,
} from './personaSplat';
import { headBus } from './tracking';

const CHROME_IDLE_MS = 6000;
/** Cap on holding the loader for manifest verdict + splat staging. */
const ASSET_READY_WAIT_MS = 20000;
/** Autostart retries: a transient ws error shouldn't kill the demo. */
const AUTOSTART_TRIES = 4;
const AUTOSTART_RETRY_MS = 3000;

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
      onGaze={onGaze}
      dragType="ReportOnly"
      onDrag={(to) => s.movePersona(to as Vec3)}
      onClickState={(state) => {
        if (state === 1) s.setGrabbing(true);
        else s.setGrabbing(false);
      }}
      onClick={() => s.pokeChrome()}
    >
      {/* invisible hit volume across both personas — gaze/pinch land on either */}
      <ViroQuad
        position={[0, -0.35, 0]}
        width={1.1}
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

const onGaze = (hovering: boolean, position: number[]) => {
  if (hovering && position.length === 3) recordGazeHit(position as Vec3);
};

/**
 * An invisible wall behind the personas that only the eye-gaze ray reads, so
 * the user's own persona can look where the user looks past the pair.
 */
function GazeWall(): React.JSX.Element {
  return (
    <ViroQuad
      position={[0, 0, -2.5]}
      width={14}
      height={9}
      materials={['showcaseHit']}
      onGaze={onGaze}
      highAccuracyEvents
    />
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
  const attachPulse = usePersonaCall((s) => s.attachPulse);
  const backdropReady = usePersonaCall((s) => s.backdropReady);
  const callStatus = usePersonaCall((s) => s.callStatus);

  // Loader contract: hold the spinner until the world is genuinely up —
  // the remote manifest's verdict AND both splat passes settled (live or
  // terminally failed) — so nobody lands in an empty scene. Bounded so a
  // dead manifest or absent bridge can't trap the loader; late verdicts
  // still land on the plate.
  useEffect(() => {
    let live = true;
    const ready = () => {
      if (live) useShowcase.getState().setReady();
    };
    const cap = setTimeout(ready, ASSET_READY_WAIT_MS);
    void Promise.all([usePersonaCall.getState().preloadRemoteAsset(), whenSplatSettled()]).finally(
      () => {
        clearTimeout(cap);
        ready();
      }
    );
    return () => {
      live = false;
      clearTimeout(cap);
    };
  }, []);

  // Dev autostart: EXPO_PUBLIC_PERSONA_AUTOSTART=1 starts the call once
  // the world is staged AND the first sort has landed — she greets a
  // scene that's already there, not a void or a skeleton. Retries a
  // failed join; a transient ws error shouldn't kill the demo.
  useEffect(() => {
    if (!PERSONA_ENV.autostart) return;
    let live = true;
    let timer = 0;
    const tryStart = (left: number) => {
      if (!live || left <= 0) return;
      const s = usePersonaCall.getState();
      if (s.phase === 'idle' || s.phase === 'ended' || s.phase === 'failed') {
        void s.startCall().then(() => {
          if (!live) return;
          if (usePersonaCall.getState().phase === 'failed' && left > 1) {
            timer = setTimeout(() => tryStart(left - 1), AUTOSTART_RETRY_MS);
          }
        });
      }
    };
    void Promise.race([
      whenSplatSettled(),
      new Promise((r) => setTimeout(r, ASSET_READY_WAIT_MS)),
    ]).then(() => tryStart(AUTOSTART_TRIES));
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Her splat body: register the render pass against this activity's
  // navigator and release it on exit. The scene mounts before the OpenXR
  // renderer has built its choreographer — "renderer has no choreographer"
  // is the transient case, so retry on a fixed cadence until the pass is
  // live or the attempt window closes. An absent bridge only annotates
  // the plate — the placeholder anchor keeps marking her spot.
  useEffect(() => {
    let live = true;
    let timer = 0;
    let attempts = 0;
    // Keep UI batches flowing while registerPass's addUIBlock waits to
    // execute — a starved queue means the second pass never attaches.
    const pulse = setInterval(() => usePersonaCall.getState().pulseAttach(), 100);
    const tryAttach = () => {
      // Sequential: concurrent registerPass calls race the native fetch
      // worker — the second can wedge before its request leaves.
      void (async () => {
        const remote = await attachPersonaSplat();
        const self = await attachSelfSplat();
        return [remote, self] as const;
      })().then(([remote, self]) => {
        if (!live) return;
        const transient = [remote, self].some(
          (r) => r.status === 'failed' && /choreographer|timed out/i.test(r.detail)
        );
        if (transient && attempts++ < 20) {
          timer = setTimeout(tryAttach, 750);
          return;
        }
        const parts: string[] = [];
        const describe = (name: string, r: typeof remote) => {
          if (r.status !== 'live') return;
          parts.push(
            r.animatedBy === 'gaussianexpo' ? `${name} live (GaussianExpo)` : `${name} live`
          );
          if (r.gaussianError) {
            parts.push(`${name}: ${r.gaussianError}`);
            console.warn(`[persona] ${name} is not animated by GaussianExpo: ${r.gaussianError}`);
          }
        };
        describe('mina', remote);
        describe('mike', self);
        const detail =
          parts.length > 0
            ? parts.join(' · ')
            : remote.status === 'live'
              ? 'splat pass'
              : remote.detail;
        usePersonaCall.getState().reportSplatPass(remote.status === 'live', detail);
        // Registration is not render-settled: hold the loader + autostart
        // until each live pass has a real sorted order on the GPU (the
        // native raster gate keeps splats undrawn before that) and the
        // deform bases are bound — voice never precedes a formed world.
        void awaitWorldDrawn().finally(() => markSplatSettled());
        clearInterval(pulse);
      });
    };
    tryAttach();
    return () => {
      live = false;
      clearTimeout(timer);
      clearInterval(pulse);
      void detachPersonaSplat();
    };
  }, []);

  // Each person in the call brings their own avatar. It loads once the first
  // pair is up, and changes when somebody joins, leaves or sends theirs.
  const seated = usePersonaCall((s) => s.seated);
  useEffect(() => {
    let stale = false;
    let pulse: ReturnType<typeof setInterval> | null = null;
    void whenSplatSettled().then(async () => {
      if (stale) return;
      // As above: a pass registers only while UI batches flow.
      pulse = setInterval(() => usePersonaCall.getState().pulseAttach(), 100);
      // Demo seats carry no manifest, so they get the default persona.
      const demo = demoSeatsOf(seated).map((id) => ({ id, manifest: null }));
      await syncSeatAvatars([...seated, ...demo], { stale: () => stale });
      if (pulse) clearInterval(pulse);
    });
    return () => {
      stale = true;
      if (pulse) clearInterval(pulse);
    };
  }, [seated]);

  // Per-frame seam: listener/emitter poses + speech-driven animation.
  useEffect(() => {
    let live = true;
    let raf = 0;
    let failures = 0;
    let last = 0;
    const tick = (at: number) => {
      if (!live) return;
      // Personas take their poses from this loop, so a gap here is a freeze.
      if (last > 0 && at - last > 250) {
        console.warn(`[persona] animation loop stalled ${Math.round(at - last)} ms`);
      }
      last = at;
      // Queue the next frame first: one bad frame must not stop the loop,
      // which would freeze every persona for the rest of the call.
      raf = requestAnimationFrame(tick);
      try {
        usePersonaCall.getState().driveFrame();
      } catch (e) {
        if (failures++ % 90 === 0) console.warn('[persona] frame skipped:', e);
      }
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

  // Before the backdrop mounts, the render thread needs Viro's placeholder
  // textures, or drawing the backdrop while it still uploads crashes it.
  useEffect(() => {
    prepareSplatRenderThread();
    usePersonaCall.setState({ backdropReady: true });
  }, []);

  // Leaving the scene ends the call and frees the audio graph.
  useEffect(
    () => () => {
      // Re-entering the scene seats the pair at the viewer's eye height again.
      usePersonaCall.setState({ anchoredToViewer: false, backdropReady: false });
      void usePersonaCall.getState().endCall();
    },
    []
  );

  return (
    <ViroNode>
      {/* The call takes place in a penthouse salon: a 360° backdrop around the
          viewer, with the windows and skyline straight ahead. */}
      {backdropReady ? (
        <Viro360Image
          source={require('../../assets/persona/penthouse-salon.jpg')}
          rotation={[0, 90, 0]}
        />
      ) : null}
      {/* Attach-flush ticker: alternating width produces real mount items
          so a queued addUIBlock (registerPass) can't starve. */}
      <ViroQuad
        position={[0, -4, 0]}
        width={attachPulse % 2 === 0 ? 0.001 : 0.0011}
        height={0.001}
        materials={['showcaseHit']}
        shadowCastingBitMask={0}
      />
      <ViroNode position={persona.position} rotation={[0, persona.yaw, 0]}>
        <PresenceAnchor />
        <GazeWall />
        {chrome ? (
          // +z pulls the plate toward the viewer so her splat bust (an
          // ellipsoid roughly 20 cm deep at this anchor) doesn't cover it.
          <ViroNode position={[0, -0.62, 0.28]}>
            <CallPlate distance={1.5} status={callStatus ?? undefined} />
          </ViroNode>
        ) : null}
      </ViroNode>
      {selfPreview ? <SelfPreview /> : null}
      <ScenesButton pose={onArc(0, 1.6, 0.62)} distance={1.6} />
    </ViroNode>
  );
}
