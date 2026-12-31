import React, { useEffect } from 'react';
import { Viro360Video, ViroUIButton } from '@reactvision/react-viro';

import { HiddenControls } from './HiddenControls';
import { onArc } from './layout';
import { PANORAMA_ENV, PANORAMA_ID, streamUrl } from './media';
import { MissingVideo } from './MissingVideo';
import { At, HideButton, ScenesButton } from './parts';
import { PlayerDock } from './PlayerDock';
import { useShowcase } from './showcase.store';
import { useMuxPlayer } from './useMuxPlayer';
import { viewer } from './viewer';

const DOCK_DISTANCE = 1.8;

function Panorama({ playbackId }: { playbackId: string }): React.JSX.Element {
  const { key, video, controls, status } = useMuxPlayer('panorama', streamUrl(playbackId));
  const heading = useShowcase((s) => s.panoramaHeading);
  const setHeading = useShowcase((s) => s.setPanoramaHeading);
  const ready = useShowcase((s) => s.ready);
  const setReady = useShowcase((s) => s.setReady);
  const chrome = useShowcase((s) => s.chrome);
  const setChrome = useShowcase((s) => s.setChrome);

  useEffect(() => {
    if (status !== 'loading') setReady();
  }, [status, setReady]);

  const showControls = ready && (chrome || status === 'error');
  return (
    <>
      <Viro360Video key={key} {...video} rotation={[0, -heading, 0]} />
      {showControls && (
        <>
          <At pose={onArc(heading, DOCK_DISTANCE, 1.0)}>
            <PlayerDock
              id="panorama"
              title="360° video"
              distance={DOCK_DISTANCE}
              controls={controls}
            >
              <ViroUIButton
                label="Recenter"
                width={0.34}
                tone="secondary"
                onPress={() => setHeading(viewer.heading)}
              />
            </PlayerDock>
          </At>
          <ScenesButton pose={onArc(heading - 13, DOCK_DISTANCE, 0.36)} distance={DOCK_DISTANCE} />
          <At pose={onArc(heading + 13, DOCK_DISTANCE, 0.36)}>
            <HideButton distance={DOCK_DISTANCE} onPress={() => setChrome(false)} />
          </At>
        </>
      )}
      {ready && !showControls && <HiddenControls angle={heading} />}
    </>
  );
}

/** One 360° video around the viewer. */
export default function PanoramaScene(): React.JSX.Element {
  return PANORAMA_ID ? (
    <Panorama playbackId={PANORAMA_ID} />
  ) : (
    <MissingVideo setting={PANORAMA_ENV} example={`${PANORAMA_ENV}=yourPlaybackId`} />
  );
}
