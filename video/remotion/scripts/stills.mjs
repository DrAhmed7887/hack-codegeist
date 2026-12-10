#!/usr/bin/env node
// QA stills: bundle once, render the in / peak / settled frame of every shot
// (plus any extra frames passed as args) to out/qa/f<frame>.png, then make a
// 640x360 phone-size copy of each (out/qa/phone/).
// Usage: node scripts/stills.mjs [frame ...]   (no args = all shots)
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out', 'qa');
fs.mkdirSync(path.join(OUT, 'phone'), { recursive: true });
const tl = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'timeline.json'), 'utf8'));

let frames = process.argv.slice(2).map(Number).filter((n) => Number.isFinite(n));
if (!frames.length) {
  for (const s of Object.values(tl.shots)) {
    frames.push(s.from + 6, s.from + Math.round(s.duration * 0.5), s.from + s.duration - 8);
    for (const seg of s.segments || []) frames.push(seg.start + 20);
  }
}
frames = [...new Set(frames)].sort((a, b) => a - b);

const serveUrl = await bundle({ entryPoint: path.join(ROOT, 'src', 'index.ts') });
const composition = await selectComposition({ serveUrl, id: 'RecallRouterDemo', inputProps: { bgm: true } });
for (const frame of frames) {
  const output = path.join(OUT, `f${String(frame).padStart(4, '0')}.png`);
  await renderStill({ composition, serveUrl, output, frame, inputProps: { bgm: true }, chromiumOptions: { gl: 'angle' } });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', output, '-vf', 'scale=640:360', path.join(OUT, 'phone', path.basename(output))]);
  console.log('still', frame);
}
