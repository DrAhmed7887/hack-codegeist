import React from 'react';
import { Easing, interpolate, useCurrentFrame } from 'remotion';
import { T } from './tokens';

const DIGITS = '0123456789';

/** Odometer-style digit roll (template DigitRoll, re-skinned to demo tokens). Non-digits render static. */
export const DigitRoll: React.FC<{ value: string; delay?: number; fontSize?: number; color?: string; weight?: number }> = ({
  value,
  delay = 0,
  fontSize = 30,
  color = T.ink,
  weight = 800,
}) => {
  const frame = useCurrentFrame();
  const lineH = Math.round(fontSize * 1.12);
  let di = 0;
  return (
    <span style={{ fontFamily: T.font, fontWeight: weight, display: 'inline-flex', overflow: 'hidden', height: lineH, verticalAlign: 'bottom', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>
      {value.split('').map((ch, i) => {
        const target = DIGITS.indexOf(ch);
        if (target < 0) {
          return <span key={i} style={{ fontSize, lineHeight: `${lineH}px`, color }}>{ch}</span>;
        }
        const k = di++;
        const t = interpolate(frame, [delay + k * 3, delay + k * 3 + 20], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: Easing.bezier(0.25, 0.8, 0.25, 1),
        });
        const offset = (10 + target) * t * lineH;
        return (
          <span key={i} style={{ display: 'inline-block', height: lineH }}>
            <span style={{ display: 'block', transform: `translateY(${-offset}px)` }}>
              {(DIGITS + DIGITS).split('').map((d, j) => (
                <span key={j} style={{ display: 'block', fontSize, lineHeight: `${lineH}px`, color }}>{d}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
};
