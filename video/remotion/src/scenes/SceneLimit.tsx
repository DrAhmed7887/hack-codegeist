import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { rise, segAt, win, wordAt } from '../lib/helpers';
import { RecordPanels } from './SceneExtract';
import { T } from '../lib/tokens';

const S = 'b08_limit';

const ROWS = [
  { title: 'Synthetic data', body: '15-record blind holdout and 500-asset fleet. No real hospital data.', src: 'eval/blind_holdout.json meta · data/inventory.json' },
  { title: 'Signed, not field-validated', body: 'Priority follows the FDA recall class; unknown class goes to human review.', src: 'rules/match_rules.json · status signed' },
  { title: 'Offline harness', body: 'Live Atlassian Cloud (Forge) deploy still pending.', src: 'web/demo.html · manifest.yml' },
];

// 139.7-156.7 s: the honest limit. The real misses, shown in the live page,
// then what is synthetic or pending.
export const SceneLimit: React.FC = () => {
  const f = useCurrentFrame();
  const list = segAt(S, 3);
  const at = [segAt(S, 3), segAt(S, 4), segAt(S, 5)];
  return (
    <AbsoluteFill style={{ background: T.bg }}>
      <RecordPanels id="Z-9005-2026" label="Blind holdout Z-9005-2026 · untuned · missed" from={-10} to={segAt(S, 2) + 4} term="Device Identifier (DI):" termAt={wordAt(S, 1, 5)} row="udi" rowAt={wordAt(S, 1, 7)} tone={T.warn} />
      <RecordPanels id="Z-9007-2026" label="Blind holdout Z-9007-2026 · untuned · missed" from={segAt(S, 2) - 4} to={list + 4} field="pd" term="Cat. No." termAt={wordAt(S, 2, 1)} row="catalog" rowAt={wordAt(S, 2, 3)} tone={T.warn} />
      <AbsoluteFill style={{ opacity: win(f, list - 4, 100000) }}>
        <div style={{ position: 'absolute', left: 140, top: 90, fontFamily: T.font, fontSize: 60, fontWeight: 750, color: T.ink }}>What this does not show</div>
        {ROWS.map((r, i) => {
          const t = rise(f, at[i], 12);
          return (
            <div key={r.title} style={{ position: 'absolute', left: 140, top: 220 + i * 210, width: 1640, opacity: t, transform: `translateY(${(1 - t) * 14}px)`, borderLeft: `10px solid #b45309`, background: T.warnbg, borderRadius: 6, padding: '18px 30px' }}>
              <div style={{ fontFamily: T.font, fontSize: 48, fontWeight: 750, color: T.warn }}>{r.title}</div>
              <div style={{ fontFamily: T.font, fontSize: 38, fontWeight: 550, color: T.warn, marginTop: 2 }}>{r.body}</div>
              <div style={{ fontFamily: T.mono, fontSize: 26, color: T.muted, marginTop: 6 }}>{r.src}</div>
            </div>
          );
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
