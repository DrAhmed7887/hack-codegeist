import React from 'react';
import { AbsoluteFill, Audio, Easing, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame } from 'remotion';
import { FONT, FPS, K, MONO } from './theme';

export const useT = () => useCurrentFrame() / FPS;
export const sp = (t: number, at: number, cfg: any = {}) =>
  t < at ? 0 : spring({ frame: Math.round((t - at) * FPS), fps: FPS, config: { damping: 11, stiffness: 170, mass: 0.8, ...cfg } });
export const ez = (t: number, a: number, b: number, from = 0, to = 1) =>
  interpolate(t, [a, b], [from, to], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
export const Sfx: React.FC<{ at: number; src?: string; vol?: number }> = ({ at, src = 'sfx/pop.mp3', vol = 0.5 }) => (
  <Sequence from={Math.max(0, Math.round(at * FPS))} layout="none">
    <Audio src={staticFile(src)} volume={vol} />
  </Sequence>
);

export const Stage: React.FC<{ children?: React.ReactNode; tint?: string }> = ({ children, tint }) => (
  <AbsoluteFill
    style={{
      background: tint ?? K.cream,
      backgroundImage: 'radial-gradient(circle, rgba(31,35,64,0.13) 2.4px, transparent 2.9px)',
      backgroundSize: '38px 38px',
      backgroundPosition: '19px 19px',
      fontFamily: FONT,
      color: K.ink,
    }}
  >
    {children}
  </AbsoluteFill>
);

export const Chip: React.FC<{ label: string; title: string; color?: string; sq?: boolean }> = ({ label, title, color = K.ink, sq }) => {
  const t = useT();
  const p = sp(t, 0.05, { damping: 14 });
  return (
    <div style={{ position: 'absolute', left: sq ? 40 : 56, top: sq ? 34 : 38, display: 'flex', alignItems: 'center', gap: 18, opacity: p, transform: `translateY(${(1 - p) * -20}px)` }}>
      <div style={{ background: color, color: '#fff', fontWeight: 700, fontSize: sq ? 30 : 32, letterSpacing: 1.5, padding: '8px 24px', borderRadius: 16, border: `4px solid ${K.ink}`, textTransform: 'uppercase' }}>{label}</div>
      <div style={{ fontWeight: 700, fontSize: sq ? 40 : 50, color: K.ink }}>{title}</div>
    </div>
  );
};

type StickerProps = { text: string; at: number; x: number; y: number; rot?: number; color?: string; size?: number; hideAt?: number; dark?: boolean; sfx?: boolean };
export const Sticker: React.FC<StickerProps> = ({ text, at, x, y, rot = -4, color = K.red, size = 56, hideAt, dark, sfx = true }) => {
  const t = useT();
  if (t < at || (hideAt !== undefined && t > hideAt)) return null;
  const p = sp(t, at, { damping: 8, stiffness: 230 });
  const dk = dark ?? (color === K.yellow || color === K.orange);
  return (
    <>
      {sfx && <Sfx at={at} />}
      <div
        style={{
          position: 'absolute', left: x, top: y, transform: `rotate(${rot + (1 - Math.min(p, 1)) * -14}deg) scale(${0.3 + 0.7 * p})`, transformOrigin: 'center',
          background: color, color: dk ? K.ink : '#fff', fontWeight: 700, fontSize: size, lineHeight: 1.05, padding: `${size * 0.16}px ${size * 0.4}px`,
          border: `${Math.max(5, size * 0.1)}px solid ${K.ink}`, borderRadius: size * 0.28, boxShadow: `${size * 0.14}px ${size * 0.14}px 0 ${K.ink}`, whiteSpace: 'nowrap', zIndex: 20,
        }}
      >
        {text}
      </div>
    </>
  );
};

export const Card: React.FC<{ x: number; y: number; w: number; h?: number; at: number; hideAt?: number; children?: React.ReactNode; shadow?: string; pad?: number; from?: 'below' | 'right' | 'left'; bg?: string; rot?: number }> = ({ x, y, w, h, at, hideAt, children, shadow = K.ink, pad = 28, from = 'below', bg = '#fff', rot = 0 }) => {
  const t = useT();
  if (t < at) return null;
  const p = sp(t, at, { damping: 15, stiffness: 150 });
  const out = hideAt !== undefined ? ez(t, hideAt, hideAt + 0.35) : 0;
  if (out >= 1) return null;
  const dx = from === 'right' ? (1 - p) * 500 : from === 'left' ? (1 - p) * -500 : 0;
  const dy = from === 'below' ? (1 - p) * 60 : 0;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, boxSizing: 'border-box', background: bg, border: `5px solid ${K.ink}`, borderRadius: 26, boxShadow: `12px 12px 0 ${shadow}`, padding: pad,
      opacity: Math.min(1, p * 1.6) * (1 - out), transform: `translate(${dx - out * 80}px, ${dy}px) rotate(${rot}deg) scale(${0.94 + 0.06 * Math.min(p, 1)})` }}>
      {h !== undefined ? <div style={{ position: 'absolute', left: pad, top: pad, right: pad, bottom: pad }}>{children}</div> : children}
    </div>
  );
};

