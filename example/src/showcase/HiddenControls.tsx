import React from 'react';
import { ViroNode, ViroUI } from '@reactvision/react-viro';

import { onArc } from './layout';
import { At, Label } from './parts';
import { useShowcase } from './showcase.store';

/** What is left when the controls are hidden: a note below the line of sight. */
export function HiddenControls({ angle }: { angle: number }): React.JSX.Element {
  const setChrome = useShowcase((s) => s.setChrome);
  return (
    <At pose={onArc(angle, 1.5, 0.25)}>
      <ViroNode rotation={[-35, 0, 0]} onClick={() => setChrome(true)}>
        <Label
          text="Look here for controls"
          width={0.9}
          size={0.045}
          align="center"
          color={ViroUI.THEME.secondaryText}
        />
      </ViroNode>
    </At>
  );
}
