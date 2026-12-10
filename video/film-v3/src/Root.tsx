import React from 'react';
import { Composition } from 'remotion';
import { RecallFilm } from './Film';
import { FILM_FRAMES, FPS } from './theme';

export const RemotionRoot: React.FC = () => (
  <Composition id="RecallFilmV3" component={RecallFilm} durationInFrames={FILM_FRAMES} fps={FPS} width={1920} height={1080} />
);
