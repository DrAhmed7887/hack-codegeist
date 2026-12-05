# Devpost thumbnail and gallery

All five PNGs are Remotion still compositions (`video/remotion/src/stills/Stills.tsx`, registered in `src/Root.tsx`). Every UI pixel is a real `web/demo.html` element crop captured at 4x by `video/remotion/scripts/capture.mjs` (no shims, 0 page errors). Each crop is drawn at or below its native size, so nothing is upscaled. The only hand-set text is the wordmark, the title bands and the thumbnail proof tiles; their numbers come from `eval/results/eval_v1.json` and `eval/results/holdout_v1.json`.

| File | Size | Content and source |
|---|---|---|
| `devpost_thumbnail_1200x800.png` | 1200x800 (3:2, native composition) | Wordmark; real `BLOCKED (approver_required)` alert (`textures/blocked1.png`); proof tiles **35/35** matching cases, scoped INDEPENDENT GOLD SET (`eval_v1.json` `matching_independent.cases_passed` / `cases_total`), and **0** false matches, scoped INDEPENDENT + BLIND (`eval_v1.json` `matching_independent.false_matches`, `holdout_v1.json` `matching_blind_holdout.false_matches`; the legacy circular sanity check in `eval_v1.json` is not part of either benchmark). The top-right area (x > 820, y < 210) is empty for the Devpost overlay. |
| `devpost_thumbnail_2400x1600.png` | 2400x1600 | Same composition rendered with `--scale=2` |
| `gallery_01_safety_blocked.png` | 2400x1600 | Both refusals, `BLOCKED (approver_required)` and `BLOCKED (manual_identity_verification_required)`, plus the append-only audit log (`textures/blocked1.png`, `blocked2.png`, `audit_b2.png`) |
| `gallery_02_rovo_checklist.png` | 2400x1600 | Draft queue around the selected `Z-2699-2026` `udi_di_exact` row, its draft detail, and the `rovo:agent` `explain-recall-match` output with the 5-item Biomed checklist (`textures/queue.png`, `detail_rovo.png`, `rovo.png`) |
| `gallery_03_extraction_jira_adf.png` | 2400x1600 | Real openFDA record `Z-2698-2026` `code_info`, the extracted identifiers, and the Jira `POST /rest/api/3/issue` request with its ADF description (`textures/sec2_Z-2698-2026.png`, `out_Z-2698-2026.png`, `jira_top.png`, `jira_adf.png`) |

## Rebuild

```sh
cd video/remotion
npm ci
npm run capture   # only if web/demo.html changed; rewrites public/textures + src/layout.json
npx remotion still src/index.ts Thumbnail ../assets/devpost_thumbnail_1200x800.png --frame=0
npx remotion still src/index.ts Thumbnail ../assets/devpost_thumbnail_2400x1600.png --frame=0 --scale=2
npx remotion still src/index.ts Gallery01 ../assets/gallery_01_safety_blocked.png --frame=0 --scale=2
npx remotion still src/index.ts Gallery02 ../assets/gallery_02_rovo_checklist.png --frame=0 --scale=2
npx remotion still src/index.ts Gallery03 ../assets/gallery_03_extraction_jira_adf.png --frame=0 --scale=2
```

## Visual QA

Each file was viewed at full size and downscaled (thumbnail at 300x200, gallery at 800x533). The text is sharp. Nothing is clipped except where the real page clips it: the Jira `summary` and ADF `text` lines run past the right edge of the scrolling `<pre>` in `web/demo.html`. The thumbnail's top-right corner is clear. No email address, token, bookmark or browser chrome is visible. All data shown is the synthetic 500-asset fleet or public openFDA records.

Suggested Devpost captions keep the scope explicit: offline `web/demo.html` harness (live Forge deploy pending); the blind holdout is a 15-record synthetic, untuned set (`eval/blind_holdout.json`).
