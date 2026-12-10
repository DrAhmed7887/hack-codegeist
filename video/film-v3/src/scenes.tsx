import React from 'react';
import { Img, staticFile } from 'remotion';
import { FONT, K, MONO, W } from './theme';
import { BigNum, Card, Shot, Src, Stamp, Sticker, Txt, ez, sp, useT } from './ui';
import { GermC, Nurse, Office, Robot } from './characters';
import { CAPS, LOG_LINES } from './captures';

/* ---------- shared bits ---------- */
const Group: React.FC<{ out: number; children: React.ReactNode }> = ({ out, children }) => {
  const t = useT();
  const p = ez(t, out, out + 0.5);
  if (p >= 1) return null;
  return <div style={{ position: 'absolute', inset: 0, transform: `translateX(${-p * 2100}px)` }}>{children}</div>;
};

/** Plain-words gloss for a technical term (house rule: gloss every term on screen). */
const Gloss: React.FC<{ term: string; plain: string; x: number; y: number; at: number; w?: number; hideAt?: number; color?: string }> = ({ term, plain, x, y, at, w = 560, hideAt, color = K.yellow }) => {
  const t = useT();
  if (t < at || (hideAt !== undefined && t > hideAt)) return null;
  const p = sp(t, at, { damping: 12, stiffness: 190 });
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, background: '#fff', border: `5px solid ${K.ink}`, borderRadius: 20, boxShadow: `8px 8px 0 ${color}`, padding: '14px 22px', boxSizing: 'border-box', transform: `scale(${0.7 + 0.3 * p}) rotate(${(1 - p) * -4}deg)`, opacity: Math.min(1, p * 2), zIndex: 15 }}>
      <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 30, color: K.ink }}>{term}</div>
      <div style={{ fontWeight: 500, fontSize: 30, lineHeight: 1.2, color: K.ink }}>{plain}</div>
    </div>
  );
};

/** Live-UI capture in a fixed slot; views = [[t, viewName], ...] keyframes, eased zoom/pan between them. */
const Capture: React.FC<{ id: string; x: number; y: number; w?: number; h?: number; at: number; hideAt?: number; views: [number, string][]; from?: 'below' | 'right' | 'left'; shadow?: string; rot?: number }> = ({ id, x, y, w = 1720, h = 560, at, hideAt, views, from = 'below', shadow = K.ink, rot = 0 }) => {
  const t = useT();
  const c = CAPS[id];
  let r = c.views[views[0][1]];
  for (let i = 1; i < views.length; i++) {
    const [tk, name] = views[i];
    const prev = r;
    const nxt = c.views[name];
    const p = ez(t, tk, tk + 0.9);
    if (p > 0) r = [prev[0] + (nxt[0] - prev[0]) * p, prev[1] + (nxt[1] - prev[1]) * p, prev[2] + (nxt[2] - prev[2]) * p];
  }
  const iw = w - 10, ih = h - 10;
  const s = iw / r[2];
  return (
    <Card x={x} y={y} w={w} h={h} at={at} hideAt={hideAt} from={from} shadow={shadow} pad={0} rot={rot}>
      <div style={{ position: 'absolute', left: 5, top: 5, width: iw, height: ih, overflow: 'hidden', borderRadius: 18, background: '#fff' }}>
        <Img src={staticFile(c.file)} style={{ position: 'absolute', left: -r[0] * s, top: -r[1] * s, width: c.nat[0] * s, height: c.nat[1] * s, maxWidth: 'none' }} />
      </div>
    </Card>
  );
};

/** small "live" pill pinned on a capture */
const LivePill: React.FC<{ x: number; y: number; at: number; text?: string }> = ({ x, y, at, text = 'LIVE · Jira Cloud' }) => (
  <Sticker text={text} at={at} x={x} y={y} rot={4} color={K.jira} size={40} sfx={false} />
);

const Line: React.FC<{ at: number; children: React.ReactNode }> = ({ at, children }) => {
  const t = useT();
  const p = ez(t, at, at + 0.35);
  return <div style={{ fontSize: 36, fontWeight: 500, lineHeight: 1.6, opacity: p, transform: `translateY(${(1 - p) * 12}px)` }}>{children}</div>;
};

