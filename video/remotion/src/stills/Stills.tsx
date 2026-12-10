import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { T } from '../lib/tokens';

// Devpost thumbnail + gallery stills (FEAT-004). Every pixel of UI comes from the
// real web/demo.html captures in public/textures (scripts/capture.mjs, 4x element
// crops). Compositions are laid out at 1200x800 CSS px and rendered with --scale=2
// for the 2400x1600 files, so every texture is drawn at or below its native size.

type Tex = { src: string; w: number; h: number };
// native pixel sizes of the 4x crops (sips -g pixelWidth -g pixelHeight)
const TX = {
  blocked1: { src: 'textures/blocked1.png', w: 2244, h: 372 },
  blocked2: { src: 'textures/blocked2.png', w: 2244, h: 468 },
  audit: { src: 'textures/audit_b2.png', w: 2244, h: 416 },
  queue: { src: 'textures/queue.png', w: 2032, h: 1444 },
  detailRovo: { src: 'textures/detail_rovo.png', w: 2032, h: 4564 },
  rovo: { src: 'textures/rovo.png', w: 2032, h: 2548 },
  sec2: { src: 'textures/sec2_Z-2698-2026.png', w: 2372, h: 3604 },
  out: { src: 'textures/out_Z-2698-2026.png', w: 2244, h: 1044 },
  jiraTop: { src: 'textures/jira_top.png', w: 2032, h: 1656 },
  jiraAdf: { src: 'textures/jira_adf.png', w: 1920, h: 1284 },
} satisfies Record<string, Tex>;

const SHADOW = '0 10px 30px rgba(15,23,42,0.14)';

/**
 * Shows texture rows [y0, y1) (texture px) scaled to `width` CSS px. `pad` adds a
 * white card margin for crops of borderless elements (lists, detail panes).
 */
const Crop: React.FC<{ t: Tex; x: number; y: number; width: number; y0?: number; y1?: number; radius?: number; pad?: number }> = ({ t, x, y, width, y0 = 0, y1 = t.h, radius = 10, pad = 0 }) => {
  const iw = width - 2 * pad;
  const k = iw / t.w;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width, height: (y1 - y0) * k + 2 * pad, borderRadius: radius, boxShadow: SHADOW, background: T.card, border: pad ? `2px solid ${T.line}` : undefined, boxSizing: 'border-box', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: pad - (pad ? 2 : 0), top: pad - (pad ? 2 : 0), width: iw, height: (y1 - y0) * k, overflow: 'hidden' }}>
        <Img src={staticFile(t.src)} style={{ position: 'absolute', left: 0, top: -y0 * k, width: iw, height: t.h * k }} />
      </div>
    </div>
  );
};

const Band: React.FC<{ title: string }> = ({ title }) => (
  <div style={{ position: 'absolute', left: 0, top: 0, width: 1200, height: 84, background: T.ink, display: 'flex', alignItems: 'center', padding: '0 40px', boxSizing: 'border-box', justifyContent: 'space-between' }}>
    <div style={{ fontFamily: T.font, fontSize: 40, fontWeight: 800, color: '#fff', letterSpacing: '-0.01em' }}>{title}</div>
    <div style={{ fontFamily: T.font, fontSize: 26, fontWeight: 800, color: '#cbd5e1' }}>RecallRouter</div>
  </div>
);

const Page: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ background: T.bg, backgroundImage: 'radial-gradient(900px 600px at 50% 45%, #ffffff, rgba(255,255,255,0) 70%)' }}>{children}</AbsoluteFill>
);

/**
 * Devpost thumbnail, native 3:2. Devpost overlays the top-right corner, so the
 * region x > 820, y < 210 carries no text or evidence.
 */
