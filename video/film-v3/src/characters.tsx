import React from 'react';
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT, FPS, K, MONO } from './theme';

/* ---------- tiny helpers (self-contained; characters never import ui.tsx) ---------- */
const useT = () => useCurrentFrame() / FPS;
const ez = (t: number, a: number, b: number, from = 0, to = 1) =>
  interpolate(t, [a, b], [from, to], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
const sp = (t: number, at: number, cfg: any = {}) =>
  t < at ? 0 : spring({ frame: Math.round((t - at) * FPS), fps: FPS, config: { damping: 11, stiffness: 170, mass: 0.8, ...cfg } });
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
/** 0..1..0 triangle over 0.14 s, once every `period` s */
const blink = (t: number, off = 0, period = 3.1) => {
  const m = (((t + off) % period) + period) % period;
  return m < 0.14 ? 1 - Math.abs(m / 0.07 - 1) : 0;
};
const SW = 6;
const INK = K.ink;

/* =====================================================================
   1. NURSE
   ===================================================================== */
let LIMB_C: string = K.scrubs;
const BIOMED = '#3E64B8';
const Limb: React.FC<{ d: string; c?: string }> = ({ d, c = LIMB_C }) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} stroke={INK} strokeWidth={26} />
    <path d={d} stroke={c} strokeWidth={14} />
  </g>
);
const Hand: React.FC<{ x: number; y: number }> = ({ x, y }) => <circle cx={x} cy={y} r={11} fill={K.skin} stroke={INK} strokeWidth={5} />;

export type Mood = 'tired' | 'neutral' | 'happy' | 'worried' | 'sure';
export type NurseProps = {
  mood?: Mood;
  arms?: 'rest' | 'write' | 'type' | 'thumb' | 'point';
  t?: number;
  yawnAt?: number; // scene-local seconds
  rubAt?: number;
  nodAt?: number;
  leanAt?: number;
  thumbAt?: number;
  bob?: number;
  role?: 'nurse' | 'biomed';
};

