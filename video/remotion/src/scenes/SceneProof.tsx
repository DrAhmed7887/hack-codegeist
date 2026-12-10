import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { rise, segAt, wordAt } from '../lib/helpers';
import { DigitRoll } from '../lib/DigitRoll';
import { Card } from '../lib/Bits';
import { T } from '../lib/tokens';

const S = 'b07_proof';

type Tile = { value: string; label: string; scope: string; scopeTone: 'warn' | 'accent'; src: string; key: string; at: number; x: number; y: number; w: number };

// 118.9-139.7 s: the proof board. Every value is copied from the file named
// under it (see STORYBOARD.md); tiles land on their spoken numbers.
export const SceneProof: React.FC = () => {
  const f = useCurrentFrame();
  const head = rise(f, segAt(S, 0), 12);
  const W3 = 560;
  const tiles: Tile[] = [
    { value: '26/26', label: 'UDI-bearing recalls found', scope: 'DEV SET · tuned on it', scopeTone: 'warn', src: 'eval/results/eval_v1.json', key: 'extraction_sample30', at: wordAt(S, 1, 0), x: 80, y: 190, w: W3 },
    { value: '35/35', label: 'non-circular matching cases', scope: 'INDEPENDENT GOLD', scopeTone: 'accent', src: 'eval/results/eval_v1.json', key: 'matching_independent', at: wordAt(S, 2, 0), x: 680, y: 190, w: W3 },
    { value: '13/15', label: 'blind-holdout cases', scope: 'UNTUNED BLIND HOLDOUT', scopeTone: 'accent', src: 'eval/results/holdout_v1.json', key: 'matching_blind_holdout', at: wordAt(S, 3, 0), x: 1280, y: 190, w: W3 },
    { value: '0', label: 'false matches, both benchmarks', scope: 'INDEPENDENT + BLIND', scopeTone: 'accent', src: 'eval_v1.json · holdout_v1.json', key: 'false_matches', at: wordAt(S, 4, 0), x: 80, y: 580, w: 860 },
    { value: '83/83', label: 'tests pass, 7 files', scope: 'OFFLINE · 0 NETWORK CALLS', scopeTone: 'accent', src: 'npm test (vitest)', key: 'Tests 83 passed (83)', at: wordAt(S, 4, 4), x: 980, y: 580, w: 860 },
  ];
  return (
    <AbsoluteFill style={{ background: T.bg }}>
      <div style={{ position: 'absolute', left: 80, top: 70, fontFamily: T.font, fontSize: 56, fontWeight: 750, color: T.ink, opacity: head, letterSpacing: '-0.01em' }}>
        Measured offline. Every number has a file.
      </div>
      {tiles.map((t) => {
        const o = rise(f, t.at - 2, 10);
        const scopeC = t.scopeTone === 'warn' ? { fg: T.warn, bg: T.warnbg } : { fg: T.accent, bg: '#e8f0fb' };
        return (
          <Card key={t.value + t.label} opacity={o} style={{ left: t.x, top: t.y, width: t.w, height: 350, padding: '22px 30px', boxSizing: 'border-box', transform: `translateY(${(1 - o) * 16}px)` }}>
            <div style={{ display: 'inline-block', fontFamily: T.font, fontWeight: 750, fontSize: 26, letterSpacing: '0.04em', color: scopeC.fg, background: scopeC.bg, border: `2px solid ${scopeC.fg}`, borderRadius: 6, padding: '2px 12px' }}>{t.scope}</div>
            <div style={{ marginTop: 6 }}>
              <DigitRoll value={t.value} delay={t.at} fontSize={124} />
            </div>
            <div style={{ fontFamily: T.font, fontSize: 34, fontWeight: 650, color: T.ink, marginTop: 2, whiteSpace: 'nowrap' }}>{t.label}</div>
            <div style={{ fontFamily: T.mono, fontSize: 25, color: T.muted, marginTop: 10, lineHeight: 1.3 }}>
              {t.src}
              <br />
              {t.key}
            </div>
          </Card>
        );
      })}
    </AbsoluteFill>
  );
};