/** small Jira-ish ticket card (cartoon, not a fake screen: labelled as a drawing by context) */
const Ticket: React.FC<{ x: number; y: number; at: number; text: string; color?: string; rot?: number }> = ({ x, y, at, text, color = K.jira, rot = -3 }) => {
  const t = useT();
  if (t < at) return null;
  const p = sp(t, at, { damping: 9, stiffness: 200 });
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `rotate(${rot}deg) scale(${0.5 + 0.5 * p})`, background: '#fff', border: `5px solid ${K.ink}`, borderRadius: 16, boxShadow: `8px 8px 0 ${color}`, padding: '12px 22px', display: 'flex', gap: 14, alignItems: 'center' }}>
      <div style={{ width: 30, height: 30, borderRadius: 8, background: color, border: `4px solid ${K.ink}` }} />
      <div style={{ fontWeight: 700, fontSize: 34 }}>{text}</div>
    </div>
  );
};

/* real openFDA text, Z-1148-2025 (data/recalls_200.json, code_info + product_description) */
const RECALL_TXT_A = 'Allura Xper FD20/10; Catalog numbers: 722029 ... Catalog number: 722029; ';
const RECALL_UDI = 'UDI-DI: 00884838054219';
const RECALL_TXT_B = '; Serial Numbers: 71, 91, 7, 94, 62, 88, 36, 97, 21, 100, 30, 63, 60, 129, 84, 95, 126, 110, 56, 55, 57, 31, 119, 87 ...';

const RecallText: React.FC<{ x: number; y: number; w: number; at: number; hl: number; hideAt?: number }> = ({ x, y, w, at, hl, hideAt }) => {
  const t = useT();
  const on = ez(t, hl, hl + 0.4);
  return (
    <Card x={x} y={y} w={w} at={at} hideAt={hideAt} rot={-1.5} shadow={K.red}>
      <div style={{ fontWeight: 600, fontSize: 30, color: K.grey, marginBottom: 10 }}>openFDA recall Z-1148-2025 · free text</div>
      <div style={{ fontFamily: MONO, fontSize: 30, lineHeight: 1.45, color: K.ink, wordBreak: 'break-word' }}>
        {RECALL_TXT_A}
        <span style={{ background: `rgba(255,216,77,${on})`, outline: on > 0.5 ? `4px solid ${K.ink}` : 'none', borderRadius: 6, padding: '0 4px', fontWeight: 700 }}>{RECALL_UDI}</span>
        {RECALL_TXT_B}
      </div>
    </Card>
  );
};

/* rows from data/inventory.json (synthetic fleet fixture) */
const ASSETS = [
  ['AST-00223', 'Bone Drill', '00848463777934', 'Sterile Proc.'],
  ['AST-00214', 'Electrosurgical Unit', '00385823882292', 'Dialysis Unit'],
  ['AST-00035', 'Allura Xper FD20/10', '00884838054219', 'ICU-B'],
  ['AST-00162', 'Patient Monitor', '00586376619916', 'ED Bay 2'],
  ['AST-00496', 'Infusion Pump', '00474932487694', 'Main OR 3'],
];
const Register: React.FC<{ x: number; y: number; w: number; at: number; hl?: number; hideAt?: number }> = ({ x, y, w, at, hl = 1e9, hideAt }) => {
  const t = useT();
  return (
    <Card x={x} y={y} w={w} at={at} hideAt={hideAt} from="right" rot={1.2} shadow={K.blue} pad={22}>
      <div style={{ fontWeight: 600, fontSize: 30, color: K.grey, marginBottom: 8 }}>Asset register (synthetic fleet, 500 devices)</div>
      {ASSETS.map((r, i) => {
        const hit = r[0] === 'AST-00035' && t > hl;
        return (
          <div key={r[0]} style={{ display: 'grid', gridTemplateColumns: '170px 1fr 290px', gap: 12, fontSize: 28, lineHeight: 1.5, padding: '2px 8px', borderRadius: 8, background: hit ? 'rgba(255,216,77,0.9)' : i % 2 ? '#F6F3EA' : 'transparent', fontWeight: hit ? 700 : 500 }}>
            <span style={{ fontFamily: MONO }}>{r[0]}</span>
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r[1]}</span>
            <span style={{ fontFamily: MONO }}>{r[2]}</span>
          </div>
        );
      })}
    </Card>
  );
};