export const NurseG: React.FC<NurseProps & { transform?: string }> = ({ mood = 'neutral', arms = 'rest', t = 0, yawnAt = 1e9, rubAt = 1e9, nodAt = 1e9, leanAt = 1e9, thumbAt = 0, bob = 0, role = 'nurse', transform }) => {
  const body = role === 'biomed' ? BIOMED : K.scrubs;
  LIMB_C = body;
  const breath = Math.sin(t * 2.4);
  const bl = blink(t, 0.4);
  const yd = t - yawnAt;
  const yawn = yd > 0 && yd < 1.8 ? Math.sin((Math.PI * yd) / 1.8) : 0;
  const rd = t - rubAt;
  const rub = rd > 0 && rd < 1.7 ? Math.min(1, rd * 5, (1.7 - rd) * 5) : 0;
  const nd = t - nodAt;
  const dip = nd > 0 && nd < 1.4 ? Math.abs(Math.sin((nd * Math.PI) / 0.7)) : 0;
  const lean = ez(t, leanAt, leanAt + 0.7);
  const eyesClosed = yawn > 0.15 || rub > 0.3;
  const hUp = Math.max(yawn, rub) > 0 && (arms === 'type' || arms === 'rest');
  const hAmt = Math.max(yawn, rub);
  const tx = yawn >= rub ? 142 : 134 + Math.sin(rd * 24) * 6;
  const ty = yawn >= rub ? 134 : 106;
  const hx = lerp(128, tx, hAmt);
  const hy = lerp(246, ty, hAmt);
  const rightUp = (
    <>
      <Limb d={`M170 182 C${lerp(185, 215, hAmt)} ${lerp(220, 170, hAmt)} ${lerp(150, hx + 28, hAmt)} ${lerp(245, hy + 30, hAmt)} ${hx} ${hy}`} />
      <Hand x={hx} y={hy} />
    </>
  );
  const eyeEls = () => {
    if (eyesClosed) return (<><path d="M96 104 Q104 111 112 104" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" /><path d="M128 104 Q136 111 144 104" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" /></>);
    if (mood === 'tired')
      return (
        <>
          {bl < 0.5 && (<><circle cx={104} cy={108} r={3.6} fill={INK} /><circle cx={136} cy={108} r={3.6} fill={INK} /></>)}
          <path d="M94 105 Q104 98 114 105" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" /><path d="M126 105 Q136 98 146 105" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" />
          <ellipse cx={104} cy={114} rx={9} ry={4} fill="#C98FA8" opacity={0.7} /><ellipse cx={136} cy={114} rx={9} ry={4} fill="#C98FA8" opacity={0.7} />
        </>
      );
    if (mood === 'happy' || mood === 'sure')
      return (<><path d="M96 106 Q104 96 112 106" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" /><path d="M128 106 Q136 96 144 106" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" /></>);
    return (
      <>
        <ellipse cx={104} cy={104} rx={5.5} ry={Math.max(0.8, 5.5 * (1 - 0.92 * bl))} fill={INK} />
        <ellipse cx={136} cy={104} rx={5.5} ry={Math.max(0.8, 5.5 * (1 - 0.92 * bl))} fill={INK} />
        {mood === 'worried' && (<><path d="M94 97 L113 91" stroke={INK} strokeWidth={4.5} strokeLinecap="round" /><path d="M147 97 L128 91" stroke={INK} strokeWidth={4.5} strokeLinecap="round" /></>)}
      </>
    );
  };
  const mouth =
    yawn > 0.02 ? (
      <ellipse cx={120} cy={128} rx={7 + 5 * yawn} ry={2 + 15 * yawn} fill={INK} />
    ) : (
      {
        tired: <path d="M108 124 Q120 120 132 124" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" />,
        neutral: <path d="M108 122 L132 122" stroke={INK} strokeWidth={5} strokeLinecap="round" />,
        worried: <path d="M108 128 Q120 117 132 128" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" />,
        sure: <path d="M106 120 Q120 132 134 120" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" />,
        happy: <path d="M104 118 Q120 142 136 118 Z" fill={INK} stroke={INK} strokeWidth={4} strokeLinejoin="round" />,
      }[mood]
    );
  const thumbP = arms === 'thumb' ? sp(t, thumbAt, { damping: 7, stiffness: 220 }) : 0;
  const pen = ((t * 1.3) % 1) - 0.5;
  return (
    <g transform={transform}>
      <g transform={`translate(${lean * 14},0) rotate(${lean * 6} 120 262)`}>
        <g transform={`translate(0,262) scale(1,${1 + 0.012 * breath}) translate(0,-262)`}>
          <path d="M58 262 C58 190 76 150 120 150 C164 150 182 190 182 262 Z" fill={body} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <path d="M98 150 L120 188 L142 150 Z" fill={K.skin} stroke={INK} strokeWidth={5} strokeLinejoin="round" />
          {role === 'biomed' && (<><path d="M104 160 L120 206 L136 160" stroke={K.yellow} strokeWidth={4} fill="none" /><rect x={106} y={204} width={28} height={36} rx={5} fill="#fff" stroke={INK} strokeWidth={4} /><rect x={112} y={212} width={16} height={5} rx={2} fill={K.blue} /><rect x={112} y={222} width={12} height={4} rx={2} fill={K.grey} /></>)}
        </g>
        {arms === 'rest' && (<><Limb d="M70 182 C52 215 80 240 108 236" /><Hand x={108} y={236} />{!hUp && (<><Limb d="M170 182 C188 215 160 240 132 236" /><Hand x={132} y={236} /></>)}</>)}
        {arms === 'write' && (<><Limb d="M70 182 C52 215 80 240 100 238" /><Hand x={100} y={238} /><g><Limb d={`M170 182 C200 200 ${200 + pen * 8} 230 ${182 + pen * 22} 246`} /><Hand x={182 + pen * 22} y={246 + Math.sin(t * 22) * 1.5} /><path d={`M${182 + pen * 22} 246 L${200 + pen * 22} 270`} stroke={INK} strokeWidth={6} strokeLinecap="round" /><path d={`M${182 + pen * 22} 246 L${190 + pen * 22} 258`} stroke={K.yellow} strokeWidth={4} strokeLinecap="round" /></g></>)}
        {arms === 'type' && (<><g transform={`translate(0,${Math.max(0, Math.sin(t * 16)) * 5})`}><Limb d="M70 182 C55 220 90 245 112 246" /><Hand x={112} y={246} /></g>{!hUp && (<g transform={`translate(0,${Math.max(0, Math.sin(t * 16 + 2)) * 5})`}><Limb d="M170 182 C185 220 150 245 128 246" /><Hand x={128} y={246} /></g>)}</>)}
        {arms === 'thumb' && (<><Limb d="M70 182 C52 215 80 240 108 236" /><Hand x={108} y={236} /><g transform={`rotate(${Math.sin(t * 5) * 4} 170 182) translate(170 182) scale(${0.6 + 0.4 * thumbP}) translate(-170 -182)`}><Limb d="M170 182 C205 192 214 170 204 138" /><path d="M204 124 L204 106" stroke={INK} strokeWidth={26} strokeLinecap="round" /><path d="M204 124 L204 106" stroke={K.skin} strokeWidth={15} strokeLinecap="round" /><circle cx={204} cy={136} r={19} fill={K.skin} stroke={INK} strokeWidth={5} /></g></>)}
        {arms === 'point' && (<><Limb d="M70 182 C52 215 80 240 108 236" /><Hand x={108} y={236} /><Limb d="M170 182 C205 190 225 180 245 172" /><Hand x={248} y={172} /></>)}
        <g transform={`translate(${lean * 10},${breath * 1.5 + dip * 9 + bob}) rotate(${dip * 8 - yawn * 7 + lean * 4} 120 150)`}>
          <ellipse cx={120} cy={104} rx={50} ry={50} fill={K.hair} stroke={INK} strokeWidth={SW} />
          <ellipse cx={120} cy={106} rx={42} ry={44} fill={K.skin} stroke={INK} strokeWidth={SW} />
          <path d="M80 92 Q96 70 120 78 Q146 70 160 92 Q140 84 120 90 Q100 84 80 92 Z" fill={K.hair} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
          {role === 'biomed' ? (<><path d="M72 74 Q120 58 168 74" stroke={INK} strokeWidth={9} fill="none" /><rect x={84} y={58} width={34} height={22} rx={10} fill="#BFE3FB" stroke={INK} strokeWidth={5} /><rect x={122} y={58} width={34} height={22} rx={10} fill="#BFE3FB" stroke={INK} strokeWidth={5} /></>) : (<><path d="M72 76 Q120 20 168 76 L162 88 Q120 64 78 88 Z" fill="#fff" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <rect x={113} y={44} width={14} height={32} rx={3} fill={K.red} /><rect x={104} y={53} width={32} height={14} rx={3} fill={K.red} /></>)}
          {eyeEls()}
          <circle cx={92} cy={118} r={7} fill="#F28F7D" opacity={0.55} /><circle cx={148} cy={118} r={7} fill="#F28F7D" opacity={0.55} />
          {mouth}
        </g>
        {hUp && rightUp}
      </g>
    </g>
  );
};

