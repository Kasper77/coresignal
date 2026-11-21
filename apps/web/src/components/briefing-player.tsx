'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ArticleBriefing } from '../lib/publication';

interface BriefingPlayerProps {
  briefing: ArticleBriefing;
  headline: string;
}

export default function BriefingPlayer({
  briefing,
  headline,
}: BriefingPlayerProps) {
  const [state, setState] = useState<'loading' | 'available' | 'unavailable'>(
    'loading',
  );
  const { expiresAtMs } = briefing;

  const updateAvailability = useCallback(
    (video: HTMLVideoElement | null) => {
      if (!video) return;
      if (video.error || Date.now() >= expiresAtMs) {
        setState('unavailable');
      } else if (video.readyState >= video.HAVE_METADATA) {
        setState('available');
      }
    },
    [expiresAtMs],
  );

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function checkExpiry() {
      const timeRemaining = expiresAtMs - Date.now();
      if (timeRemaining <= 0) {
        setState('unavailable');
      } else {
        // Static pages and open tabs can outlive a single browser timer.
        timer = setTimeout(checkExpiry, Math.min(timeRemaining, 2_147_483_647));
      }
    }
    timer = setTimeout(checkExpiry);
    return () => clearTimeout(timer);
  }, [expiresAtMs]);

  if (state === 'unavailable') return null;

  return (
    <section
      hidden={state !== 'available'}
      className="article-briefing"
      aria-label="Animated article briefing"
    >
      <div className="briefing-heading">
        <span className="eyebrow">THE SIGNAL IN MOTION</span>
        <span>{briefing.durationSeconds}s explainer</span>
      </div>
      <video
        ref={updateAvailability}
        className="briefing-player"
        controls
        playsInline
        preload="metadata"
        aria-label={`Animated explainer: ${headline}`}
        src={briefing.playbackUrl}
        onLoadedMetadata={(event) => updateAvailability(event.currentTarget)}
        onError={() => setState('unavailable')}
      />
    </section>
  );
}