export const Src: React.FC<{ x: number; y: number; at: number; text: string; hideAt?: number; w?: number; align?: 'left' | 'center' }> = ({ x, y, at, text, hideAt, w, align = 'left' }) => {
  const t = useT();
  if (t < at || (hideAt !== undefined && t > hideAt)) return null;
  return <div style={{ position: 'absolute', left: x, top: y, width: w, textAlign: align, fontSize: 28, fontWeight: 500, color: K.grey, opacity: ez(t, at, at + 0.4) }}>{text}</div>;
};

export const Txt: React.FC<{ x: number; y: number; at: number; size?: number; color?: string; weight?: number; children: React.ReactNode; hideAt?: number; w?: number; align?: 'left' | 'center' | 'right'; mono?: boolean }> = ({ x, y, at, size = 40, color = K.ink, weight = 700, children, hideAt, w, align = 'left', mono }) => {
  const t = useT();
  if (t < at || (hideAt !== undefined && t > hideAt)) return null;
  const p = ez(t, at, at + 0.35);
  return <div style={{ position: 'absolute', left: x, top: y, width: w, textAlign: align, fontSize: size, fontWeight: weight, color, fontFamily: mono ? MONO : FONT, lineHeight: 1.15, opacity: p, transform: `translateY(${(1 - p) * 16}px)` }}>{children}</div>;
};

export const BigNum: React.FC<{ text: string; x: number; y: number; at: number; size?: number; fill?: string; hideAt?: number; w?: number; align?: 'left' | 'center' | 'right' }> = ({ text, x, y, at, size = 200, fill = K.blue, hideAt, w, align = 'left' }) => {
  const t = useT();
  if (t < at || (hideAt !== undefined && t > hideAt)) return null;
  const p = sp(t, at, { damping: 10, stiffness: 200 });
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, textAlign: align, fontFamily: FONT, fontWeight: 700, fontSize: size, lineHeight: 1, color: fill, WebkitTextStroke: `${size * 0.075}px ${K.ink}`, paintOrder: 'stroke fill', filter: `drop-shadow(0 ${size * 0.04}px 0 rgba(31,35,64,0.3))`, transform: `scale(${0.6 + 0.4 * p})`, opacity: Math.min(1, p * 2), whiteSpace: 'nowrap', transformOrigin: align === 'center' ? 'center' : 'left center' }}>
      {text}
    </div>
  );
};

