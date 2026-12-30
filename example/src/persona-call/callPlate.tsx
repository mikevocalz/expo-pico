/**
 * The call's control surface: one floating card under the persona with
 * every action on it — start/end, mute, volume, recenter, self-view and
 * a status strip that reports phase, AI presence and capability gaps
 * rather than guessing at them. Tron-styled through the shared ViroUI
 * theme (the flat NYC-Tron components can't mount inside the Viro scene
 * graph); auto-hides via the store's chrome idle timer.
 */

import React from 'react';
import {
  ViroNode,
  ViroUI,
  ViroUIButton,
  ViroUICard,
  ViroUIRow,
  ViroUIText,
  ViroUITitle,
} from '@reactvision/react-viro';

import { describeAsset } from './avatarContract';
import { Label } from '../showcase/parts';
import { personaDistance } from './layout';
import { usePersonaCall, type CallPhase } from './personaCall.store';
import { headBus } from './tracking';

const PHASE_TEXT: Record<CallPhase, string> = {
  idle: 'Ready',
  requesting: 'Setting up the room…',
  joining: 'Joining…',
  connected: 'In call',
  reconnecting: 'Reconnecting…',
  ended: 'Call ended',
  failed: 'Call failed',
};

const AI_TEXT = {
  offline: 'Persona offline',
  idle: 'Persona present',
  listening: 'Listening',
  thinking: 'Thinking',
  speaking: 'Speaking',
} as const;

export function CallPlate({ distance }: { distance: number }): React.JSX.Element {
  const phase = usePersonaCall((s) => s.phase);
  const error = usePersonaCall((s) => s.error);
  const ai = usePersonaCall((s) => s.ai);
  const remoteSpeaking = usePersonaCall((s) => s.remoteSpeaking);
  const muted = usePersonaCall((s) => s.muted);
  const volume = usePersonaCall((s) => s.volume);
  const selfPreview = usePersonaCall((s) => s.selfPreview);
  const remoteAsset = usePersonaCall((s) => s.remoteAsset);
  const remoteAssetDetail = usePersonaCall((s) => s.remoteAssetDetail);
  const caps = usePersonaCall((s) => s.caps);
  const debug = usePersonaCall((s) => s.debug);
  const persona = usePersonaCall((s) => s.persona);

  const inCall = phase === 'connected' || phase === 'reconnecting';
  const busy = phase === 'requesting' || phase === 'joining';

  const s = usePersonaCall.getState();

  const statusLine = error
    ? error
    : inCall
      ? `${AI_TEXT[ai]}${remoteSpeaking ? ' · speaking' : ''}${
          caps.control ? '' : ' · no control channel'
        }`
      : PHASE_TEXT[phase];

  return (
    <ViroNode>
      <ViroUICard width={0.92} readFrom={distance}>
        <ViroUITitle text={PHASE_TEXT[phase]} />
        <ViroUIText text={statusLine} />
        {!inCall && !busy ? (
          <ViroUIButton label="Start call" onPress={() => void s.startCall()} />
        ) : null}
        {inCall ? (
          <>
            <ViroUIRow width={0.84}>
              <ViroUIButton
                label={muted ? 'Unmute' : 'Mute'}
                tone={muted ? 'secondary' : 'primary'}
                onPress={() => void s.toggleMute()}
              />
              <ViroUIButton label="Interrupt" tone="secondary" onPress={() => s.interrupt()} />
              <ViroUIButton label="End call" tone="danger" onPress={() => void s.endCall()} />
            </ViroUIRow>
            <ViroUIRow width={0.84}>
              <ViroUIButton
                label="Volume -"
                tone="secondary"
                onPress={() => void s.setVolume(volume - 0.15)}
              />
              <ViroUIButton
                label="Volume +"
                tone="secondary"
                onPress={() => void s.setVolume(volume + 0.15)}
              />
              <ViroUIButton label="Recenter" tone="secondary" onPress={() => s.recenter()} />
            </ViroUIRow>
            <ViroUIRow width={0.84}>
              <ViroUIButton
                label={selfPreview ? 'Hide self-view' : 'Self-view'}
                tone={selfPreview ? 'primary' : 'secondary'}
                onPress={() => s.toggleSelfPreview()}
              />
              <ViroUIButton label="Hide" tone="secondary" onPress={() => s.hideChrome()} />
            </ViroUIRow>
          </>
        ) : null}
      </ViroUICard>
      <Label
        text={describeAsset(remoteAsset, remoteAssetDetail ?? undefined)}
        position={[0, -0.42, 0]}
        width={1.4}
        size={0.045}
        align="center"
        color={ViroUI.THEME.secondaryText}
      />
      {debug ? (
        <Label
          text={[
            `dist ${personaDistance(persona, headBus.pose?.position ?? [0, 0, 0]).toFixed(2)}m`,
            `fishjam ${caps.fishjam ? 'ok' : 'off'} · audio ${caps.audioApi ? 'ok' : 'off'} · ctrl ${
              caps.control ? 'ok' : 'off'
            } · splat ${caps.gaussian ? 'ok' : 'pending'}`,
          ].join('   ')}
          position={[0, -0.5, 0]}
          width={1.8}
          size={0.035}
          align="center"
          color={ViroUI.THEME.secondaryText}
        />
      ) : null}
    </ViroNode>
  );
}