/** standalone nurse, absolutely positioned */
export const Nurse: React.FC<NurseProps & { x: number; y: number; w: number; at?: number; flip?: boolean }> = ({ x, y, w, at = 0, flip, ...p }) => {
  const t = useT();
  if (t < at) return null;
  const pop = sp(t, at, { damping: 9, stiffness: 190 });
  return (
    <svg style={{ position: 'absolute', left: x, top: y, transform: `${flip ? 'scaleX(-1) ' : ''}scale(${at > 0 ? 0.4 + 0.6 * pop : 1})`, transformOrigin: 'bottom center' }} width={w} height={(w * 280) / 260} viewBox="0 0 260 280" overflow="visible">
      <NurseG {...p} t={t} />
    </svg>
  );
};

export const Office: React.FC<{ x: number; y: number; w: number; nurse: NurseProps; monitor?: 'dead' | 'on' | 'flicker'; screen?: React.ReactNode; padLines?: number; t?: number }> = ({ x, y, w, nurse, monitor = 'on', screen, padLines = 0, t = 0 }) => {
  const dead = monitor === 'dead';
  const fl = monitor === 'flicker' ? (Math.sin(t * 40) > 0 ? 1 : 0.2) : 1;
  return (
    <svg style={{ position: 'absolute', left: x, top: y }} width={w} height={(w * 560) / 1000} viewBox="0 0 1000 560">
      <NurseG {...nurse} t={t} transform="translate(25,15) scale(1.8)" />
      <rect x={595} y={400} width={170} height={20} rx={8} fill="#3A3D5C" stroke={INK} strokeWidth={6} />
      <rect x={655} y={340} width={50} height={70} fill="#4A4E73" stroke={INK} strokeWidth={6} />
      <rect x={460} y={80} width={440} height={275} rx={22} fill="#1B1D36" stroke={INK} strokeWidth={8} />
      <g opacity={fl}>
        {dead ? (
          <g><text x={680} y={225} textAnchor="middle" fontFamily={MONO} fontSize={34} fill="#59597A" fontWeight={600}>no signal</text><circle cx={866} cy={328} r={7} fill={K.red} /></g>
        ) : screen ?? (<g fontFamily={MONO} fontSize={32} fontWeight={600} fill="#7EE0C3"><text x={490} y={140}>pain: unable_</text><text x={490} y={188}>HR:</text></g>)}
      </g>
      <path d="M925 420 h50 v52 a10 10 0 0 1 -10 10 h-30 a10 10 0 0 1 -10 -10 z" fill="#fff" stroke={INK} strokeWidth={6} />
      {padLines > 0 && (
        <g transform="translate(330,438) rotate(-4)">
          <rect width={150} height={34} rx={4} fill="#fff" stroke={INK} strokeWidth={5} />
          {[0, 1, 2].slice(0, padLines).map((i) => (<line key={i} x1={12} x2={12 + 100 - i * 20} y1={10 + i * 9} y2={10 + i * 9} stroke={K.blue} strokeWidth={3} strokeLinecap="round" />))}
        </g>
      )}
      <rect x={20} y={468} width={900} height={34} rx={10} fill={K.wood} stroke={INK} strokeWidth={7} />
    </svg>
  );
};

/* =====================================================================
   2. PATIENT IN BED + IV
   ===================================================================== */