export const Thumbnail: React.FC = () => (
  <Page>
    <div style={{ position: 'absolute', left: 46, top: 36, fontFamily: T.font, fontSize: 120, fontWeight: 800, color: T.ink, letterSpacing: '-0.035em', lineHeight: 1.05 }}>RecallRouter</div>
    <div style={{ position: 'absolute', left: 52, top: 226, width: 1100, fontFamily: T.font, fontSize: 36, fontWeight: 650, color: T.muted, lineHeight: 1.2 }}>
      FDA device recalls to Jira drafts. <span style={{ color: T.ink, fontWeight: 800 }}>A named engineer approves.</span>
    </div>
    <Crop t={TX.blocked1} x={48} y={306} width={1104} radius={12} />
    <div style={{ position: 'absolute', left: 48, top: 512, width: 1104, display: 'flex', gap: 24 }}>
      {[
        { v: '35/35', l: 'matching cases', scope: 'INDEPENDENT GOLD SET' },
        { v: '0', l: 'false matches', scope: 'INDEPENDENT + BLIND' },
      ].map((s) => (
        <div key={s.v} style={{ flex: 1, padding: '12px 28px 16px', background: T.card, border: `3px solid ${T.line}`, borderRadius: 12, boxShadow: SHADOW }}>
          <div style={{ display: 'inline-block', fontFamily: T.font, fontWeight: 750, fontSize: 24, letterSpacing: '0.04em', color: T.accent, background: '#e8f0fb', border: `2px solid ${T.accent}`, borderRadius: 6, padding: '1px 10px' }}>{s.scope}</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 22, marginTop: 4 }}>
            <div style={{ fontFamily: T.font, fontSize: 112, fontWeight: 800, color: T.ink, lineHeight: 1, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>{s.v}</div>
            <div style={{ fontFamily: T.font, fontSize: 40, fontWeight: 700, color: T.ink, lineHeight: 1.1 }}>{s.l}</div>
          </div>
        </div>
      ))}
    </div>
    <div style={{ position: 'absolute', left: 52, top: 750, fontFamily: T.font, fontSize: 26, fontWeight: 650, color: T.muted }}>
      Atlassian Forge app for Jira + Rovo · eval/results/eval_v1.json, holdout_v1.json
    </div>
  </Page>
);

/** Gallery 1: both safety refusals + the append-only audit log. */
export const Gallery01: React.FC = () => (
  <Page>
    <Band title="Unapproved escalations: blocked and logged" />
    <Crop t={TX.blocked1} x={40} y={108} width={1120} />
    <Crop t={TX.blocked2} x={40} y={316} width={1120} />
    <Crop t={TX.audit} x={40} y={572} width={1120} pad={10} />
  </Page>
);

/** Gallery 2: the selected queue row, its draft detail, and the Rovo explanation. */
export const Gallery02: React.FC = () => (
  <Page>
    <Band title="Deterministic Rovo explanation, Biomed checklist" />
    {/* queue rows around the selected Z-2699-2026 udi_di_exact draft */}
    <Crop t={TX.queue} x={40} y={108} width={540} y0={403} y1={1287} />
    {/* draft detail: lozenges, record, asset, identifiers, Explain button */}
    <Crop t={TX.detailRovo} x={40} y={368} width={540} y0={0} y1={1300} pad={14} />
    {/* rovo:agent action explain-recall-match output */}
    <Crop t={TX.rovo} x={620} y={108} width={540} />
  </Page>
);

/** Gallery 3: identifiers extracted from a real openFDA record + the Jira REST v3 ADF draft. */
export const Gallery03: React.FC = () => (
  <Page>
    <Band title="Identifiers extracted, Jira ADF drafted" />
    {/* section 2: record picker + openFDA code_info */}
    <Crop t={TX.sec2} x={40} y={108} width={540} y0={0} y1={1220} />
    <Crop t={TX.out} x={40} y={406} width={540} pad={14} />
    {/* POST /rest/api/3/issue request + ADF description body */}
    <Crop t={TX.jiraTop} x={620} y={108} width={540} y0={0} y1={1150} />
    <Crop t={TX.jiraAdf} x={620} y={434} width={540} y0={44} y1={1284} />
  </Page>
);
