import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { crop, page, win, wordAt } from '../lib/helpers';
import { PageCam, Panel, Ring } from '../lib/PageCam';
import { T } from '../lib/tokens';

// 12.5-23.8 s: name it + name the audience over the live demo hero, then camera
// move 1 (hero -> live draft queue) on "matches".
export const SceneName: React.FC = () => {
  const f = useCurrentFrame();
  const hero = crop('hero');
  const pg = page('full_queue');
  const row = pg.elements.row;
  const zoomH = 2.4;
  const heroTop = 300;
  const region = { x: 0, y: 0, w: 790, h: 124 };
  const moveAt = wordAt('b02_name', 1, 0); // "It matches..."
  const heroCy = pg.elements.hero.y + (470 - heroTop) / zoomH;
  const heroCx = pg.elements.hero.x + region.w / 2;
  return (
    <AbsoluteFill style={{ background: T.bg }}>
      <PageCam
        src="textures/full_queue.png"
        w={pg.w}
        h={pg.h}
        opacity={win(f, moveAt - 6, 100000, 6)}
        keys={[
          { frame: moveAt, cx: heroCx, cy: heroCy, zoom: zoomH },
          { frame: moveAt + 46, cx: 415, cy: 860, zoom: 2.0 },
        ]}
      >
        <Ring box={row} at={wordAt('b02_name', 1, 6)} pad={2} />
      </PageCam>
      <Panel
        src="textures/hero.png"
        tex={hero}
        region={region}
        zoom={zoomH}
        x={(1920 - region.w * zoomH) / 2}
        y={heroTop}
        opacity={win(f, -10, moveAt + 2, 8)}
      />
      {/* soft right-edge fade: the hero sentence continues beyond the framed crop */}
      <div style={{ position: 'absolute', right: 0, top: heroTop, width: 220, height: region.h * zoomH, background: `linear-gradient(to right, rgba(248,250,252,0), ${T.bg} 85%)`, opacity: win(f, -10, moveAt + 2, 8) }} />
    </AbsoluteFill>
  );
};
