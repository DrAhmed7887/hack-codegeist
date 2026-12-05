import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { crop, rise, segAt, wordAt } from '../lib/helpers';
import { Panel } from '../lib/PageCam';
import { DigitRoll } from '../lib/DigitRoll';
import { Label } from '../lib/Bits';
import { T } from '../lib/tokens';

// 0-12.5 s: cold open on the stake. One subject: the real code_info text of
// recall Z-0135-2026 (a Class II recall of a device-class I device) as the live
// page shows it. No logo, no title.
export const SceneCold: React.FC = () => {
  const f = useCurrentFrame();
  const c = crop('ci_Z-0135-2026');
  const zoom = 3.0;
  const pw = c.w * zoom;
  const x = (1920 - pw) / 2;
  const lineT = rise(f, segAt('b01_cold', 1) + 4, 12);
  const statAt = wordAt('b01_cold', 2, 2); // "lists"
  const statT = rise(f, statAt, 12);
  const rangeT = rise(f, segAt('b01_cold', 3), 12);
  return (
    <AbsoluteFill style={{ background: T.bg }}>
      <Label at={4} x={x} y={258} size={32}>openFDA recall Z-0135-2026 · device class I · code_info</Label>
      <div style={{ position: 'absolute', left: x, top: 310, boxShadow: '0 18px 50px rgba(15,23,42,0.10)', borderRadius: 18 }}>
        <Panel src="textures/ci_Z-0135-2026.png" tex={c} region={{ x: 0, y: 0, w: c.w, h: c.h }} zoom={zoom} x={0} y={0} />
      </div>
      <div
        style={{
          position: 'absolute', left: 0, width: 1920, top: 110, textAlign: 'center',
          fontFamily: T.font, fontWeight: 750, fontSize: 80, color: T.ink, letterSpacing: '-0.02em',
          opacity: lineT, transform: `translateY(${(1 - lineT) * 14}px)`,
        }}
      >
        Identifiers buried in <span style={{ color: T.accent }}>free text.</span>
      </div>
      <div style={{ position: 'absolute', left: x, top: 640, display: 'flex', alignItems: 'baseline', gap: 26, opacity: statT, transform: `translateY(${(1 - statT) * 12}px)` }}>
        <DigitRoll value="5,096" delay={statAt} fontSize={120} color={T.ink} />
        <div style={{ fontFamily: T.font, fontSize: 52, fontWeight: 650, color: T.ink }}>
          openFDA device recalls
          <div style={{ fontSize: 40, fontWeight: 500, color: T.muted, opacity: rangeT }}>January 2025 to November 2026 · source: CLAIMS.md claim 1</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
