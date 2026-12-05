import React from 'react';
import { Composition } from 'remotion';
import { RecallRouterMain, TOTAL } from './Main';

export const Root: React.FC = () => (
  <Composition
    id="RecallRouterDemo"
    component={RecallRouterMain}
    defaultProps={{ bgm: true }}
    durationInFrames={TOTAL}
    fps={30}
    width={1920}
    height={1080}
  />
);
