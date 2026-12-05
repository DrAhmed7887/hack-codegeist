import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { T } from './tokens';

/**
 * Burnt-in narration caption (template Caption, re-skinned): hand-written text,
 * 50 px system-ui on an ink plate, bottom safe area, max 2 lines, 6f in / 6f out.
 */
export const Caption: React.FC<{ text: string; duration: number; bottom?: number; fontSize?: number }> = ({ text, duration, bottom = 40, fontSize = 50 }) => {
  const frame = useCurrentFrame();
  const inT = interpolate(frame, [0, 6], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const outT = interpolate(frame, [duration - 6, duration], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        bottom,
        transform: `translate(-50%, ${(1 - inT) * 6}px)`,
        maxWidth: 1640,
        width: 'max-content',
        padding: '12px 30px 14px',
        borderRadius: 12,
        background: 'rgba(17, 24, 39, 0.90)',
        color: '#ffffff',
        fontFamily: T.font,
        fontSize,
        fontWeight: 600,
        lineHeight: 1.22,
        letterSpacing: '-0.005em',
        textAlign: 'center',
        opacity: inT * outT,
        boxShadow: '0 6px 20px rgba(15, 23, 42, 0.22)',
        border: '2px solid rgba(255, 255, 255, 0.55)',
      }}
    >
      {text}
    </div>
  );
};
