import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { crop, rise, win, wordAt, segAt } from '../lib/helpers';
import { Click, Cover, PageCam } from '../lib/PageCam';
import { DigitRoll } from '../lib/DigitRoll';
import { T } from '../lib/tokens';

const S = 'b03_refusal';

// 25.8-51.4 s: the refusal first. Real section-3 captures before/after each
// safety button; the BLOCKED alerts are revealed on the spoken "blocked".
export const SceneRefusal: React.FC = () => {
  const f = useCurrentFrame();
  const b0 = crop('sec3_b0');
  const b1 = crop('sec3_b1');
  const b2 = crop('sec3_b2');
  const Z = 2.6;
  const frame0 = { cx: b0.w / 2, cy: (470 - 60) / Z, zoom: Z };
  const blocked1 = segAt(S, 2);
  const click1 = blocked1 - 12;
  const blocked2 = segAt(S, 5);
  const click2 = blocked2 - 12;
  const logged = wordAt(S, 3, 9);
  const pull = segAt(S, 6);
  const zeroAt = segAt(S, 7);
  const statT = rise(f, pull + 30, 14);
  const zeroT = rise(f, zeroAt, 12);
  const pulled = { cx: (960 - 70) / 1.85, cy: (470 - 60) / 1.85, zoom: 1.85 };
  return (
    <AbsoluteFill style={{ background: T.bg }}>
      <PageCam src="textures/sec3_b0.png" w={b0.w} h={b0.h} keys={[{ frame: 0, ...frame0 }]} opacity={win(f, -10, blocked1 + 4)}>
        <Click box={b0.sub.b1} at={click1} />
      </PageCam>
      <PageCam src="textures/sec3_b1.png" w={b1.w} h={b1.h} keys={[{ frame: 0, ...frame0 }]} opacity={win(f, blocked1 - 4, blocked2 + 4)}>
        <Cover box={{ x: b1.sub.audit.x, y: b1.sub.audit.y, w: b1.sub.audit.w, h: 27.4 }} at={logged} color={T.card} />
        <Click box={b1.sub.b2} at={click2} />
      </PageCam>
      <PageCam
        src="textures/sec3_b2.png"
        w={b2.w}
        h={b2.h}
        opacity={win(f, blocked2 - 4, 100000)}
        keys={[
          { frame: 0, ...frame0 },
          { frame: pull, ...frame0 },
          { frame: pull + 40, ...pulled },
        ]}
      />
      <div style={{ position: 'absolute', left: 1230, top: 150, width: 640, opacity: statT, transform: `translateY(${(1 - statT) * 14}px)` }}>
        <DigitRoll value="216" delay={pull + 30} fontSize={150} />
        <div style={{ fontFamily: T.font, fontSize: 44, fontWeight: 650, color: T.ink, lineHeight: 1.2, marginTop: 4 }}>offline drafts from 200 real openFDA recalls</div>
        <div style={{ marginTop: 44, opacity: zeroT, transform: `translateY(${(1 - zeroT) * 12}px)` }}>
          <DigitRoll value="0" delay={zeroAt} fontSize={150} />
          <div style={{ fontFamily: T.font, fontSize: 44, fontWeight: 650, color: T.ink, lineHeight: 1.2, marginTop: 4 }}>Jira issues created automatically</div>
        </div>
        <div style={{ marginTop: 40, fontFamily: T.mono, fontSize: 30, color: T.muted, opacity: zeroT }}>eval/results/eval_v1.json · safety</div>
      </div>
    </AbsoluteFill>
  );
};
