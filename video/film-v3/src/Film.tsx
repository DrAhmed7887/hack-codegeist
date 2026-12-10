import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { D, FILM_FRAMES, FPS, K } from './theme';
import { Caption, Chip, Stage } from './ui';
import { SCENES } from './scenes';
import { useFonts } from './fonts';
import { PaperWipe } from './characters';

const CHIP_COLORS: Record<string, string> = { s1: K.red, s2: K.orange, s3: K.green, s4: K.jira, s5: K.purple, s6: K.blue, s7: K.red, s8: K.green };
const SCENE_TINTS: Record<string, string> = { s1: '#FDEEEB', s2: K.cream, s3: '#E4F8EE', s4: '#E9EFFA', s5: '#F4F0FE', s6: K.cream, s7: '#FDEEEB', s8: '#E4F8EE' };

const Progress: React.FC = () => {
  const f = useCurrentFrame();
  return <div style={{ position: 'absolute', left: 0, bottom: 0, height: 6, width: `${(f / FILM_FRAMES) * 100}%`, background: K.orange, zIndex: 200 }} />;
};

export const RecallFilm: React.FC = () => {
  useFonts();
  return (
    <AbsoluteFill style={{ background: K.cream }}>
      {D.scenes.map((s: any, idx: number) => {
        const Sc = SCENES[s.id];
        return (
          <Sequence key={s.id} from={s.from} durationInFrames={s.frames}>
            <Stage tint={SCENE_TINTS[s.id]}>
              <Sc />
              <Chip label={s.chip} title={s.title} color={CHIP_COLORS[s.id]} />
              <Caption caps={s.captions} />
              <PaperWipe first={idx === 0} last={idx === D.scenes.length - 1} />
            </Stage>
            <Sequence from={Math.round(s.voiceAt * FPS)} layout="none">
              <Audio src={staticFile(s.audio)} />
            </Sequence>
          </Sequence>
        );
      })}
      <Progress />
    </AbsoluteFill>
  );
};
