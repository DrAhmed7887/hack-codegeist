import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { rise, wordAt } from '../lib/helpers';
import { T } from '../lib/tokens';

const S = 'b09_close';

const STATS = [
  { v: '35/35', l: 'matching cases', scope: 'INDEPENDENT GOLD', w: 1 },
  { v: '13/15', l: 'untuned blind holdout', scope: 'BLIND HOLDOUT', w: 5 },
  { v: '0', l: 'false matches', scope: 'INDEPENDENT + BLIND', w: -1 },
];

// 156.7-169.1 s: close on the measurements + something a judge can open now.
export const SceneEnd: React.FC = () => {
  const f = useCurrentFrame();
  const mark = rise(f, wordAt(S, 0, 0), 14);
  const urlT = rise(f, wordAt(S, 1, 4), 12);
  return (
    <AbsoluteFill style={{ background: T.bg, backgroundImage: 'radial-gradient(1200px 700px at 50% 40%, #ffffff, rgba(255,255,255,0) 70%)' }}>
      <div style={{ position: 'absolute', left: 0, width: 1920, top: 150, textAlign: 'center', fontFamily: T.font, fontSize: 150, fontWeight: 800, color: T.ink, letterSpacing: '-0.03em', opacity: mark, transform: `scale(${1.04 - 0.04 * mark})` }}>
        RecallRouter
      </div>
      <div style={{ position: 'absolute', left: 0, width: 1920, top: 350, textAlign: 'center', fontFamily: T.font, fontSize: 38, fontWeight: 600, color: T.muted, opacity: mark }}>
        FDA device recalls to Jira work-order drafts. Nothing reaches Jira until a named engineer approves.
      </div>
      <div style={{ position: 'absolute', left: 0, width: 1920, top: 470, display: 'flex', justifyContent: 'center', gap: 40 }}>
        {STATS.map((s) => {
          const at = s.w >= 0 ? wordAt(S, 0, s.w) : wordAt(S, 1, 0);
          const t = rise(f, at, 10);
          return (
            <div key={s.v} style={{ width: 460, padding: '20px 28px', background: T.card, border: `3px solid ${T.line}`, borderRadius: 12, opacity: t, transform: `translateY(${(1 - t) * 14}px)` }}>
              <div style={{ display: 'inline-block', fontFamily: T.font, fontWeight: 750, fontSize: 26, letterSpacing: '0.04em', color: T.accent, background: '#e8f0fb', border: `2px solid ${T.accent}`, borderRadius: 6, padding: '2px 12px' }}>{s.scope}</div>
              <div style={{ fontFamily: T.font, fontSize: 104, fontWeight: 800, color: T.ink, lineHeight: 1.05, fontVariantNumeric: 'tabular-nums' }}>{s.v}</div>
              <div style={{ fontFamily: T.font, fontSize: 38, fontWeight: 650, color: T.ink }}>{s.l}</div>
            </div>
          );
        })}
      </div>
      <div style={{ position: 'absolute', left: 0, width: 1920, top: 760, textAlign: 'center', opacity: urlT, transform: `translateY(${(1 - urlT) * 12}px)` }}>
        <div style={{ fontFamily: T.mono, fontSize: 56, fontWeight: 700, color: T.accent }}>github.com/DrAhmed7887/hack-codegeist</div>
        <div style={{ fontFamily: T.font, fontSize: 40, fontWeight: 600, color: T.ink, marginTop: 14 }}>web/demo.html opens offline, no keys</div>
        <div style={{ fontFamily: T.mono, fontSize: 26, color: T.muted, marginTop: 18 }}>eval/results/eval_v1.json · eval/results/holdout_v1.json</div>
      </div>
    </AbsoluteFill>
  );
};