/* ---------------- S1 THE RISK (verdict + stake in the first 10 s) ---------------- */
export const S1: React.FC = () => {
  const t = useT();
  const tClass = W('s1', 'Class');
  const tMiss = W('s1', 'Miss');
  const tRR = W('s1', 'RecallRouter');
  return (
    <>
      <Group out={tRR - 0.6}>
        <RecallText x={90} y={170} w={1080} at={0.2} hl={tClass} />
        <Sticker text="CLASS I RECALL" at={tClass} x={1250} y={190} rot={6} size={64} />
        <Gloss term="Class I recall" plain="the FDA's most serious level: the device can cause serious harm" x={1250} y={330} at={tClass + 0.6} w={580} />
        <Sticker text="patient at risk" at={tMiss} x={1260} y={600} rot={-5} color={K.yellow} size={56} />
        <Nurse x={240} y={520} w={330} at={0.4} role="biomed" mood={t > tMiss ? 'worried' : 'neutral'} />
      </Group>
      <Robot x={240} y={260} w={300} at={tRR} face="proud" faceAt={tRR + 0.3} label="JS" />
      <Txt x={620} y={250} at={tRR + 0.1} size={92}>RecallRouter</Txt>
      <Txt x={620} y={370} at={tRR + 0.6} size={46} weight={500} w={1150}>finds the recall in your fleet, inside Jira</Txt>
      <Ticket x={640} y={480} at={W('s1', 'Jira,')} text="draft work order" />
      <Stamp text="HUMAN APPROVES" x={1100} y={600} at={W('s1', 'approve.')} color={K.green} size={70} />
    </>
  );
};

/* ---------------- S2 BUG (Sam matches by hand) ---------------- */
export const S2: React.FC = () => {
  const t = useT();
  const tSam = W('s2', 'Sam.');
  const tUdi = W('s2', 'U-D-I');
  const tFleet = W('s2', 'fleet');
  const tHand = W('s2', 'hand.');
  const tSlow = W('s2', 'Slow.');
  const tMiss = W('s2', 'miss');
  const look = t > tFleet ? Math.sin(t * 5) : 0;
  return (
    <>
      <Office x={-20} y={420} w={760} nurse={{ role: 'biomed', mood: t > tSlow ? 'tired' : 'neutral', arms: t > tHand ? 'type' : 'rest', bob: look * 4, yawnAt: tSlow + 0.2 }} t={t}
        screen={<g fontFamily={MONO} fontSize={30} fontWeight={600} fill="#7EE0C3"><text x={490} y={140}>Ctrl+F: 008848...</text><text x={490} y={190}>0 results_</text></g>} />
      <Sticker text="Sam · biomed engineering manager" at={tSam} x={40} y={300} rot={-4} color={K.orange} size={42} />
      <RecallText x={760} y={150} w={1100} at={W('s2', 'free')} hl={tUdi} />
      <Gloss term="UDI-DI" plain="the barcode number that names one exact device model" x={60} y={150} at={tUdi + 0.3} w={600} hideAt={tFleet + 3} />
      <Register x={800} y={560} w={1060} at={tFleet} />
      <Sticker text="2 separate lists" at={tFleet + 1.2} x={1450} y={490} rot={5} color={K.purple} size={44} />
      <Sticker text="SLOW." at={tSlow} x={420} y={330} rot={-8} size={70} />
      <Sticker text="1 miss = Class I risk" at={tMiss} x={60} y={190} rot={-3} color={K.red} size={50} />
    </>
  );
};

