# RecallRouter demo film: build notes (v2, Remotion)

- **Output:** `video/RecallRouter_Demo.mp4` (untracked, gitignored). Drive copy: hackathon Drive folder `2026-12-codegeist/video/RecallRouter_Demo.mp4` (identical sha256).
- **SHA-256:** `2147c45ebc04f6bba085d7515080bf33fe3bfd620a6b25c8cc9df119aaac7723`
- **Size / duration:** 19,612,822 B, 169.2 s (cap 180 s; Devpost limit 5:00)
- **Video:** H.264 High, 1920x1080, yuv420p, 30/1 fps CFR, CRF 17, +faststart
- **Audio:** AAC LC, 48 kHz stereo, 192 kb/s, two-pass loudnorm (I=-16, TP=-1.5, LRA=11, linear)
- **No-BGM version:** `video/remotion/out/RecallRouter_Demo_noBGM.mp4` (same timeline and mastering, SFX kept)
- **Old film:** archived, not deleted: `video/archive/RecallRouter_Demo_v1_static.mp4` and Drive `video/archive/RecallRouter_Demo_v1_static.mp4`

## Verification (raw output in `video/remotion/qa/verification.txt`)

| Check | Result |
|---|---|
| ffprobe | h264 High 1920x1080 yuv420p 30/1; aac LC 48000 Hz 2 ch; duration 169.200000 |
| blackdetect d=0.1 pix_th=0.10 | 0 intervals |
| loudnorm summary | Input Integrated -16.0 LUFS, Input True Peak -1.4 dBTP, Input LRA 3.7 LU |
| music bed alone | -44.3 LUFS vs -22.9 LUFS voice+SFX mix (about 21 LU under) |
| `npx tsc --noEmit` (video/remotion) | clean |
| root `npm test` | Test Files 6 passed (6), Tests 65 passed (65) |

## How it was built

1. `web/demo.html` bug is fixed in source (commit 6df0c90: `h()` flattens array children), so the Rovo Biomed checklist renders with no Playwright shim. Captures use no init scripts and fail on any page error.
2. `video/remotion/scripts/capture.mjs` serves `web/` on 127.0.0.1 (ephemeral port), drives the real UI from a fresh reload per state and writes full-page 2x textures, 4x element crops and `src/layout.json` (element boxes, text-mark boxes). 0 page errors.
3. `scripts/beats.py` holds the hand-written captions and the spoken text; `scripts/gen_voice.py` checks `/v1/user/subscription` first, then synthesizes one ElevenLabs request per beat (word timestamps); `scripts/build_audio.py` builds `narration_master.wav` and `src/timeline.json` (atempo 1.06). Shot lengths, caption windows and every reveal come from those word timings.
4. `src/Main.tsx` holds the declarative SHOTS / TITLE_CARDS / CAPTIONS / SFX tables (template structure from hack-whitecircle-halo/video-remotion). Components in `src/lib/` (PageCam, PaperTitleCard, FlashCut, Caption, DigitRoll) are copied from the template and re-skinned with the demo.html tokens.
5. `npx remotion render src/index.ts RecallRouterDemo out/RecallRouter_Demo_raw.mp4 --crf=17 --pixel-format=yuv420p` (and `--props=props-nobgm.json`), then `scripts/master.sh <raw> <out>`.
6. QA: `scripts/stills.mjs` stills + 640x360 copies, contact sheet, `qa/DIRECTOR_REVIEW_v1.md` -> fixes -> `qa/DIRECTOR_REVIEW_v2.md` (no BLOCKING, no open WEAKENING).

## Scene table

