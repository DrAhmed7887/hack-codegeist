import React from 'react';
import { useCurrentFrame } from 'remotion';
import { rise } from './helpers';
import { T } from './tokens';

/** Small mono context label (record id, source). Hand-built, demo tokens. */
export const Label: React.FC<{ at: number; x: number; y: number; children: React.ReactNode; size?: number; color?: string; align?: 'left' | 'center' }> = ({ at, x, y, children, size = 30, color = T.muted, align = 'left' }) => {
  const f = useCurrentFrame();
  const t = rise(f, at);
  return (
    <div
      style={{
        position: 'absolute',
        left: align === 'center' ? 0 : x,
        width: align === 'center' ? 1920 : undefined,
        textAlign: align,
        top: y,
        fontFamily: T.mono,
        fontSize: size,
        color,
        opacity: t,
        transform: `translateY(${(1 - t) * 10}px)`,
        letterSpacing: '0.01em',
      }}
    >
      {children}
    </div>
  );
};

/** Pill badge, e.g. the offline-harness disclosure. */
export const Badge: React.FC<{ at: number; x: number; y: number; tone?: 'warn' | 'accent' | 'ink'; children: React.ReactNode; size?: number; center?: boolean }> = ({ at, x, y, tone = 'warn', children, size = 34, center }) => {
  const f = useCurrentFrame();
  const t = rise(f, at);
  const c = tone === 'warn' ? { fg: T.warn, bg: T.warnbg, bd: T.warn } : tone === 'accent' ? { fg: T.accent, bg: '#e8f0fb', bd: T.accent } : { fg: '#fff', bg: T.ink, bd: T.ink };
  return (
    <div style={{ position: 'absolute', left: center ? 0 : x, top: y, width: center ? 1920 : undefined, display: 'flex', justifyContent: center ? 'center' : 'flex-start', opacity: t, transform: `translateY(${(1 - t) * 10}px)` }}>
      <div style={{ fontFamily: T.font, fontWeight: 700, fontSize: size, color: c.fg, background: c.bg, border: `2.5px solid ${c.bd}`, borderRadius: 10, padding: '10px 24px', boxShadow: '0 8px 24px rgba(15,23,42,0.12)' }}>{children}</div>
    </div>
  );
};

/** Demo-style card (same as web/demo.html .tile / section: white, 2px #1f2937, radius 8). */
export const Card: React.FC<{ style?: React.CSSProperties; children: React.ReactNode; opacity?: number }> = ({ style, children, opacity = 1 }) => (
  <div style={{ position: 'absolute', background: T.card, border: `3px solid ${T.line}`, borderRadius: 12, opacity, ...style }}>{children}</div>
);
