import data from './timeline.json';

export const D: any = data;
export const FPS: number = data.fps;
export const FILM_FRAMES: number = data.totalFrames;

export const K = {
  cream: '#FBF1DC',
  ink: '#1F2340',
  red: '#F2505D',
  orange: '#F7A21B',
  yellow: '#FFD84D',
  blue: '#2F6DB5',
  jira: '#0C66E4',
  purple: '#7B61FF',
  green: '#2BB673',
  grey: '#6B6A86',
  white: '#FFFFFF',
  skin: '#C98B62',
  hair: '#2E2A3A',
  scrubs: '#2FB7A6',
  wood: '#B97A4B',
};
export const FONT = "'Fredoka', 'Baloo 2', system-ui, sans-serif";
export const MONO = "'JetBrains Mono', ui-monospace, Menlo, monospace";

export const scene = (id: string) => D.scenes.find((s: any) => s.id === id);
const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9\-']/g, '');
/** start time (s, scene-local) of the nth occurrence of a spoken word (raw ElevenLabs token) */
export const W = (id: string, word: string, nth = 0): number => {
  const ws = scene(id).rawWords.filter((w: any) => norm(w.w) === norm(word));
  if (!ws[nth]) throw new Error(`word ${word}#${nth} not in ${id}`);
  return ws[nth].start;
};