export const Caption: React.FC<{ caps: any[]; sq?: boolean }> = ({ caps, sq }) => {
  const t = useT();
  let idx = -1;
  for (let i = 0; i < caps.length; i++) if (t >= caps[i].start - 0.08) idx = i;
  if (idx < 0) return null;
  const c = caps[idx];
  const next = caps[idx + 1];
  const endShow = Math.min(next ? next.start - 0.08 : 1e9, c.end + 0.7);
  if (t > endShow) return null;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: sq ? 56 : 52, display: 'flex', justifyContent: 'center', zIndex: 50 }}>
      <div style={{ background: 'rgba(31,35,64,0.96)', borderRadius: 22, padding: '12px 32px', fontSize: sq ? 40 : 44, fontWeight: 600, maxWidth: sq ? 980 : 1700, textAlign: 'center', lineHeight: 1.2, boxShadow: '0 6px 0 rgba(31,35,64,0.25)' }}>
        {c.words.map((w: any, i: number) => (
          <span key={i} style={{ color: t >= w.start - 0.02 ? '#fff' : '#8D8FB0' }}>{w.w}{i < c.words.length - 1 ? ' ' : ''}</span>
        ))}
      </div>
    </div>
  );
};

/** crop of a capture: crop = [x,y,w,h] in natural px; s = display scale */
export const Shot: React.FC<{ src: string; nat: [number, number]; crop: [number, number, number, number]; s: number; style?: React.CSSProperties }> = ({ src, nat, crop, s, style }) => (
  <div style={{ width: crop[2] * s, height: crop[3] * s, overflow: 'hidden', position: 'relative', borderRadius: 10, ...style }}>
    <Img src={staticFile(src)} style={{ position: 'absolute', left: -crop[0] * s, top: -crop[1] * s, width: nat[0] * s, height: nat[1] * s }} />
  </div>
);

export const Mono: React.FC<{ children: React.ReactNode; size?: number; color?: string }> = ({ children, size = 36, color }) => (
  <span style={{ fontFamily: MONO, fontSize: size, fontWeight: 600, color }}>{children}</span>
);

/* ---------------- cartoon props ---------------- */
const SW = 6;
const Limb: React.FC<{ d: string; c?: string }> = ({ d, c = K.scrubs }) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} stroke={K.ink} strokeWidth={26} />
    <path d={d} stroke={c} strokeWidth={14} />
  </g>
);
const Hand: React.FC<{ x: number; y: number }> = ({ x, y }) => <circle cx={x} cy={y} r={11} fill={K.skin} stroke={K.ink} strokeWidth={5} />;