export const PatientBed: React.FC<{
  x: number; y: number; w: number; at?: number;
  ivShrinkAt?: number; ivRefillAt?: number; sitAt?: number; hideAt?: number;
}> = ({ x, y, w, at = 0, ivShrinkAt = 1e9, ivRefillAt = 1e9, sitAt = 1e9, hideAt }) => {
  const t = useT();
  if (t < at || (hideAt !== undefined && t > hideAt)) return null;
  const p = sp(t, at, { damping: 14, stiffness: 150 });
  const sit = ez(t, sitAt, sitAt + 0.9);
  const awake = t >= sitAt;
  const shrunk = ez(t, ivShrinkAt, ivShrinkAt + 0.9) * (1 - ez(t, ivRefillAt, ivRefillAt + 0.7));
  const level = 1 - 0.9 * shrunk;
  const bagS = 1 - 0.45 * shrunk;
  const breath = awake ? 0 : Math.sin(t * 2) * 1.6;
  // head + torso positions (viewBox 620x330)
  const hc = { x: lerp(112, 196, sit), y: lerp(168 + breath * 0.4, 62, sit) };
  const te = { x: lerp(168, 204, sit), y: lerp(196, 112, sit) };
  const drop = ((t * (1.5 - 0.9 * shrunk)) % 1);
  const bl = blink(t, 1.1, 3.4);
  const wave = Math.sin(t * 7) * 14;
  const zz = [0, 1, 2].map((i) => {
    const ph = (t * 0.55 + i / 3) % 1;
    return { x: hc.x + 34 + ph * 46, y: hc.y - 34 - ph * 100, o: Math.min(1, ph * 5) * (1 - ph), s: 0.55 + ph * 0.7 };
  });
  const dropY = 142 + drop * 24;
  return (
    <svg style={{ position: 'absolute', left: x, top: y, transform: `scale(${0.6 + 0.4 * p})`, transformOrigin: 'bottom center', opacity: Math.min(1, p * 2) }} width={w} height={(w * 330) / 620} viewBox="0 0 620 330" overflow="visible">
      <ellipse cx={300} cy={320} rx={285} ry={11} fill="rgba(31,35,64,0.15)" />
      {/* legs + frame */}
      <rect x={62} y={262} width={18} height={50} rx={5} fill={K.wood} stroke={INK} strokeWidth={6} />
      <rect x={462} y={262} width={18} height={50} rx={5} fill={K.wood} stroke={INK} strokeWidth={6} />
      <rect x={14} y={112} width={28} height={158} rx={10} fill={K.wood} stroke={INK} strokeWidth={6} />
      <rect x={30} y={232} width={480} height={34} rx={10} fill={K.wood} stroke={INK} strokeWidth={6} />
      <rect x={40} y={200} width={462} height={38} rx={12} fill="#fff" stroke={INK} strokeWidth={6} />
      <rect x={498} y={196} width={22} height={74} rx={8} fill={K.wood} stroke={INK} strokeWidth={6} />
      <rect x={48} y={174} width={124} height={36} rx={16} fill="#DCE9FA" stroke={INK} strokeWidth={6} />
      {/* torso */}
      <g fill="none" strokeLinecap="round">
        <path d={`M212 214 L${te.x} ${te.y}`} stroke={INK} strokeWidth={64} />
        <path d={`M212 214 L${te.x} ${te.y}`} stroke={K.yellow} strokeWidth={52} />
      </g>
      {/* waving arm when awake */}
      {sit > 0.7 && (
        <g fill="none" strokeLinecap="round">
          <path d={`M228 150 Q268 130 ${284 + wave * 0.3} ${96 + wave * 0.6}`} stroke={INK} strokeWidth={28} />
          <path d={`M228 150 Q268 130 ${284 + wave * 0.3} ${96 + wave * 0.6}`} stroke={K.yellow} strokeWidth={16} />
          <circle cx={284 + wave * 0.3} cy={96 + wave * 0.6} r={13} fill={K.skin} stroke={INK} strokeWidth={5} />
        </g>
      )}
      {/* blanket */}
      <g transform={`translate(0,${breath})`}>
        <path d="M196 214 C232 186 300 200 340 192 C400 182 460 198 504 208 L504 244 L196 244 Z" fill={K.blue} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <path d="M250 212 Q262 232 258 244 M330 204 Q342 226 338 244 M410 206 Q422 228 418 244" stroke={INK} strokeWidth={3.5} fill="none" opacity={0.35} strokeLinecap="round" />
      </g>
      {/* head */}
      <g transform={`translate(${hc.x},${hc.y})`}>
        <circle r={38} fill={K.skin} stroke={INK} strokeWidth={6} />
        <path d="M-38 -2 Q-38 -42 0 -42 Q38 -42 38 -2 Q20 -24 0 -22 Q-20 -24 -38 -2 Z" fill={K.hair} stroke={INK} strokeWidth={5} strokeLinejoin="round" />
        {awake ? (
          <>
            <ellipse cx={-14} cy={2} rx={4.6} ry={Math.max(0.8, 4.6 * (1 - 0.92 * bl))} fill={INK} /><ellipse cx={14} cy={2} rx={4.6} ry={Math.max(0.8, 4.6 * (1 - 0.92 * bl))} fill={INK} />
            <path d="M-13 14 Q0 30 13 14 Z" fill={INK} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
          </>
        ) : (
          <>
            <path d="M-20 2 Q-14 9 -8 2" stroke={INK} strokeWidth={4.5} fill="none" strokeLinecap="round" /><path d="M8 2 Q14 9 20 2" stroke={INK} strokeWidth={4.5} fill="none" strokeLinecap="round" />
            <ellipse cx={0} cy={20} rx={4} ry={2.5 + Math.sin(t * 2) * 1} fill={INK} />
          </>
        )}
        <circle cx={-24} cy={14} r={6} fill="#F28F7D" opacity={0.55} /><circle cx={24} cy={14} r={6} fill="#F28F7D" opacity={0.55} />
      </g>
      {/* Zzz */}
      {!awake && zz.map((z, i) => (
        <text key={i} x={z.x} y={z.y} opacity={z.o} fontFamily={FONT} fontWeight={700} fontSize={40 * z.s} fill={K.purple} stroke={INK} strokeWidth={4} paintOrder="stroke" style={{ transformOrigin: `${z.x}px ${z.y}px` }}>z</text>
      ))}
      {/* IV pole */}
      <rect x={581} y={22} width={9} height={284} rx={4} fill="#C9CCE6" stroke={INK} strokeWidth={5} />
      <ellipse cx={585} cy={308} rx={40} ry={9} fill="#C9CCE6" stroke={INK} strokeWidth={5} />
      <path d="M585 24 L520 24" stroke={INK} strokeWidth={7} strokeLinecap="round" />
      <g transform={`translate(520,26) scale(${bagS}) translate(-520,-26)`}>
        <clipPath id="bagclip"><rect x={486} y={30} width={68} height={104} rx={24} /></clipPath>
        <rect x={486} y={30} width={68} height={104} rx={24} fill="#EAF4FF" />
        <rect x={486} y={30 + 104 * (1 - level)} width={68} height={104 * level} fill="#7FC8F8" clipPath="url(#bagclip)" />
        <rect x={486} y={30} width={68} height={104} rx={24} fill="none" stroke={INK} strokeWidth={6} />
        <path d="M502 52 L502 78" stroke="#fff" strokeWidth={5} strokeLinecap="round" opacity={0.8} />
        <rect x={508} y={132} width={24} height={14} rx={4} fill="#fff" stroke={INK} strokeWidth={5} />
      </g>
      {/* drip chamber + tube */}
      <g transform={`translate(0,${(1 - bagS) * 52})`}>
        <rect x={508} y={146} width={24} height={44} rx={9} fill="#EAF4FF" stroke={INK} strokeWidth={5} />
        <path d={`M520 ${dropY} q-6 10 0 14 q6 -4 0 -14z`} fill="#7FC8F8" stroke={INK} strokeWidth={2.5} opacity={0.4 + 0.6 * (1 - drop)} />
        <path d="M520 190 C520 232 480 204 440 208" stroke={INK} strokeWidth={9} fill="none" strokeLinecap="round" />
        <path d="M520 190 C520 232 480 204 440 208" stroke="#BFE3FB" strokeWidth={4} fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
};

/* =====================================================================
   3. GERMS
   ===================================================================== */
export const GermC: React.FC<{ x: number; y: number; s?: number; at: number; i?: number; leaveAt?: number; hat?: boolean; wave?: boolean }> = ({ x, y, s = 1, at, i = 0, leaveAt = 1e9, hat = true, wave = true }) => {
  const t = useT();
  if (t < at) return null;
  const lv = ez(t, leaveAt, leaveAt + 0.7);
  if (lv >= 1) return null;
  const p = sp(t, at + i * 0.12, { damping: 8, stiffness: 200 });
  const hop = Math.abs(Math.sin((t - at) * 6 + i * 1.3)) * 28;
  const bl = blink(t, i * 0.9, 2.7);
  const a1 = wave ? -Math.sin(t * 9 + i) * 28 : 0;
  const a2 = wave ? Math.sin(t * 9 + i + 1) * 28 : 0;
  return (
    <svg
      style={{ position: 'absolute', left: x + lv * 200 * s, top: y - hop - lv * 260, transform: `scale(${p * (1 - lv * 0.6)}) rotate(${lv * 220}deg)`, transformOrigin: 'bottom center', opacity: 1 - lv * 0.7 }}
      width={150 * s} height={170 * s} viewBox="0 0 150 170" overflow="visible"
    >
      {Array.from({ length: 10 }).map((_, k) => { const a = (k / 10) * Math.PI * 2; return <circle key={k} cx={75 + Math.cos(a) * 52} cy={100 + Math.sin(a) * 52} r={11} fill="#1E9A5F" stroke={INK} strokeWidth={4} />; })}
      <circle cx={75} cy={100} r={46} fill={K.green} stroke={INK} strokeWidth={6} />
      <circle cx={60} cy={92} r={9} fill="#fff" stroke={INK} strokeWidth={3} /><circle cx={90} cy={92} r={9} fill="#fff" stroke={INK} strokeWidth={3} />
      <ellipse cx={62} cy={94} rx={4} ry={Math.max(0.6, 4 * (1 - bl))} fill={INK} /><ellipse cx={92} cy={94} rx={4} ry={Math.max(0.6, 4 * (1 - bl))} fill={INK} />
      {bl > 0.5 && (<><path d="M51 92 L69 92" stroke={INK} strokeWidth={3} /><path d="M81 92 L99 92" stroke={INK} strokeWidth={3} /></>)}
      <path d="M56 112 Q75 138 94 112 Z" fill={INK} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
      <g transform={`rotate(${a1} 32 96)`}><path d="M32 96 L14 60" stroke={INK} strokeWidth={8} strokeLinecap="round" /><circle cx={13} cy={58} r={7} fill={K.green} stroke={INK} strokeWidth={4} /></g>
      <g transform={`rotate(${a2} 118 96)`}><path d="M118 96 L136 60" stroke={INK} strokeWidth={8} strokeLinecap="round" /><circle cx={137} cy={58} r={7} fill={K.green} stroke={INK} strokeWidth={4} /></g>
      {hat && (<><path d="M52 56 L75 6 L98 56 Z" fill={[K.yellow, K.red, K.purple][i % 3]} stroke={INK} strokeWidth={5} strokeLinejoin="round" /><circle cx={75} cy={6} r={7} fill="#fff" stroke={INK} strokeWidth={4} /></>)}
    </svg>
  );
};

/* =====================================================================
   4. AI ROBOT CAMERA
   ===================================================================== */
export type RobotFace = 'idle' | 'proud' | 'sheepish' | 'shrug';
export const Robot: React.FC<{
  x: number; y: number; w: number; at: number; face?: RobotFace;
  scan?: [number, number]; beamTo?: [number, number]; hideAt?: number; faceAt?: number; label?: string;
}> = ({ x, y, w, at, face = 'idle', scan, beamTo, hideAt, faceAt = 0, label = 'AI' }) => {
  const t = useT();
  if (t < at || (hideAt !== undefined && t > hideAt)) return null;
  const p = sp(t, at, { damping: 12 });
  const sc = !!scan && t > scan[0] && t < scan[1];
  const bob = Math.sin(t * 5) * 4;
  const h = (w * 360) / 300;
  const bl = blink(t, 0.7, 2.9);
  const shrug = face === 'shrug' ? ez(t, faceAt, faceAt + 0.35) : 0;
  const shrugWob = face === 'shrug' ? Math.sin((t - faceAt) * 9) * 4 * shrug : 0;
  const sheep = face === 'sheepish' ? ez(t, faceAt, faceAt + 0.4) : 0;
  const proud = face === 'proud' ? ez(t, faceAt, faceAt + 0.3) : 0;
  // iris look direction
  let lx = 0, ly = 0;
  if (sc) { lx = Math.sin(t * 3.2) * 16; ly = 6; }
  if (sheep > 0) { lx = -14 * sheep; ly = 20 * sheep; }
  if (proud > 0) { ly = -6; }
  if (shrug > 0) { lx = 10 * Math.sin(t * 5); ly = -4; }
  const sweep = Math.sin(t * 3.2) * 110;
  const puff = 1 + proud * 0.05 * (1 + Math.sin(t * 8));
  const mouth =
    proud > 0 ? <><path d="M116 204 Q150 246 184 204 Z" fill={INK} stroke={INK} strokeWidth={5} strokeLinejoin="round" /><path d="M132 222 Q150 238 168 222 Q150 214 132 222 Z" fill="#F28F7D" /></>
    : sheep > 0 ? <path d="M122 220 Q136 208 150 220 Q164 232 178 220" stroke={INK} strokeWidth={6} fill="none" strokeLinecap="round" />
    : shrug > 0 ? <path d="M128 218 L172 218" stroke={INK} strokeWidth={6} strokeLinecap="round" />
    : <path d="M124 210 Q150 232 176 210" stroke={INK} strokeWidth={6} fill="none" strokeLinecap="round" />;
  const brows =
    sheep > 0 ? <><path d="M96 58 L132 44" stroke={INK} strokeWidth={7} strokeLinecap="round" /><path d="M204 58 L168 44" stroke={INK} strokeWidth={7} strokeLinecap="round" /></>
    : proud > 0 ? <><path d="M98 44 Q114 28 132 40" stroke={INK} strokeWidth={7} fill="none" strokeLinecap="round" /><path d="M202 44 Q186 28 168 40" stroke={INK} strokeWidth={7} fill="none" strokeLinecap="round" /></>
    : shrug > 0 ? <><path d="M98 44 L132 50" stroke={INK} strokeWidth={7} strokeLinecap="round" /><path d="M202 36 L168 46" stroke={INK} strokeWidth={7} strokeLinecap="round" /></>
    : <><path d="M98 46 L132 46" stroke={INK} strokeWidth={6} strokeLinecap="round" opacity={0.0} /></>;
  // arms: hang down, raise in a shrug
  const armL = `M24 150 Q${lerp(-16, -46, shrug)} ${lerp(190, 158, shrug)} ${lerp(-8, -38, shrug)} ${lerp(214, 104 + shrugWob, shrug)}`;
  const armR = `M276 150 Q${lerp(316, 346, shrug)} ${lerp(190, 158, shrug)} ${lerp(308, 338, shrug)} ${lerp(214, 104 + shrugWob, shrug)}`;
  const sweatY = ((t * 1.1) % 1) * 46;
  const lidH = bl * 124;
  return (
    <div style={{ position: 'absolute', left: x + (1 - p) * 700, top: y + bob, transform: `rotate(${-6 * sheep}deg) scale(${1 - 0.03 * sheep})`, transformOrigin: 'bottom center' }}>
      {sc && beamTo && (
        <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }} width={w} height={h}>
          <polygon points={`${w * 0.5 - 18},${h * 0.5} ${w * 0.5 + 18},${h * 0.5} ${beamTo[0] + sweep + 55},${beamTo[1]} ${beamTo[0] + sweep - 55},${beamTo[1]}`} fill={K.yellow} opacity={0.4 + 0.15 * Math.sin(t * 20)} />
          <line x1={beamTo[0] - 110 - 40} x2={beamTo[0] + 110 + 40} y1={beamTo[1]} y2={beamTo[1]} stroke={K.yellow} strokeWidth={4} opacity={0.0} />
        </svg>
      )}
      <svg width={w} height={h} viewBox="0 0 300 360" style={{ position: 'relative', overflow: 'visible' }}>
        <g transform={`translate(150,300) scale(${puff}) translate(-150,-300)`}>
          {/* arms (behind body) */}
          {[armL, armR].map((d, k) => (
            <g key={k} fill="none" strokeLinecap="round">
              <path d={d} stroke={INK} strokeWidth={26} /><path d={d} stroke={K.blue} strokeWidth={13} />
            </g>
          ))}
          <circle cx={lerp(-8, -38, shrug)} cy={lerp(214, 104 + shrugWob, shrug)} r={14} fill="#fff" stroke={INK} strokeWidth={6} />
          <circle cx={lerp(308, 338, shrug)} cy={lerp(214, 104 + shrugWob, shrug)} r={14} fill="#fff" stroke={INK} strokeWidth={6} />
          <line x1={150} y1={30} x2={150} y2={-10} stroke={INK} strokeWidth={7} /><circle cx={150} cy={-14} r={11} fill={K.red} stroke={INK} strokeWidth={5} />
          <rect x={20} y={30} width={260} height={210} rx={42} fill={K.blue} stroke={INK} strokeWidth={8} />
          <rect x={110} y={14} width={80} height={26} rx={8} fill={K.purple} stroke={INK} strokeWidth={6} />
          {/* lens eye */}
          <clipPath id="lensclip"><circle cx={150} cy={125} r={62} /></clipPath>
          <circle cx={150} cy={125} r={66} fill="#fff" stroke={INK} strokeWidth={8} />
          <g clipPath="url(#lensclip)">
            <circle cx={150 + lx} cy={125 + ly} r={38} fill={K.purple} stroke={INK} strokeWidth={6} />
            <circle cx={150 + lx} cy={125 + ly} r={16} fill={INK} />
            <circle cx={138 + lx} cy={112 + ly} r={11} fill="#fff" />
            <rect x={84} y={59} width={132} height={lidH} fill={K.blue} />
            {lidH > 4 && <line x1={84} x2={216} y1={59 + lidH} y2={59 + lidH} stroke={INK} strokeWidth={6} />}
            {shrug > 0.3 && <rect x={84} y={59} width={132} height={26} fill={K.blue} />}
          </g>
          <circle cx={150} cy={125} r={66} fill="none" stroke={INK} strokeWidth={8} />
          {brows}
          {sheep > 0 && (<><ellipse cx={78} cy={206} rx={20} ry={11} fill="#F28F7D" opacity={0.7} /><ellipse cx={222} cy={206} rx={20} ry={11} fill="#F28F7D" opacity={0.7} /></>)}
          {mouth}
          <circle cx={248} cy={64} r={10} fill={K.yellow} stroke={INK} strokeWidth={5} />
          <text x={52} y={232} textAnchor="middle" fontFamily={FONT} fontWeight={700} fontSize={30} fill="#fff" stroke={INK} strokeWidth={0}>{label}</text>
          <rect x={50} y={246} width={78} height={44} rx={20} fill={INK} /><rect x={172} y={246} width={78} height={44} rx={20} fill={INK} />
          {sheep > 0 && (
            <g transform={`translate(262,${96 + sweatY})`} opacity={1 - sweatY / 60}>
              <path d="M0 -18 Q15 6 0 16 Q-15 6 0 -18 Z" fill="#7FC8F8" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
            </g>
          )}
          {proud > 0 && [0, 1, 2].map((k) => {
            const pos = [[22, 6], [284, 28], [150, -50]][k];
            const tw = 0.6 + 0.5 * Math.abs(Math.sin(t * 6 + k * 2));
            return <path key={k} transform={`translate(${pos[0]},${pos[1]}) scale(${tw * proud})`} d="M0 -20 L5 -5 L20 0 L5 5 L0 20 L-5 5 L-20 0 L-5 -5 Z" fill={K.yellow} stroke={INK} strokeWidth={4} strokeLinejoin="round" />;
          })}
          {shrug > 0.4 && (
            <g transform={`translate(-80,60) scale(${sp(t, faceAt + 0.2, { damping: 8 })})`}>
              <circle cx={0} cy={0} r={40} fill="#fff" stroke={INK} strokeWidth={6} />
              <text x={0} y={22} textAnchor="middle" fontFamily={FONT} fontWeight={700} fontSize={64} fill={K.purple}>?</text>
            </g>
          )}
        </g>
      </svg>
    </div>
  );
};

