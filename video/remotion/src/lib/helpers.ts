import { Easing, interpolate } from 'remotion';
import timeline from '../timeline.json';
import layout from '../layout.json';

export type Seg = { cap: string; start: number; end: number; words: { w: string; f: number }[] };
type ShotT = { from: number; duration: number; segments?: Seg[] };
export const TL = timeline as unknown as { fps: number; total: number; shots: Record<string, ShotT>; captions: { from: number; duration: number; text: string; shot: string }[] };
export const LAYOUT = layout as any;

/** Segment start, relative to its shot. */
export const segAt = (shot: string, i: number) => {
  const s = TL.shots[shot];
  return s.segments![i].start - s.from;
};
/** Word onset, relative to its shot. */
export const wordAt = (shot: string, i: number, w: number) => {
  const s = TL.shots[shot];
  return s.segments![i].words[w].f - s.from;
};
export const shotLen = (shot: string) => TL.shots[shot].duration;

const EASE = Easing.bezier(0.2, 0.75, 0.3, 1);
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** 0 -> 1 over `dur` frames from `at`. */
export const rise = (frame: number, at: number, dur = 10) => interpolate(frame, [at, at + dur], [0, 1], { ...clamp, easing: EASE });
/** Visibility window with cross-dissolve edges. */
export const win = (frame: number, a: number, b: number, fade = 8) =>
  Math.min(interpolate(frame, [a, a + fade], [0, 1], clamp), interpolate(frame, [b - fade, b], [1, 0], clamp));

/** "*word*" marks the single accent word (template parseWords). */
export const parseWords = (text: string): { text: string; accent?: boolean }[] =>
  text
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const m = w.match(/^\*(.+)\*([.,]?)$/);
      return m ? { text: m[1] + m[2], accent: true } : { text: w };
    });

/** Playback window for SFX (template sfxDuration): short one-shots get 60f. */
export const sfxDuration = (s: { src: string }) => (s.src === 'impact-cine.mp3' ? 90 : 60);

export const crop = (name: string) => LAYOUT.crops[name] as { w: number; h: number; scale: number; sub: Record<string, Box>; marks?: Record<string, Box[]> };
export const page = (name: string) => LAYOUT.pages[name] as { w: number; h: number; scale: number; elements: Record<string, Box> };
export type Box = { x: number; y: number; w: number; h: number };
