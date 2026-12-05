import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { crop, segAt, win, wordAt } from '../lib/helpers';
import { Click, Cover, PageCam, Panel, Ring } from '../lib/PageCam';
import { Badge } from '../lib/Bits';
import { T } from '../lib/tokens';

const S = 'b06_approve';

// 101.2-117.0 s: a named human unlocks Jira; the Jira REST v3 request with the
// ADF evidence body; offline-harness disclosure badge.
export const SceneApprove: React.FC = () => {
  const f = useCurrentFrame();
  const a = crop('approve_typed');
  const jt = crop('jira_top');
  const ja = crop('jira_adf');
  const typeAt = wordAt(S, 1, 2); // "enters"
  const clickAt = wordAt(S, 1, 6) + 2; // "approves."
  const jiraAt = segAt(S, 2);
  const adfAt = segAt(S, 3);
  const inp = a.sub.approver;
  const Zp = 2.4;
  return (
    <AbsoluteFill style={{ background: T.bg }}>
      <PageCam src="textures/approve_typed.png" w={a.w} h={a.h} opacity={win(f, -10, jiraAt + 4)} keys={[{ frame: 0, cx: a.w / 2, cy: 372, zoom: 2.8 }]}>
        <Cover box={{ x: inp.x + 3, y: inp.y + 3, w: inp.w - 6, h: inp.h - 6 }} at={typeAt} wipe={34} color={T.card} />
        <Ring box={{ x: inp.x, y: inp.y, w: inp.w, h: inp.h }} at={typeAt - 2} pad={2} until={clickAt - 4} />
        <Click box={a.sub.approve} at={clickAt} />
      </PageCam>
      <PageCam src="textures/jira_top.png" w={jt.w} h={jt.h} opacity={win(f, jiraAt - 4, adfAt, 4)} keys={[{ frame: 0, cx: jt.w / 2, cy: 171, zoom: 2.6 }]} />
      <div style={{ opacity: win(f, adfAt - 1, 100000, 5) }}>
        <Panel src="textures/jira_adf.png" tex={ja} region={{ x: 0, y: 0, w: ja.w, h: 300 }} zoom={Zp} x={(1920 - ja.w * Zp) / 2} y={124}>
          <Ring box={{ x: 38, y: 29, w: 125, h: 40 }} at={wordAt(S, 3, 2)} pad={2} color="#93c5fd" />
        </Panel>
      </div>
      <Badge at={wordAt(S, 4, 3)} x={0} y={36} center size={38}>
        Offline harness · live Forge deploy pending
      </Badge>
    </AbsoluteFill>
  );
};