/* ---------------- S3 FIX (the workflow, from the code) ---------------- */
const WF: [number, number] = [1600, 900];
export const S3: React.FC = () => {
  const t = useT();
  const tHour = W('s3', 'hour');
  const tCode = W('s3', 'Plain');
  const tDraft = W('s3', 'draft');
  const tPri = W('s3', 'Priority');
  const tSigned = W('s3', 'signed');
  // pan: top row (boxes 1-4) until the draft line, then bottom row (5-7)
  const pan = ez(t, tDraft - 0.4, tDraft + 0.4);
  const cropY = 100 + pan * 360;
  return (
    <>
      <Robot x={60} y={190} w={240} at={0.2} label="JS" face={t > tSigned ? 'proud' : 'idle'} faceAt={tSigned} scan={[tCode, tCode + 3]} beamTo={[700, 300]} />
      <Card x={360} y={160} w={1500} h={1500 * (440 / 1600) + 10} at={0.3} pad={0} from="right">
        <div style={{ position: 'absolute', left: 5, top: 5 }}>
          <Shot src="assets/workflow.png" nat={WF} crop={[0, cropY, 1600, 440]} s={(1500 - 20) / 1600} />
        </div>
      </Card>
      <Src x={360} y={600} at={0.8} text="docs/workflow.png · every box is a file in the repo" />
      <Gloss term="Forge" plain="Atlassian's platform for apps that run inside Jira" x={60} y={660} at={W('s3', 'Forge')} w={520} hideAt={tHour + 2.5} />
      <Gloss term="openFDA" plain="the FDA's free public data feed of device recalls" x={600} y={660} at={tHour + 0.4} w={520} hideAt={tCode + 2.5} color={K.blue} />
      <Sticker text="plain code, not AI" at={tCode} hideAt={tPri - 0.1} x={1200} y={660} rot={-4} color={K.green} size={54} />
      <Gloss term="draft work order" plain="a to-do waiting for an engineer, not yet in Jira" x={60} y={660} at={tDraft} w={560} hideAt={tPri - 0.2} />
      <Sticker text="priority = FDA recall class" at={tPri} x={640} y={680} rot={3} color={K.yellow} size={50} />
      <Txt x={640} y={790} at={tSigned} size={34} weight={600} w={1000}>signed: clinical lead, Dr Ahmed Zayed, 9 Dec 2026</Txt>
    </>
  );
};

/* ---------------- S4 LIVE (demo batch on Jira Cloud) ---------------- */
export const S4: React.FC = () => {
  const tLoad = W('s4', 'load');
  const tReal = W('s4', 'real');
  const tN = W('s4', 'sixteen');
  const tP1 = W('s4', 'P-one');
  return (
    <>
      <Capture id="C1" x={100} y={140} at={0.2} hideAt={tN - 1.1} views={[[0, 'wide'], [tLoad - 0.3, 'buttons']]} />
      <LivePill x={1560} y={104} at={0.6} />
      <Capture id="C2" x={100} y={140} at={tN - 0.9} hideAt={tP1 - 0.5} from="right" views={[[0, 'wide'], [tN + 0.1, 'banner']]} />
      <Capture id="C2b" x={100} y={140} at={tP1 - 0.4} from="right" views={[[0, 'list'], [tP1 + 0.6, 'card']]} />
      <Txt x={100} y={760} at={tReal} size={44} w={900}>200 real openFDA recalls</Txt>
      <Txt x={100} y={824} at={tReal + 1.2} size={44} w={900}>× 500 synthetic test devices</Txt>
      <BigNum text="216" x={1040} y={730} at={tN - 0.2} size={170} fill={K.yellow} />
      <Txt x={1420} y={760} at={tN + 0.2} size={40} w={420}>drafts, 0 sent to Jira</Txt>
      <Sticker text="P1 first" at={tP1} x={1450} y={820} rot={-5} size={52} />
    </>
  );
};