| Time | Scene | What is on screen |
|---|---|---|
| 0:00-0:12.5 | Cold open | Real `code_info` of Class I recall Z-0135-2026 (HIBC string); "Identifiers buried in free text."; 5,096 openFDA device recalls, Jan 2025 to Nov 2026 |
| 0:12.5-0:23.8 | Name + audience | Live demo hero (Buyer: the Hospital Biomedical Engineering Manager), camera move to the live draft queue, Z-2699-2026 row |
| 0:23.8-0:25.8 | Title card | "Nothing reaches Jira unapproved." |
| 0:25.8-0:51.4 | Refusal | Click "Attempt Unapproved Escalation" -> BLOCKED (approver_required); audit entry; click "Attempt Unverified Product-Code Escalation" -> BLOCKED (manual_identity_verification_required); 216 offline drafts from 200 real recalls, 0 Jira issues created automatically |
| 0:51.4-0:53.3 | Title card | "Code decides. Rovo explains." |
| 0:53.3-1:15.3 | Rovo | Queue (P1 lozenges), Z-2699-2026 P1-same-day udi_di_exact, UDI-DI 10850061082029, Explain with Rovo Action -> rovo:agent explain-recall-match box and 5-item Biomed checklist; 0 Forge LLM calls |
| 1:15.3-1:17.2 | Title card | "Every identifier, from messy text." |
| 1:17.2-1:41.2 | Extraction | Z-2698-2026 `UDI-DI/GTIN:`, Z-1411-2025 `UID/DI`, Z-0135-2026 `+B962CRX1200`, counter-case Z-0811-2026 `UDI-DI: None;` -> none; fixed key order udi_di_exact > catalog_or_model_exact > product_code_and_firm (weak, never auto-routed) |
| 1:41.2-1:57.0 | Approval | Approver "J. Doe, biomed eng. (demo)" (fictional) -> Approve -> "Jira DEMO-1 drafted ... POST /rest/api/3/issue" + ADF `description` doc; badge "Offline harness · live Forge deploy pending" |
| 1:57.0-1:58.9 | Title card | "Checked against hand labels." |
| 1:58.9-2:19.7 | Proof | 26/26 (dev set, tuned on it), 35/35, 13/15 (untuned blind holdout), 0 false matches, 65/65 tests, each with its source file |
| 2:19.7-2:36.7 | Limit | Blind-holdout Z-9005-2026 `Device Identifier (DI):` -> UDI-DI none; Z-9007-2026 `Cat. No.` -> Catalog none; synthetic holdout + 500-asset fleet; rules pending clinical sign-off; offline harness, live Atlassian Cloud deploy pending |
| 2:36.7-2:49.2 | End card | RecallRouter; 35/35 · 13/15 untuned blind holdout · 0 false matches; github.com/DrAhmed7887/hack-codegeist; web/demo.html opens offline, no keys (held 2.6 s after the last word) |

## Every on-screen number and its source

| Number | File | Key |
|---|---|---|
| 5,096 device recalls (2025-01-01..2026-11-01) | `CLAIMS.md` | claim 1 |
| 216 drafts, 200 recalls | `eval/results/eval_v1.json` | `safety.poll_1.drafts_created`, `safety.poll_1.recalls_fetched` |
| 0 Jira issues auto-created | `eval/results/eval_v1.json` | `safety.jira_issues_created_total`, `safety.unapproved_auto_escalations` |
| 0 Forge LLM calls | `CLAIMS.md` | claim 8 |
| 26/26 (dev set) | `eval/results/eval_v1.json` | `extraction_sample30.udi_di_record_level` (tp 26, fn 0) |
| 35/35 | `eval/results/eval_v1.json` | `matching_independent.cases_passed` / `cases_total` |
| 13/15 (untuned blind holdout) | `eval/results/holdout_v1.json` | `matching_blind_holdout.cases_passed` / `cases_total` |
| 0 false matches | both files | `matching_independent.false_matches`, `matching_blind_holdout.false_matches` |
| 65/65 tests, 6 files | `npm test` | "Tests 65 passed (65)" |
| 500-asset fleet, 230 recalls, 453 drafts | `CLAIMS.md` claim 10, live page text | `data/inventory.json`, `web/demo_data.js` |
| Misses: Device Identifier (DI):, Cat. No. | `eval/results/holdout_v1.json` | `extraction_blind_holdout.real_misses_and_false_positives` (Z-9005-2026, Z-9007-2026), `matching_blind_holdout.real_matching_misses` (BH05, BH07) |

Full list with STORYBOARD cues: `video/remotion/STORYBOARD.md`.

## Audio provenance

- Voice: ElevenLabs Eric (`cjVigY5qzO86Huf0OWal`), `eleven_multilingual_v2`, 9 requests, 2,315 characters requested. Quota (counts only, `public/audio/narration/quota_log.json`): before 2,193 / 171,314, settled after 3,211 / 171,314 (billed delta 1,018); `can_extend_character_limit=false`, `allowed_to_extend_character_limit=false` before and after; no overage possible. The key was read from the macOS Keychain and never printed or written.
- Music: Mixkit "Cat Walk" (Arulo), Mixkit Stock Music Free License.
- SFX: Mixkit click-camera, transition-soft, swoosh-quick, whoosh-fast, impact-cine (Mixkit SFX Free License). Details: `video/remotion/public/audio/ATTRIBUTION.md`.

## Still pending (human)

Live Forge deploy (`forge login`, `forge register`, `forge deploy`, `forge install`), clinical sign-off of `rules/match_rules.json`, review and YouTube upload of this film. Until the deploy, every Jira/Rovo scene is the offline harness and the film says so on screen.
