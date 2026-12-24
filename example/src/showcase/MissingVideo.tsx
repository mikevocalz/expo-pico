import React, { useEffect } from 'react';
import { ViroUIButton, ViroUICard, ViroUIText, ViroUITitle } from '@reactvision/react-viro';

import { City } from './Environment';
import { onArc } from './layout';
import { At } from './parts';
import { useShowcase } from './showcase.store';

/** Shown in place of a player when the build has no playback ID for it. */
export function MissingVideo({ setting, example }: { setting: string; example: string }) {
  const open = useShowcase((s) => s.open);
  const setReady = useShowcase((s) => s.setReady);
  useEffect(setReady, [setReady]);
  return (
    <>
      <City />
      <At pose={onArc(0, 2)}>
        <ViroUICard width={1.3} readFrom={2}>
          <ViroUITitle text="No video yet" width={1.16} />
          <ViroUIText text={`Add a Mux playback ID to ${setting}, then rebuild.`} width={1.16} />
          <ViroUIText text={example} width={1.16} />
          <ViroUIButton label="Back to scenes" onPress={() => open('selector')} />
        </ViroUICard>
      </At>
    </>
  );
}