/* =====================================================================
   5. AUDITOR CLIPBOARD
   ===================================================================== */
export const Auditor: React.FC<{
  x: number; y: number; w: number; at: number; ticks?: number[]; hideAt?: number;
  tally?: { a: number; b: number }; // 0..1 fractions of the two tally rows (counting mode)
}> = ({ x, y, w, at, ticks = [], hideAt, tally }) => {
  const t = useT();
  if (t < at || (hideAt !== undefined && t > hideAt)) return null;
  const p = sp(t, at, { damping: 10, stiffness: 190 });
  const bob = Math.sin(t * 4.2) * 3;
  const bl = blink(t, 0.3, 3.3);
  const h = (w * 250) / 200;
  const rowY = [150, 196];
  // active tick dip (pen hand moves to the box)
  let dipRow = -1, dip = 0;
  ticks.forEach((tt, i) => { const d = t - tt; if (d > -0.15 && d < 0.55) { dipRow = i; dip = Math.sin(Math.min(1, Math.max(0, (d + 0.15) / 0.7)) * Math.PI); } });
  const jitter = tally ? Math.sin(t * 24) * 3 : 0;
  const hx = lerp(212, 150, dip), hy = dipRow >= 0 ? lerp(112, rowY[dipRow] + 8, dip) : 112 + jitter + (tally ? ((tally.a > 0 && tally.a < 1) || (tally.b > 0 && tally.b < 1) ? 30 : 0) : 0);
  const lookY = dip > 0 ? 3 : 0;
  const marks = (n: number, col: string, y: number) => Array.from({ length: n }).map((_, k) => (<line key={k} x1={46 + k * 8.5} x2={46 + k * 8.5} y1={y - 9} y2={y + 11} stroke={col} strokeWidth={4} strokeLinecap="round" />));
  return (
    <svg style={{ position: 'absolute', left: x, top: y + bob, transform: `scale(${0.4 + 0.6 * p}) rotate(${(1 - p) * 10}deg)`, transformOrigin: 'bottom center', opacity: Math.min(1, p * 2) }} width={w} height={h} viewBox="0 0 200 250" overflow="visible">
      {/* arms */}
      <g fill="none" strokeLinecap="round">
        <path d="M22 140 Q-6 170 -4 204" stroke={INK} strokeWidth={22} /><path d="M22 140 Q-6 170 -4 204" stroke={K.wood} strokeWidth={10} />
        <path d={`M178 140 Q ${lerp(214, 192, dip)} 150 ${hx} ${hy}`} stroke={INK} strokeWidth={22} /><path d={`M178 140 Q ${lerp(214, 192, dip)} 150 ${hx} ${hy}`} stroke={K.wood} strokeWidth={10} />
      </g>
      <circle cx={-4} cy={206} r={11} fill="#fff" stroke={INK} strokeWidth={5} />
      {/* board */}
      <rect x={18} y={18} width={164} height={222} rx={16} fill={K.wood} stroke={INK} strokeWidth={7} />
      <rect x={30} y={44} width={140} height={184} rx={8} fill="#fff" stroke={INK} strokeWidth={5} />
      <rect x={66} y={6} width={68} height={32} rx={10} fill="#C9CCE6" stroke={INK} strokeWidth={6} />
      <circle cx={100} cy={22} r={5} fill={INK} />
      {/* face */}
      <circle cx={74} cy={80} r={15} fill="#fff" stroke={INK} strokeWidth={5} /><circle cx={126} cy={80} r={15} fill="#fff" stroke={INK} strokeWidth={5} />
      <ellipse cx={76} cy={82 + lookY} rx={6} ry={Math.max(1, 6 * (1 - bl))} fill={INK} /><ellipse cx={128} cy={82 + lookY} rx={6} ry={Math.max(1, 6 * (1 - bl))} fill={INK} />
      <path d={dip > 0.3 || (tally ? true : false) ? 'M84 112 Q100 126 116 112' : 'M88 112 Q100 120 112 112'} stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" />
      {/* log rows */}
      {rowY.map((ry, i) => (
        <g key={i}>
          {tally ? null : <path d={`M44 ${ry} L${92 - i * 10} ${ry}`} stroke="#B9B7CC" strokeWidth={5} strokeLinecap="round" />}
          <rect x={138} y={ry - 13} width={26} height={26} rx={5} fill="#fff" stroke={INK} strokeWidth={4} />
          {ticks[i] !== undefined && t > ticks[i] + 0.1 && (
            <path d={`M142 ${ry} L149 ${ry + 8} L162 ${ry - 11}`} stroke={K.green} strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={32} strokeDashoffset={32 * (1 - ez(t, ticks[i] + 0.1, ticks[i] + 0.35))} />
          )}
        </g>
      ))}
      {tally && (<><g>{marks(Math.round(tally.a * 7), K.orange, rowY[0])}</g><g>{marks(Math.round(tally.b * 10), K.purple, rowY[1])}</g></>)}
      {/* pen */}
      <line x1={hx} y1={hy} x2={hx + 14} y2={hy + 20} stroke={INK} strokeWidth={6} strokeLinecap="round" />
      <circle cx={hx} cy={hy} r={10} fill="#fff" stroke={INK} strokeWidth={5} />
      <rect x={52} y={238} width={30} height={14} rx={6} fill={INK} /><rect x={118} y={238} width={30} height={14} rx={6} fill={INK} />
    </svg>
  );
};

