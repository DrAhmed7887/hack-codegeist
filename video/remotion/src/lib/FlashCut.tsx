import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';

/** Bright-field cut (template FlashCut), cool demo-white bloom straddling a hard cut (from = cut - 5, 10f). */
export const FlashCut: React.FC<{ duration?: number }> = ({ duration = 10 }) => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [0, duration * 0.5, duration], [0, 0.55, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        opacity: o,
        background: 'radial-gradient(ellipse at 50% 45%, rgba(255,255,255,1), rgba(248,250,252,0.7) 55%, rgba(248,250,252,0.2) 85%)',
      }}
    />
  );
};
