import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { T } from './tokens';

export type CamKey = { frame: number; cx: number; cy: number; zoom: number };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * 2D page camera over a real 2x/4x texture (adapted from the template PageCam /
 * PageCam1440). (cx, cy) is the page-space CSS point placed at screen (centerX,
 * centerY); zoom = output px per CSS px. LAYOUT-LEVEL zoom: the <img> box itself
 * is sized to w*zoom x h*zoom (no transform: scale), so Chromium rasterizes it at
 * output size and samples down from the hi-res texture -> crisp glyphs
 * (aesthetic rule Q2). Children are page-space overlays in CSS px; they sit in a
 * wrapper that uses the CSS `zoom` property so their strokes also stay sharp.
 */
export const PageCam: React.FC<{
  src: string;
  w: number;
  h: number;
  keys: CamKey[];
  centerX?: number;
  centerY?: number;
  opacity?: number;
  children?: React.ReactNode;
  clip?: { x: number; y: number; w: number; h: number }; // screen-space window
}> = ({ src, w, h, keys, centerX = 960, centerY = 470, opacity = 1, children, clip }) => {
  const frame = useCurrentFrame();
  let a = keys[0];
  let b = keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i++) {
    if (frame >= keys[i].frame && frame <= keys[i + 1].frame) {
      a = keys[i];
      b = keys[i + 1];
      break;
    }
  }
  if (frame < keys[0].frame) b = a;
  const t = a.frame === b.frame ? 1 : interpolate(frame, [a.frame, b.frame], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.45, 0, 0.2, 1),
  });
  const cx = lerp(a.cx, b.cx, t);
  const cy = lerp(a.cy, b.cy, t);
  const zoom = lerp(a.zoom, b.zoom, t);
  const left = centerX - cx * zoom;
  const top = centerY - cy * zoom;
  const inner = (
    <>
      <Img src={staticFile(src)} style={{ position: 'absolute', left, top, width: w * zoom, height: h * zoom }} />
      <div style={{ position: 'absolute', left, top, width: 0, height: 0 }}>
        <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, zoom }}>{children}</div>
      </div>
    </>
  );
  if (clip) {
    return (
      <AbsoluteFill style={{ opacity }}>
        <div style={{ position: 'absolute', left: clip.x, top: clip.y, width: clip.w, height: clip.h, overflow: 'hidden' }}>
          <div style={{ position: 'absolute', left: -clip.x, top: -clip.y, width: 1920, height: 1080 }}>{inner}</div>
        </div>
      </AbsoluteFill>
    );
  }
  return <AbsoluteFill style={{ opacity, overflow: 'hidden' }}>{inner}</AbsoluteFill>;
};

/** A real crop region shown as a framed panel: region (CSS px of the texture) at `zoom`, top-left at (x, y). */
export const Panel: React.FC<{
  src: string;
  tex: { w: number; h: number };
  region: { x: number; y: number; w: number; h: number };
  zoom: number;
  x: number;
  y: number;
  opacity?: number;
  children?: React.ReactNode;
}> = ({ src, tex, region, zoom, x, y, opacity = 1, children }) => (
  <div style={{ position: 'absolute', left: x, top: y, width: region.w * zoom, height: region.h * zoom, overflow: 'hidden', opacity, background: T.card }}>
    <Img src={staticFile(src)} style={{ position: 'absolute', left: -region.x * zoom, top: -region.y * zoom, width: tex.w * zoom, height: tex.h * zoom }} />
    <div style={{ position: 'absolute', left: -region.x * zoom, top: -region.y * zoom, width: 0, height: 0 }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: tex.w, height: tex.h, zoom }}>{children}</div>
    </div>
  </div>
);

/** Focus ring in page-space CSS px; grows in on `at`. */
export const Ring: React.FC<{ box: { x: number; y: number; w: number; h: number }; at: number; color?: string; pad?: number; fill?: string; until?: number }> = ({ box, at, color = T.accent, pad = 3, fill, until }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [at, at + 9], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.2, 0.75, 0.3, 1) });
  const out = until === undefined ? 1 : interpolate(frame, [until - 6, until], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  if (t <= 0 || out <= 0) return null;
  const s = 1.06 - 0.06 * t;
  return (
    <div
      style={{
        position: 'absolute',
        left: box.x - pad,
        top: box.y - pad,
        width: box.w + pad * 2,
        height: box.h + pad * 2,
        border: `1.6px solid ${color}`,
        borderRadius: 5,
        background: fill,
        boxShadow: `0 0 0 3px ${color}26`,
        opacity: t * out,
        transform: `scale(${s})`,
        mixBlendMode: fill ? 'multiply' : undefined,
      }}
    />
  );
};

/** Click indicator: ring around the button + a soft expanding pulse at its centre. */
export const Click: React.FC<{ box: { x: number; y: number; w: number; h: number }; at: number }> = ({ box, at }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [at, at + 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const show = frame >= at - 10 && frame <= at + 24;
  if (!show) return null;
  const pre = interpolate(frame, [at - 10, at], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const cx = box.x + Math.min(box.w * 0.5, 60);
  const cy = box.y + box.h / 2;
  return (
    <>
      <div style={{ position: 'absolute', left: box.x - 3, top: box.y - 3, width: box.w + 6, height: box.h + 6, borderRadius: 8, border: `1.6px solid ${T.accent}`, opacity: pre * (1 - p * 0.6) }} />
      <div
        style={{
          position: 'absolute',
          left: cx - 6 - p * 18,
          top: cy - 6 - p * 18,
          width: 12 + p * 36,
          height: 12 + p * 36,
          borderRadius: '50%',
          background: T.accent,
          opacity: frame >= at ? 0.45 * (1 - p) : 0,
        }}
      />
    </>
  );
};

/** Solid cover in page-space CSS px that fades out at `at` (used to reveal captured content on the spoken cue). */
export const Cover: React.FC<{ box: { x: number; y: number; w: number; h: number }; at: number; color?: string; wipe?: number }> = ({ box, at, color = T.bg, wipe }) => {
  const frame = useCurrentFrame();
  if (wipe) {
    const t = interpolate(frame, [at, at + wipe], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    if (t >= 1) return null;
    return <div style={{ position: 'absolute', left: box.x + box.w * t, top: box.y, width: box.w * (1 - t), height: box.h, background: color }} />;
  }
  const o = interpolate(frame, [at, at + 8], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  if (o <= 0) return null;
  return <div style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, background: color, opacity: o }} />;
};
