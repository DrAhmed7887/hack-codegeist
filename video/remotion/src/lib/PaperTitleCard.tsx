import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { T } from './tokens';

/**
 * Paper title card (template PaperTitleCard / shotcraft paper-title-card):
 * word-by-word letterpress (delay 4 + i*4, 9f, scale 1.28 -> 1, blur 7 -> 0),
 * exactly one accent word, accent underline 16 -> 34f, 8f fade-out.
 * Re-skinned: demo bg paper, system-ui bold ink, accent #0b4f9c.
 */
export const PaperTitleCard: React.FC<{ duration: number; words: { text: string; accent?: boolean }[]; fontSize?: number }> = ({
  duration,
  words,
  fontSize = 112,
}) => {
  const frame = useCurrentFrame();
  const fadeOut = interpolate(frame, [duration - 8, duration], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const underline = interpolate(frame, [16, 34], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.3, 0, 0.2, 1) });
  return (
    <AbsoluteFill
      style={{
        backgroundColor: T.bg,
        backgroundImage: 'radial-gradient(1100px 700px at 50% 44%, #ffffff, rgba(255,255,255,0) 70%)',
        justifyContent: 'center',
        alignItems: 'center',
        opacity: fadeOut,
      }}
    >
      <div style={{ textAlign: 'center', maxWidth: 1600 }}>
        <div style={{ fontFamily: T.font, fontSize, fontWeight: 750, lineHeight: 1.12, color: T.ink, letterSpacing: '-0.02em', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: '0.26em' }}>
          {words.map((w, i) => {
            const delay = 4 + i * 4;
            const t = interpolate(frame, [delay, delay + 9], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.2, 0.75, 0.3, 1) });
            return (
              <span key={i} style={{ opacity: t, transform: `scale(${1.28 - 0.28 * t})`, filter: `blur(${(1 - t) * 7}px)`, display: 'inline-block', color: w.accent ? T.accent : undefined }}>
                {w.text}
              </span>
            );
          })}
        </div>
        <div style={{ height: 7, width: 220, margin: '40px auto 0', borderRadius: 4, background: T.accent, transform: `scaleX(${underline})` }} />
      </div>
    </AbsoluteFill>
  );
};