/* =====================================================================
   6. PAPER-SLIDE WIPE (<= 8 frames total: 4 out + 4 in; overlay inside each Sequence)
   ===================================================================== */
export const PaperWipe: React.FC<{ first?: boolean; last?: boolean; W?: number }> = ({ first, last, W = 1920 }) => {
  const f = useCurrentFrame();
  const { durationInFrames: N } = useVideoConfig();
  let x: number | null = null;
  if (!first && f <= 4) x = Easing.in(Easing.quad)(f / 4) * (W + 80); // new scene: paper slides off to the right (f=0 fully covering)
  else if (!last && f >= N - 4) x = -(1 - (f - (N - 5)) / 4) * (W + 80); // old scene: paper slides in from the left, fully covering on the last frame
  if (x === null) return null;
  return (
    <AbsoluteFill style={{ zIndex: 100, pointerEvents: 'none' }}>
      <div
        style={{
          position: 'absolute', left: x, top: 0, width: W + 40, height: '100%', background: K.cream,
          backgroundImage: 'radial-gradient(circle, rgba(31,35,64,0.13) 2.4px, transparent 2.9px)', backgroundSize: '38px 38px', backgroundPosition: '19px 19px',
          borderRight: `14px solid ${INK}`, boxShadow: `18px 0 0 ${K.orange}`,
        }}
      />
    </AbsoluteFill>
  );
};