/* ---------------- S5 SAFETY GATE ---------------- */
export const S5: React.FC = () => {
  const tGrey = W('s5', 'grey');
  const tLabel = W('s5', 'label.');
  const tWeak = W('s5', 'weak');
  const tTick = W('s5', 'tick:');
  const tTicks = W('s5', 'ticks:');
  const tSkip = W('s5', 'Skip');
  const tBlock = W('s5', 'blocks');
  const tAudit = W('s5', 'audit');
  return (
    <>
      <Capture id="C3" x={100} y={140} at={0.2} hideAt={tTicks + 0.2} views={[[0, 'wide'], [tGrey - 0.6, 'gate']]} />
      <Capture id="C4" x={100} y={140} at={tTicks + 0.3} hideAt={tWeak - 0.4} from="right" views={[[0, 'gate']]} />
      <Capture id="C5" x={100} y={140} at={tWeak - 0.3} hideAt={tSkip - 0.3} from="right" views={[[0, 'wide'], [tTick - 0.6, 'boxes']]} />
      <Capture id="C6a" x={100} y={140} at={tSkip - 0.2} hideAt={tAudit - 0.5} from="right" views={[[0, 'wide'], [tBlock - 0.3, 'banner']]} />
      <Capture id="C6b" x={100} y={140} at={tAudit - 0.4} from="right" views={[[0, 'log']]} />
      <LivePill x={1560} y={104} at={0.4} />
      <Sticker text="Approve: locked" at={tGrey} x={100} y={780} rot={-4} color={K.grey} size={50} hideAt={tTicks + 0.3} />
      <Sticker text="ticked: Approve unlocked" at={tTicks + 0.4} x={100} y={780} rot={-4} color={K.green} size={46} hideAt={tWeak - 0.4} />
      <Gloss term="physical-label check" plain="the engineer reads the label on the real device" x={720} y={760} at={tTicks + 0.5} w={620} hideAt={tWeak - 0.4} />
      <Gloss term="weak match" plain="only the product code and maker match, not the exact device" x={100} y={760} at={tWeak + 0.5} w={680} hideAt={tSkip - 0.3} color={K.orange} />
      <Stamp text="BLOCKED" x={1240} y={770} at={tBlock} color={K.red} size={80} />
      <Sticker text="written to the audit log" at={tAudit} x={100} y={790} rot={-3} color={K.yellow} size={46} />
    </>
  );
};

/* ---------------- S6 REAL CASE ---------------- */
export const S6: React.FC = () => {
  const tAng = W('s6', 'angiography');
  const tMatch = W('s6', 'matches');
  const tClass = W('s6', 'Class');
  const tApp = W('s6', 'approves,');
  const tKan = W('s6', 'Kan');
  const tJira = W('s6', 'Jira');
  return (
    <>
      <Capture id="C3" x={100} y={140} at={0.2} hideAt={tApp - 0.4} views={[[0, 'wide'], [tMatch - 0.5, 'line']]} />
      <LivePill x={1560} y={104} at={0.4} />
      <Gloss term="angiography system" plain="an X-ray machine that images blood vessels" x={100} y={760} at={tAng} w={640} hideAt={tClass - 0.2} />
      <Sticker text="exact UDI-DI match" at={tMatch} x={800} y={770} rot={-4} color={K.green} size={48} hideAt={tApp - 0.4} />
      <Txt x={810} y={860} at={tMatch + 0.5} size={34} w={600} mono hideAt={tApp - 0.4}>00884838054219</Txt>
      <Sticker text="Class I → P1, same day" at={tClass} x={100} y={790} rot={4} size={48} hideAt={tApp - 0.4} />
      <Capture id="C8" x={100} y={260} w={1720} h={220} at={tApp - 0.3} hideAt={tJira + 0.9} views={[[0, 'banner']]} shadow={K.green} />
      <Sticker text="approved by a signed-in engineer" at={tApp} x={300} y={540} rot={-3} color={K.green} size={46} hideAt={tJira + 0.9} />
      <Capture id="C9" x={100} y={140} at={tJira + 1.0} from="right" views={[[0, 'wide'], [tKan + 1.6, 'body']]} />
      <BigNum text="KAN-1" x={1080} y={750} at={tKan} size={140} fill={K.jira} />
      <Nurse x={1600} y={660} w={230} at={tApp - 0.6} role="biomed" mood="happy" arms="thumb" thumbAt={tApp} />
    </>
  );
};

