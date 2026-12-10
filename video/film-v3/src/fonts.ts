import { useEffect, useState } from 'react';
import { continueRender, delayRender, staticFile } from 'remotion';

export const useFonts = () => {
  const [h] = useState(() => delayRender('fonts'));
  useEffect(() => {
    const f1 = new FontFace('Fredoka', `url(${staticFile('fonts/Fredoka.ttf')})`, { weight: '300 700' });
    const f2 = new FontFace('JetBrains Mono', `url(${staticFile('fonts/JetBrainsMono-var.woff2')})`, { weight: '100 800' });
    Promise.all([f1.load(), f2.load()])
      .then((fs) => { fs.forEach((f) => (document as any).fonts.add(f)); continueRender(h); })
      .catch(() => continueRender(h));
  }, [h]);
};