export type NurseProps = { mood?: 'tired' | 'neutral' | 'happy' | 'worried' | 'sure'; arms?: 'rest' | 'write' | 'type' | 'thumb' | 'point'; bob?: number; t?: number };
export const NurseG: React.FC<NurseProps & { transform?: string }> = ({ mood = 'neutral', arms = 'rest', bob = 0, t = 0, transform }) => {
  const shake = Math.sin(t * 14) * 3;
  const mouth = {
    tired: <path d="M108 124 Q120 120 132 124" stroke={K.ink} strokeWidth={5} fill="none" strokeLinecap="round" />,
    neutral: <path d="M108 122 L132 122" stroke={K.ink} strokeWidth={5} strokeLinecap="round" />,
    worried: <path d="M108 128 Q120 117 132 128" stroke={K.ink} strokeWidth={5} fill="none" strokeLinecap="round" />,
    sure: <path d="M106 120 Q120 132 134 120" stroke={K.ink} strokeWidth={5} fill="none" strokeLinecap="round" />,
    happy: <path d="M104 118 Q120 140 136 118 Z" fill={K.ink} stroke={K.ink} strokeWidth={4} strokeLinejoin="round" />,
  }[mood];
  return (
    <g transform={transform}>
      <path d="M58 262 C58 190 76 150 120 150 C164 150 182 190 182 262 Z" fill={K.scrubs} stroke={K.ink} strokeWidth={SW} strokeLinejoin="round" />
      <path d="M98 150 L120 188 L142 150 Z" fill={K.skin} stroke={K.ink} strokeWidth={5} strokeLinejoin="round" />
      {arms === 'rest' && (<><Limb d="M70 182 C52 215 80 240 108 236" /><Limb d="M170 182 C188 215 160 240 132 236" /><Hand x={108} y={236} /><Hand x={132} y={236} /></>)}
      {arms === 'write' && (<><Limb d="M70 182 C52 215 80 240 100 238" /><Hand x={100} y={238} /><g transform={`translate(${shake},${shake * 0.4})`}><Limb d="M170 182 C200 200 200 230 182 246" /><Hand x={182} y={246} /><path d="M182 246 L200 270" stroke={K.ink} strokeWidth={6} strokeLinecap="round" /><path d="M182 246 L190 258" stroke={K.yellow} strokeWidth={4} strokeLinecap="round" /></g></>)}
      {arms === 'type' && (<><g transform={`translate(0,${Math.max(0, Math.sin(t * 16)) * 5})`}><Limb d="M70 182 C55 220 90 245 112 246" /><Hand x={112} y={246} /></g><g transform={`translate(0,${Math.max(0, Math.sin(t * 16 + 2)) * 5})`}><Limb d="M170 182 C185 220 150 245 128 246" /><Hand x={128} y={246} /></g></>)}
      {arms === 'thumb' && (<><Limb d="M70 182 C52 215 80 240 108 236" /><Hand x={108} y={236} /><Limb d="M170 182 C205 192 214 170 204 138" /><path d="M204 124 L204 106" stroke={K.ink} strokeWidth={26} strokeLinecap="round" /><path d="M204 124 L204 106" stroke={K.skin} strokeWidth={15} strokeLinecap="round" /><circle cx={204} cy={136} r={19} fill={K.skin} stroke={K.ink} strokeWidth={5} /></>)}
      {arms === 'point' && (<><Limb d="M70 182 C52 215 80 240 108 236" /><Hand x={108} y={236} /><Limb d="M170 182 C205 190 225 180 245 172" /><Hand x={248} y={172} /></>)}
      <g transform={`translate(0,${bob}) rotate(${bob * 0.4} 120 120)`}>
        <ellipse cx={120} cy={104} rx={50} ry={50} fill={K.hair} stroke={K.ink} strokeWidth={SW} />
        <ellipse cx={120} cy={106} rx={42} ry={44} fill={K.skin} stroke={K.ink} strokeWidth={SW} />
        <path d="M80 92 Q96 70 120 78 Q146 70 160 92 Q140 84 120 90 Q100 84 80 92 Z" fill={K.hair} stroke={K.ink} strokeWidth={4} strokeLinejoin="round" />
        <path d="M72 76 Q120 20 168 76 L162 88 Q120 64 78 88 Z" fill="#fff" stroke={K.ink} strokeWidth={SW} strokeLinejoin="round" />
        <rect x={113} y={44} width={14} height={32} rx={3} fill={K.red} /><rect x={104} y={53} width={32} height={14} rx={3} fill={K.red} />
        {mood === 'tired' ? (<><path d="M96 104 Q104 100 112 104" stroke={K.ink} strokeWidth={5} fill="none" strokeLinecap="round" /><path d="M128 104 Q136 100 144 104" stroke={K.ink} strokeWidth={5} fill="none" strokeLinecap="round" /><ellipse cx={104} cy={112} rx={9} ry={4} fill="#C98FA8" opacity={0.7} /><ellipse cx={136} cy={112} rx={9} ry={4} fill="#C98FA8" opacity={0.7} /></>) : mood === 'happy' || mood === 'sure' ? (<><path d="M96 106 Q104 96 112 106" stroke={K.ink} strokeWidth={5} fill="none" strokeLinecap="round" /><path d="M128 106 Q136 96 144 106" stroke={K.ink} strokeWidth={5} fill="none" strokeLinecap="round" /></>) : (<><circle cx={104} cy={104} r={5.5} fill={K.ink} /><circle cx={136} cy={104} r={5.5} fill={K.ink} /></>)}
        <circle cx={92} cy={118} r={7} fill="#F28F7D" opacity={0.55} /><circle cx={148} cy={118} r={7} fill="#F28F7D" opacity={0.55} />
        {mouth}
      </g>
    </g>
  );
};

