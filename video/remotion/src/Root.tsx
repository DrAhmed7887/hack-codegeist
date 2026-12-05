import React from 'react';
import { Composition, Still } from 'remotion';
import { RecallRouterMain, TOTAL } from './Main';
import { Gallery01, Gallery02, Gallery03, Thumbnail } from './stills/Stills';

// Stills are laid out at 1200x800 CSS px; gallery files and the 2400x1600
// thumbnail are rendered with --scale=2 (see video/assets/README.md).
export const Root: React.FC = () => (
  <>
    <Composition
      id="RecallRouterDemo"
      component={RecallRouterMain}
      defaultProps={{ bgm: true }}
      durationInFrames={TOTAL}
      fps={30}
      width={1920}
      height={1080}
    />
    <Still id="Thumbnail" component={Thumbnail} width={1200} height={800} />
    <Still id="Gallery01" component={Gallery01} width={1200} height={800} />
    <Still id="Gallery02" component={Gallery02} width={1200} height={800} />
    <Still id="Gallery03" component={Gallery03} width={1200} height={800} />
  </>
);
