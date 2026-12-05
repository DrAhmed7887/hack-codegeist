import React from 'react';
import { AbsoluteFill, Audio, interpolate, Sequence, staticFile } from 'remotion';
import { TL, parseWords, segAt, sfxDuration, wordAt } from './lib/helpers';
import { PaperTitleCard } from './lib/PaperTitleCard';
import { FlashCut } from './lib/FlashCut';
import { Caption } from './lib/Caption';
import { T } from './lib/tokens';
import { SceneCold } from './scenes/SceneCold';
import { SceneName } from './scenes/SceneName';
import { SceneRefusal } from './scenes/SceneRefusal';
import { SceneRovo } from './scenes/SceneRovo';
import { SceneExtract } from './scenes/SceneExtract';
import { SceneApprove } from './scenes/SceneApprove';
import { SceneProof } from './scenes/SceneProof';
import { SceneLimit } from './scenes/SceneLimit';
import { SceneEnd } from './scenes/SceneEnd';

// Single source of truth: shot windows come from src/timeline.json, which
// scripts/build_audio.py derives from the ElevenLabs word timestamps.
export const SHOTS = TL.shots;
export const TOTAL = TL.total;

export const TITLE_CARDS: Record<string, string> = {
  card1: 'Nothing reaches Jira *unapproved.*',
  card2: 'Code *decides.* Rovo explains.',
  card3: 'Every identifier, from *messy* text.',
  card4: 'Checked against *hand* labels.',
};

const SCENES: [string, React.FC][] = [
  ['b01_cold', SceneCold],
  ['b02_name', SceneName],
  ['b03_refusal', SceneRefusal],
  ['b04_rovo', SceneRovo],
  ['b05_extract', SceneExtract],
  ['b06_approve', SceneApprove],
  ['b07_proof', SceneProof],
  ['b08_limit', SceneLimit],
  ['b09_close', SceneEnd],
];

// Hard cuts into a new scene get a FlashCut (from = cut - 5, 10f). Cuts into
// title cards stay plain (the card's own letterpress entry carries them).
export const FLASH_CUTS = ['b02_name', 'b03_refusal', 'b04_rovo', 'b05_extract', 'b06_approve', 'b07_proof', 'b08_limit', 'b09_close'].map((k) => SHOTS[k].from);

// Captions: hand-written text, windows from word timestamps; none on title cards or the end card.
export const CAPTIONS = TL.captions.filter((c) => c.shot !== 'b09_close');

const at = (shot: string, rel: number) => SHOTS[shot].from + rel;

// Declarative SFX table (Mixkit-verified files only, see public/audio/ATTRIBUTION.md).
export const SFX: { from: number; src: string; volume: number }[] = [
  // title cards: same element, same sound
  ...['card1', 'card2', 'card3', 'card4'].map((k) => ({ from: SHOTS[k].from, src: 'swoosh-quick.mp3', volume: 0.32 })),
  // camera move 1 (hero -> queue)
  { from: at('b02_name', wordAt('b02_name', 1, 0)), src: 'whoosh-fast.mp3', volume: 0.16 },
  // the four real button clicks
  { from: at('b03_refusal', segAt('b03_refusal', 2) - 12), src: 'click-camera.mp3', volume: 0.42 },
  { from: at('b03_refusal', segAt('b03_refusal', 5) - 12), src: 'click-camera.mp3', volume: 0.42 },
  { from: at('b04_rovo', wordAt('b04_rovo', 3, 5) - 4), src: 'click-camera.mp3', volume: 0.38 },
  { from: at('b06_approve', wordAt('b06_approve', 1, 6) + 2), src: 'click-camera.mp3', volume: 0.38 },
  // camera move 2 (Rovo box -> checklist) and the pull-back on the audit log
  { from: at('b04_rovo', segAt('b04_rovo', 5)), src: 'transition-soft.mp3', volume: 0.14 },
  { from: at('b03_refusal', segAt('b03_refusal', 6)), src: 'transition-soft.mp3', volume: 0.14 },
  // end card wordmark lands
  { from: at('b09_close', wordAt('b09_close', 0, 0)), src: 'impact-cine.mp3', volume: 0.22 },
];

const CARD_KEYS = ['card1', 'card2', 'card3', 'card4'];

/** Music bed gain per frame: about -24 dB under the voice, a little higher on cards and the end card tail. */
const bedGain = (f: number) => {
  const base = 0.022;
  const lift = 0.05;
  let g = base;
  for (const k of CARD_KEYS) {
    const s = SHOTS[k];
    g = Math.max(g, interpolate(f, [s.from - 6, s.from + 6, s.from + s.duration - 8, s.from + s.duration + 4], [base, lift, lift, base], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
  }
  const endTail = SHOTS.b09_close.segments![1].end + 6;
  g = Math.max(g, interpolate(f, [endTail, endTail + 12], [base, lift], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
  const fadeIn = interpolate(f, [0, 30], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const fadeOut = interpolate(f, [TOTAL - 40, TOTAL - 2], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return g * fadeIn * fadeOut;
};

// The 124 s track is split so its one restart falls inside the silent card4.
const BGM_SEAM = SHOTS.card4.from + 29;
const BGM_LEAD_S = 124 - BGM_SEAM / 30 - 0.2;

export const RecallRouterMain: React.FC<{ bgm?: boolean }> = ({ bgm = true }) => (
  <AbsoluteFill style={{ backgroundColor: T.bg }}>
    {SCENES.map(([k, C]) => (
      <Sequence key={k} from={SHOTS[k].from} durationInFrames={SHOTS[k].duration} name={k}>
        <C />
      </Sequence>
    ))}
    {CARD_KEYS.map((k) => (
      <Sequence key={k} from={SHOTS[k].from} durationInFrames={SHOTS[k].duration} name={k}>
        <PaperTitleCard duration={SHOTS[k].duration} words={parseWords(TITLE_CARDS[k])} />
      </Sequence>
    ))}
    {FLASH_CUTS.map((cut) => (
      <Sequence key={`fc-${cut}`} from={cut - 5} durationInFrames={10} name="flash-cut">
        <FlashCut duration={10} />
      </Sequence>
    ))}
    {CAPTIONS.map((c) => (
      <Sequence key={`cap-${c.from}`} from={c.from} durationInFrames={c.duration} name="caption">
        <Caption text={c.text} duration={c.duration} />
      </Sequence>
    ))}

    <Audio src={staticFile('audio/narration/narration_master.flac')} volume={1} />
    {bgm ? (
      <>
        <Sequence from={0} durationInFrames={BGM_SEAM} name="bgm-a">
          <Audio src={staticFile('audio/bgm-cat-walk.mp3')} trimBefore={Math.round(Math.max(0, BGM_LEAD_S) * 30)} volume={(f) => bedGain(f) * interpolate(f, [BGM_SEAM - 10, BGM_SEAM], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} />
        </Sequence>
        <Sequence from={BGM_SEAM} durationInFrames={TOTAL - BGM_SEAM} name="bgm-b">
          <Audio src={staticFile('audio/bgm-cat-walk.mp3')} volume={(f) => bedGain(f + BGM_SEAM) * interpolate(f, [0, 10], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} />
        </Sequence>
      </>
    ) : null}
    {SFX.map((s, i) => (
      <Sequence key={`sfx-${i}`} from={s.from} durationInFrames={sfxDuration(s)} name={`sfx ${s.src}`}>
        <Audio src={staticFile(`audio/sfx/${s.src}`)} volume={s.volume} />
      </Sequence>
    ))}
  </AbsoluteFill>
);