export const Office: React.FC<{ x: number; y: number; w: number; nurse: NurseProps; monitor?: 'dead' | 'on' | 'flicker'; screen?: React.ReactNode; padLines?: number; t?: number; noNurse?: boolean }> = ({ x, y, w, nurse, monitor = 'on', screen, padLines = 0, t = 0 }) => {
  const dead = monitor === 'dead';
  const fl = monitor === 'flicker' ? (Math.sin(t * 40) > 0 ? 1 : 0.2) : 1;
  return (
    <svg style={{ position: 'absolute', left: x, top: y }} width={w} height={(w * 560) / 1000} viewBox="0 0 1000 560">
      <NurseG {...nurse} t={t} transform="translate(25,15) scale(1.8)" />
      {/* monitor */}
      <rect x={595} y={400} width={170} height={20} rx={8} fill="#3A3D5C" stroke={K.ink} strokeWidth={6} />
      <rect x={655} y={340} width={50} height={70} fill="#4A4E73" stroke={K.ink} strokeWidth={6} />
      <rect x={460} y={80} width={440} height={275} rx={22} fill="#1B1D36" stroke={K.ink} strokeWidth={8} />
      <g opacity={fl}>
        {dead ? (
          <g><text x={680} y={225} textAnchor="middle" fontFamily={MONO} fontSize={34} fill="#59597A" fontWeight={600}>no signal</text><circle cx={866} cy={328} r={7} fill={K.red} /></g>
        ) : screen ?? (<g fontFamily={MONO} fontSize={32} fontWeight={600} fill="#7EE0C3"><text x={490} y={140}>pain: unable_</text><text x={490} y={188}>HR:</text></g>)}
      </g>
      {/* mug */}
      <path d="M925 420 h50 v52 a10 10 0 0 1 -10 10 h-30 a10 10 0 0 1 -10 -10 z" fill="#fff" stroke={K.ink} strokeWidth={6} />
      {/* pad on desk */}
      {padLines > 0 && (
        <g transform="translate(330,438) rotate(-4)">
          <rect width={150} height={34} rx={4} fill="#fff" stroke={K.ink} strokeWidth={5} />
          {[0, 1, 2].slice(0, padLines).map((i) => (<line key={i} x1={12} x2={12 + 100 - i * 20} y1={10 + i * 9} y2={10 + i * 9} stroke={K.blue} strokeWidth={3} strokeLinecap="round" />))}
        </g>
      )}
      {/* desk */}
      <rect x={20} y={468} width={900} height={34} rx={10} fill={K.wood} stroke={K.ink} strokeWidth={7} />
    </svg>
  );
};

