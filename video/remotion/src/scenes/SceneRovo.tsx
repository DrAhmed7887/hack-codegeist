import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { crop, segAt, win, wordAt } from '../lib/helpers';
import { Click, Cover, PageCam, Ring } from '../lib/PageCam';
import { DigitRoll } from '../lib/DigitRoll';
import { rise } from '../lib/helpers';
import { T } from '../lib/tokens';

const S = 'b04_rovo';

// queue sorted by FDA device class, the strong udi_di_exact device-class-I draft,
// Explain with Rovo Action -> deterministic explain-recall-match + checklist
// (camera move 2 down to the checklist).
export const SceneRovo: React.FC = () => {
  const f = useCurrentFrame();
  const top = crop('sec1_top');
  const dr = crop('detail_rovo');
  const d0 = top.sub.detail;
  const toDetail = segAt(S, 2);
  const explainAt = segAt(S, 3);
  const clickAt = wordAt(S, 3, 5) - 4; // "explain recall match"
  const rovoTop = segAt(S, 4) - 20;
  const checklist = segAt(S, 5);
  const detailCam = { cx: d0.x + d0.w / 2, cy: d0.y + 110, zoom: 2.6 };
  return (
    <AbsoluteFill style={{ background: T.bg }}>
      <PageCam
        src="textures/sec1_top.png"
        w={top.w}
        h={top.h}
        opacity={win(f, -10, clickAt + 4)}
        keys={[
          { frame: 0, cx: top.sub.queue.x + top.sub.queue.w / 2, cy: top.sub.queue.y + top.sub.queue.h / 2, zoom: 2.2 },
          { frame: toDetail, cx: top.sub.queue.x + top.sub.queue.w / 2, cy: top.sub.queue.y + top.sub.queue.h / 2, zoom: 2.2 },
          { frame: toDetail + 36, ...detailCam },
          { frame: explainAt, ...detailCam },
          { frame: explainAt + 30, cx: detailCam.cx, cy: d0.y + 300, zoom: 2.6 },
        ]}
      >
        <Click box={{ ...dr.sub.explain, x: dr.sub.explain.x + d0.x, y: dr.sub.explain.y + d0.y }} at={clickAt} />
        <Ring box={top.sub.row} at={segAt(S, 1) + 4} pad={2} until={toDetail + 6} />
        <Ring box={{ ...top.sub.lozenges, w: 262 }} at={wordAt(S, 2, 5) + 12} pad={3} />
        <Ring box={{ ...top.sub.ids, w: 250 }} at={wordAt(S, 2, 7) + 4} pad={3} />
      </PageCam>
      <PageCam
        src="textures/detail_rovo.png"
        w={dr.w}
        h={dr.h}
        opacity={win(f, clickAt - 4, 100000)}
        keys={[
          { frame: 0, cx: detailCam.cx - d0.x, cy: 300, zoom: 2.6 },
          { frame: rovoTop, cx: detailCam.cx - d0.x, cy: 300, zoom: 2.6 },
          { frame: rovoTop + 30, cx: detailCam.cx - d0.x, cy: 488, zoom: 2.6 },
          { frame: checklist, cx: detailCam.cx - d0.x, cy: 488, zoom: 2.6 },
          { frame: checklist + 44, cx: detailCam.cx - d0.x + 70, cy: 786, zoom: 2.6 },
        ]}
      >
        <Click box={dr.sub.explain} at={clickAt} />
        <Cover box={{ x: -2, y: dr.sub.rovo.y - 2, w: dr.w + 4, h: dr.sub.rovo.h + 4 }} at={clickAt + 8} color={T.card} />
      </PageCam>
      <ZeroLLM at={wordAt(S, 6, 4)} />
    </AbsoluteFill>
  );
};

/** Right-column card: the "zero Forge LLM calls" claim (CLAIMS.md claim 8). */
const ZeroLLM: React.FC<{ at: number }> = ({ at }) => {
  const f = useCurrentFrame();
  const t = rise(f, at, 12);
  return (
    <div style={{ position: 'absolute', left: 1500, top: 300, width: 380, padding: '22px 26px', background: T.card, border: `3px solid ${T.line}`, borderRadius: 12, opacity: t, transform: `translateX(${(1 - t) * 20}px)`, boxShadow: '0 10px 30px rgba(15,23,42,0.12)' }}>
      <DigitRoll value="0" delay={at} fontSize={130} />
      <div style={{ fontFamily: T.font, fontSize: 42, fontWeight: 700, color: T.ink, lineHeight: 1.15 }}>Forge LLM calls</div>
      <div style={{ fontFamily: T.font, fontSize: 30, fontWeight: 550, color: T.muted, marginTop: 10, lineHeight: 1.25 }}>deterministic rovo:agent action</div>
      <div style={{ fontFamily: T.mono, fontSize: 24, color: T.muted, marginTop: 12 }}>CLAIMS.md claim 8</div>
    </div>
  );
};
