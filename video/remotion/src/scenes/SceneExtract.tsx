import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { crop, rise, segAt, win, wordAt } from '../lib/helpers';
import { Panel, Ring } from '../lib/PageCam';
import { Label } from '../lib/Bits';
import { T } from '../lib/tokens';

const S = 'b05_extract';
const Z = 2.7;

/** Two real crops of section 2 for one record: code_info (top) and Extracted identifiers (bottom). */
export const RecordPanels: React.FC<{
  id: string;
  label: string;
  from: number;
  to: number;
  field?: 'ci' | 'pd';
  term: string;
  termAt: number;
  row: 'udi' | 'catalog';
  rowAt: number;
  tone?: string;
}> = ({ id, label, from, to, field = 'ci', term, termAt, row, rowAt, tone = T.accent }) => {
  const f = useCurrentFrame();
  const c = crop(`sec2_${id}`);
  const fb = c.sub[field];
  const ids = c.sub.ids;
  const lot = c.sub.lot;
  const out = { x: ids.x - 4, y: ids.y - 4, w: ids.w + 8, h: lot.y + lot.h - ids.y + 10 };
  const fieldRegion = { x: fb.x - 4, y: fb.y - 1, w: fb.w + 8, h: fb.h + 5 };
  const pw = fieldRegion.w * Z;
  const x = (1920 - pw) / 2;
  const topY = 112;
  const outY = topY + fieldRegion.h * Z + 34;
  const op = win(f, from, to);
  if (op <= 0) return null;
  const marks = c.marks?.[term] || [];
  const rb = c.sub[row];
  const rowBox = { x: rb.x, y: rb.y, w: row === 'udi' ? 300 : 230, h: Math.min(rb.h, 24) };
  return (
    <AbsoluteFill style={{ opacity: op }}>
      <Label at={from} x={x} y={52} size={32} color={T.ink}>{label}</Label>
      <Panel src={`textures/sec2_${id}.png`} tex={c} region={fieldRegion} zoom={Z} x={x} y={topY}>
        {marks.map((m, i) => (
          <Ring key={i} box={m} at={termAt} pad={1.5} color={tone} />
        ))}
      </Panel>
      <Panel src={`textures/sec2_${id}.png`} tex={c} region={out} zoom={Z} x={x} y={outY}>
        <Ring box={rowBox} at={rowAt} pad={2} color={tone} />
      </Panel>
    </AbsoluteFill>
  );
};

const KEYS: { n: string; key: string; note?: string; warn?: boolean }[] = [
  { n: '1', key: 'udi_di_exact' },
  { n: '2', key: 'catalog_or_model_exact' },
  { n: '3', key: 'product_code_and_firm', note: 'weak: review needed, never auto-routed', warn: true },
];

// 77.2-101.2 s: the same extractor in the page, four real openFDA records,
// the "UDI-DI: None" counter-case, then the fixed key order.
export const SceneExtract: React.FC = () => {
  const f = useCurrentFrame();
  const c = crop('sec2_Z-2698-2026');
  const r1 = segAt(S, 1);
  const r2 = segAt(S, 2);
  const r3 = segAt(S, 3);
  const r4 = segAt(S, 4);
  const ladder = segAt(S, 5);
  const keyAt = [wordAt(S, 5, 6), wordAt(S, 5, 9), wordAt(S, 6, 1)];
  return (
    <AbsoluteFill style={{ background: T.bg }}>
      <div style={{ opacity: win(f, -10, r1 + 4) }}>
        <Panel src="textures/sec2_Z-2698-2026.png" tex={c} region={{ x: 0, y: 0, w: c.w, h: 200 }} zoom={2.6} x={(1920 - c.w * 2.6) / 2} y={150} />
      </div>
      <RecordPanels id="Z-2698-2026" label="Z-2698-2026 · real openFDA code_info" from={r1 - 4} to={r2 + 4} term="UDI-DI/GTIN:" termAt={r1 + 6} row="udi" rowAt={r1 + 30} />
      <RecordPanels id="Z-1411-2025" label="Z-1411-2025 · real openFDA code_info" from={r2 - 4} to={r3 + 4} term="UID/DI" termAt={wordAt(S, 2, 2)} row="udi" rowAt={wordAt(S, 2, 2) + 20} />
      <RecordPanels id="Z-0135-2026" label="Z-0135-2026 · real openFDA code_info" from={r3 - 4} to={r4 + 4} term="+B962CRX1200" termAt={wordAt(S, 3, 1)} row="udi" rowAt={wordAt(S, 3, 1) + 20} />
      <RecordPanels id="Z-0811-2026" label="Z-0811-2026 · counter-case" from={r4 - 4} to={ladder + 4} term="UDI-DI: None;" termAt={wordAt(S, 4, 3)} row="udi" rowAt={wordAt(S, 4, 6)} />
      <AbsoluteFill style={{ opacity: win(f, ladder - 4, 100000) }}>
        <div style={{ position: 'absolute', left: 0, width: 1920, top: 96, textAlign: 'center', fontFamily: T.font, fontSize: 60, fontWeight: 750, color: T.ink }}>Fixed match-key order</div>
        {KEYS.map((k, i) => {
          const t = rise(f, keyAt[i], 12);
          return (
            <div key={k.key} style={{ position: 'absolute', left: 250, top: 250 + i * 190, display: 'flex', alignItems: 'center', gap: 36, opacity: t, transform: `translateX(${(1 - t) * -24}px)` }}>
              <div style={{ width: 96, height: 96, borderRadius: 48, background: k.warn ? T.warnbg : T.accent, color: k.warn ? T.warn : '#fff', border: k.warn ? `3px solid ${T.warn}` : undefined, fontFamily: T.font, fontWeight: 800, fontSize: 56, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{k.n}</div>
              <div>
                <div style={{ fontFamily: T.mono, fontSize: 64, fontWeight: 700, color: k.warn ? T.warn : T.ink }}>{k.key}</div>
                {k.note ? <div style={{ fontFamily: T.font, fontSize: 42, fontWeight: 600, color: T.warn, marginTop: 4 }}>{k.note}</div> : null}
              </div>
            </div>
          );
        })}
        <div style={{ position: 'absolute', left: 250, top: 830, fontFamily: T.mono, fontSize: 30, color: T.muted, opacity: rise(f, keyAt[2] + 10) }}>
          src/match.js · order shown by rovo:agent explain-recall-match (&quot;Key rank 1 of 3&quot;)
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