export const Clock: React.FC<{ x: number; y: number; time: string; at: number; w?: number; flipAt?: number }> = ({ x, y, time, at, w = 360, flipAt }) => {
  const t = useT();
  if (t < at) return null;
  const p = sp(t, at, { damping: 12 });
  const flip = flipAt !== undefined ? Math.max(0, 1 - Math.abs(t - flipAt) * 6) : 0;
  const h = w * 0.39;
  const [a, b] = time.split(':');
  const blink = Math.floor(t * 1.5) % 2 === 0 ? 0.9 : 0.25;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, transform: `scale(${(0.5 + 0.5 * p) * (1 - flip * 0.12)}) rotateX(${flip * 70}deg)`, transformOrigin: 'left top' }}>
      <div style={{ position: 'absolute', inset: 0, background: K.ink, borderRadius: 26, boxShadow: `10px 10px 0 ${K.red}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontWeight: 700, fontSize: h * 0.82, color: K.red, letterSpacing: 4 }}>
        {a}<span style={{ opacity: blink, margin: '0 6px', position: 'relative', top: -h * 0.04 }}>:</span>{b}
      </div>
    </div>
  );
};

export const PaperNote: React.FC<{ x: number; y: number; w: number; at: number; src: string; nat: [number, number]; rot?: number; from?: 'right' | 'below'; hideAt?: number }> = ({ x, y, w, at, src, nat, rot = 3, from = 'right', hideAt }) => {
  const t = useT();
  if (t < at || (hideAt !== undefined && t > hideAt)) return null;
  const p = sp(t, at, { damping: 15, stiffness: 120 });
  const iw = w - 56, ih = (iw * nat[1]) / nat[0];
  const dx = from === 'right' ? (1 - p) * 900 : 0, dy = from === 'below' ? (1 - p) * 300 : 0;
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: ih + 56, background: '#fff', border: `5px solid ${K.ink}`, borderRadius: 8, boxShadow: `10px 10px 0 ${K.ink}`, padding: 23, boxSizing: 'border-box', transform: `translate(${dx}px,${dy}px) rotate(${rot + (1 - p) * 8}deg)` }}>
      <div style={{ position: 'absolute', left: w / 2 - 60, top: -22, width: 120, height: 36, background: 'rgba(255,216,77,0.85)', border: `3px solid ${K.ink}`, transform: 'rotate(-3deg)' }} />
      <Img src={staticFile(src)} style={{ width: iw, height: ih, display: 'block' }} />
    </div>
  );
};

export const Pile: React.FC<{ x: number; y: number; n: number }> = ({ x, y, n }) => (
  <svg style={{ position: 'absolute', left: x, top: y }} width={260} height={360} viewBox="0 0 260 360">
    {Array.from({ length: Math.floor(n) }).map((_, i) => (
      <g key={i} transform={`translate(${130 + ((i * 37) % 21) - 10},${330 - i * 30}) rotate(${((i * 53) % 13) - 6})`}>
        <rect x={-95} y={-26} width={190} height={40} rx={5} fill="#fff" stroke={K.ink} strokeWidth={5} />
        <line x1={-70} x2={20 - (i % 3) * 14} y1={-14} y2={-14} stroke="#B9B7CC" strokeWidth={4} strokeLinecap="round" />
        <line x1={-70} x2={50 - (i % 4) * 10} y1={0} y2={0} stroke="#B9B7CC" strokeWidth={4} strokeLinecap="round" />
      </g>
    ))}
  </svg>
);

export const AICam: React.FC<{ x: number; y: number; w: number; at: number; scan?: [number, number]; beamTo?: [number, number]; t: number }> = ({ x, y, w, at, scan, beamTo, t }) => {
  if (t < at) return null;
  const p = sp(t, at, { damping: 12 });
  const sc = scan && t > scan[0] && t < scan[1];
  const bob = Math.sin(t * 5) * 4;
  const h = (w * 360) / 300;
  return (
    <div style={{ position: 'absolute', left: x + (1 - p) * 700, top: y + bob }}>
      {sc && beamTo && (
        <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }} width={w} height={h}>
          <polygon points={`${w * 0.5 - 20},${h * 0.5} ${w * 0.5 + 20},${h * 0.5} ${beamTo[0] + 150},${beamTo[1]} ${beamTo[0] - 150},${beamTo[1]}`} fill={K.yellow} opacity={0.35 + 0.15 * Math.sin(t * 20)} />
        </svg>
      )}
      <svg width={w} height={h} viewBox="0 0 300 360" style={{ position: 'relative', overflow: 'visible' }}>
        <line x1={150} y1={30} x2={150} y2={-10} stroke={K.ink} strokeWidth={7} /><circle cx={150} cy={-14} r={11} fill={K.red} stroke={K.ink} strokeWidth={5} />
        <rect x={20} y={30} width={260} height={210} rx={42} fill={K.blue} stroke={K.ink} strokeWidth={8} />
        <rect x={110} y={14} width={80} height={26} rx={8} fill={K.purple} stroke={K.ink} strokeWidth={6} />
        <circle cx={150} cy={135} r={66} fill="#fff" stroke={K.ink} strokeWidth={8} />
        <circle cx={150} cy={135} r={38} fill={K.purple} stroke={K.ink} strokeWidth={6} />
        <circle cx={138} cy={122} r={11} fill="#fff" />
        <circle cx={248} cy={64} r={10} fill={K.yellow} stroke={K.ink} strokeWidth={5} />
        <text x={150} y={232} textAnchor="middle" fontFamily={FONT} fontWeight={700} fontSize={34} fill="#fff" dy={-4}>AI</text>
        <rect x={50} y={246} width={78} height={44} rx={20} fill={K.ink} /><rect x={172} y={246} width={78} height={44} rx={20} fill={K.ink} />
      </svg>
    </div>
  );
};

export const Germ: React.FC<{ x: number; y: number; s: number; at: number; t: number; i: number }> = ({ x, y, s, at, t, i }) => {
  if (t < at) return null;
  const p = sp(t, at + i * 0.12, { damping: 8, stiffness: 200 });
  const hop = Math.abs(Math.sin((t - at) * 6 + i)) * 26;
  return (
    <svg style={{ position: 'absolute', left: x, top: y - hop, transform: `scale(${p})`, transformOrigin: 'bottom center' }} width={150 * s} height={170 * s} viewBox="0 0 150 170">
      {Array.from({ length: 10 }).map((_, k) => { const a = (k / 10) * Math.PI * 2; return <circle key={k} cx={75 + Math.cos(a) * 52} cy={100 + Math.sin(a) * 52} r={11} fill="#1E9A5F" stroke={K.ink} strokeWidth={4} />; })}
      <circle cx={75} cy={100} r={46} fill={K.green} stroke={K.ink} strokeWidth={6} />
      <circle cx={60} cy={92} r={9} fill="#fff" stroke={K.ink} strokeWidth={3} /><circle cx={90} cy={92} r={9} fill="#fff" stroke={K.ink} strokeWidth={3} />
      <circle cx={62} cy={94} r={4} fill={K.ink} /><circle cx={92} cy={94} r={4} fill={K.ink} />
      <path d="M56 112 Q75 138 94 112 Z" fill={K.ink} stroke={K.ink} strokeWidth={4} strokeLinejoin="round" />
      <path d="M32 96 L14 60" stroke={K.ink} strokeWidth={8} strokeLinecap="round" /><path d="M118 96 L136 60" stroke={K.ink} strokeWidth={8} strokeLinecap="round" />
      <path d="M52 56 L75 6 L98 56 Z" fill={[K.yellow, K.red, K.purple][i % 3]} stroke={K.ink} strokeWidth={5} strokeLinejoin="round" />
      <circle cx={75} cy={6} r={7} fill="#fff" stroke={K.ink} strokeWidth={4} />
    </svg>
  );
};

export const Stamp: React.FC<{ text: string; x: number; y: number; at: number; color?: string; size?: number; rot?: number }> = ({ text, x, y, at, color = K.green, size = 78, rot = -9 }) => {
  const t = useT();
  if (t < at) return null;
  const d = t - at;
  const sc = d < 0.16 ? interpolate(d, [0, 0.16], [2.6, 1], { easing: Easing.in(Easing.quad) }) : 1;
  const sh = d > 0.16 && d < 0.5 ? Math.sin(d * 90) * 5 * (1 - (d - 0.16) / 0.34) : 0;
  return (
    <>
      <Sfx at={at + 0.12} src="sfx/thud.mp3" vol={0.7} />
      <div style={{ position: 'absolute', left: x + sh, top: y, transform: `rotate(${rot}deg) scale(${sc})`, opacity: d < 0.05 ? d / 0.05 : 0.94, border: `${size * 0.12}px solid ${color}`, borderRadius: 18, color, fontWeight: 700, fontSize: size, padding: '4px 26px', background: 'rgba(255,255,255,0.7)', whiteSpace: 'nowrap', zIndex: 25, letterSpacing: 2 }}>{text}</div>
    </>
  );
};

export const DotGrid: React.FC<{ x: number; y: number; cols: number; n: number; gap: number; r: number; showAt: number; showDur: number; redAt?: number; redDur?: number; nRed?: number; base?: string; seed?: number; popSfx?: boolean }> = ({ x, y, cols, n, gap, r, showAt, showDur, redAt = 1e9, redDur = 1, nRed = 0, base = K.green, seed = 7 }) => {
  const t = useT();
  // deterministic order: which dots turn red (nRed of n), in a shuffled order
  const order = React.useMemo(() => {
    const idx = Array.from({ length: n }, (_, i) => i);
    let s = seed;
    for (let i = n - 1; i > 0; i--) { s = (s * 1664525 + 1013904223) % 4294967296; const j = s % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    const rank = new Array(n);
    idx.forEach((v, k) => (rank[v] = k));
    return rank as number[];
  }, [n, seed]);
  const rows = Math.ceil(n / cols);
  return (
    <svg style={{ position: 'absolute', left: x, top: y }} width={cols * gap} height={rows * gap}>
      {Array.from({ length: n }).map((_, i) => {
        const vis = ez(t, showAt + (i / n) * showDur, showAt + (i / n) * showDur + 0.25);
        const rk = order[i];
        const redP = rk < nRed ? ez(t, redAt + (rk / nRed) * redDur, redAt + (rk / nRed) * redDur + 0.18) : 0;
        const col = redP > 0.5 ? K.red : base;
        return <circle key={i} cx={(i % cols) * gap + gap / 2} cy={Math.floor(i / cols) * gap + gap / 2} r={r * vis * (1 + (redP > 0 && redP < 1 ? 0.25 : 0))} fill={col} stroke={K.ink} strokeWidth={4} />;
      })}
    </svg>
  );
};

export const CaseChip: React.FC<{ text: string; x: number; y: number; at: number; color?: string; ghost?: boolean }> = ({ text, x, y, at, color = K.red, ghost }) => {
  const t = useT();
  if (t < at) return null;
  const p = sp(t, at, { damping: 9, stiffness: 220 });
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `scale(${0.4 + 0.6 * p}) rotate(${(1 - p) * 8}deg)`, background: ghost ? 'transparent' : color, color: ghost ? K.grey : '#fff', border: `5px ${ghost ? 'dashed' : 'solid'} ${ghost ? K.grey : K.ink}`, borderRadius: 16, fontFamily: MONO, fontWeight: 700, fontSize: 38, padding: '8px 22px', boxShadow: ghost ? 'none' : `6px 6px 0 ${K.ink}` }}>{text}</div>
  );
};

export const Bar: React.FC<{ x: number; y: number; w: number; at: number; dur?: number; label: string; value: string; frac: number; color: string; maxW: number }> = ({ x, y, w, at, dur = 0.9, label, value, frac, color, maxW }) => {
  const t = useT();
  if (t < at) return null;
  const p = ez(t, at, at + dur);
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w }}>
      <div style={{ fontSize: 34, fontWeight: 600, marginBottom: 8, opacity: ez(t, at, at + 0.3) }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        <div style={{ height: 52, width: maxW * frac * p, background: color, border: `5px solid ${K.ink}`, borderRadius: 12, boxSizing: 'border-box', minWidth: 8 }} />
        <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 42 }}>{value}</div>
      </div>
    </div>
  );
};