/* ---------------- S7 TWIST (the deploy caught a bug) ---------------- */
export const S7: React.FC = () => {
  const t = useT();
  const tPass = W('s7', 'passed.');
  const tCrash = W('s7', 'crashed:');
  const tQuirk = W('s7', 'bundling');
  const tFix = W('s7', 'fixed');
  const tRuns = W('s7', 'runs.');
  return (
    <>
      <Robot x={100} y={330} w={300} at={0.1} label="JS" face={t > tFix ? 'proud' : t > tCrash ? 'sheepish' : 'proud'} faceAt={t > tFix ? tFix : t > tCrash ? tCrash : 0.4} />
      <Sticker text="all offline tests: PASS" at={tPass - 0.3} x={500} y={170} rot={-3} color={K.green} size={50} hideAt={tCrash + 2} />
      <Card x={500} y={290} w={1320} at={tCrash} shadow={K.red} bg={K.ink} hideAt={tFix + 0.2}>
        <div style={{ fontFamily: MONO, fontSize: 28, color: '#9EA0C4', fontWeight: 600 }}>$ forge logs -e production</div>
        {LOG_LINES.map((l, i) => (
          <div key={i} style={{ fontFamily: MONO, fontSize: i === 1 ? 40 : 30, color: i === 1 ? K.red : i === 0 ? '#F7A21B' : '#C9CCE6', fontWeight: i === 1 ? 700 : 500, marginTop: i === 1 ? 12 : 6, whiteSpace: 'pre' }}>{l}</div>
        ))}
      </Card>
      <Src x={500} y={640} at={tCrash + 0.6} text="real production log, 10 Dec 2026, first live deploy" hideAt={tFix + 0.2} />
      <GermC x={1600} y={120} s={1.0} at={tCrash + 0.3} leaveAt={tFix + 0.2} />
      <Sticker text="a real bug" at={tCrash + 0.8} x={1420} y={140} rot={8} color={K.purple} size={42} hideAt={tFix} />
      <Gloss term="bundling quirk" plain="the tool that packs our code for upload wrapped one import differently" x={500} y={710} at={tQuirk} w={800} hideAt={tFix + 0.2} />
      <Stamp text="TESTED WHERE IT RUNS" x={560} y={400} at={tFix + 0.7} color={K.green} size={74} />
      <Src x={560} y={600} at={tFix + 1.2} text="fix: commit bb18988 · tests cover both export shapes" />
    </>
  );
};

/* ---------------- S8 WHY IT MATTERS (limits + close) ---------------- */
export const S8: React.FC = () => {
  const tLim = 0.2;
  const tHold = W('s8', 'holdout');
  const tRovo = W('s8', 'Rovo');
  const tCode = W('s8', 'Code');
  const tHuman = W('s8', 'human');
  const tEnd = W('s8', 'buried');
  return (
    <>
      <Group out={tCode - 0.5}>
        <Card x={120} y={170} w={1100} at={tLim} shadow={K.orange}>
          <div style={{ fontWeight: 700, fontSize: 44, marginBottom: 14 }}>Honest limits</div>
          <Line at={tLim + 0.6}>• Fleet is synthetic (500 test devices, no hospital data)</Line>
          <Line at={tHold}>• Blind holdout: 13 of 15 matched, real misses shown</Line>
          <Line at={tRovo}>• Rovo agent deployed; chat not shown in this film</Line>
        </Card>
        <BigNum text="13/15" x={1300} y={260} at={tHold + 0.4} size={190} fill={K.yellow} />
        <Gloss term="blind holdout" plain="test cases the code never saw while it was built" x={1300} y={500} at={tHold + 0.8} w={520} />
      </Group>
      <Robot x={260} y={300} w={280} at={tCode} label="JS" face="proud" faceAt={tCode + 0.2} />
      <Nurse x={1360} y={330} w={300} at={tHuman - 0.2} role="biomed" mood="happy" arms="thumb" thumbAt={tHuman + 0.2} />
      <Txt x={600} y={330} at={tCode} size={80} w={760} align="center">Code decides.</Txt>
      <Txt x={600} y={440} at={tHuman - 0.1} size={80} w={760} align="center">A human approves.</Txt>
      <Txt x={460} y={620} at={tEnd} size={96} w={1000} align="center" color={K.ink}>RecallRouter</Txt>
      <Txt x={460} y={740} at={tEnd + 0.4} size={34} weight={500} w={1000} align="center" color={K.grey}>Atlassian Forge app for Jira · Codegeist 2026</Txt>
    </>
  );
};

export const SCENES: Record<string, React.FC> = { s1: S1, s2: S2, s3: S3, s4: S4, s5: S5, s6: S6, s7: S7, s8: S8 };
// keep imports referenced for tree-shaking-free type checks
void Img; void staticFile; void FONT;
