# RecallRouter demo film: design spec

Mode: video-shotcraft **autonomous free creation** on the structure of the
`hack-whitecircle-halo/video-remotion` (LabelGuard) template: PageCam over real
2x/4x page textures, PaperTitleCard breathers, FlashCut on hard cuts, and
declarative SHOTS / CAPTIONS / SFX tables in `src/Main.tsx`. The user picked this
pipeline; no stage waits for confirmation. Decisions are recorded here.

## Story spine (video-director section 1)

1. **Viewer and belief.** A Codegeist judge on demo forty-something believes
   this is another AI wrapper that acts on medical devices by itself.
2. **The one thing to remember.** It refuses to act without a named human, and
   its matches are checked against hand labels.
3. **Centre of gravity.** The on-screen `BLOCKED (approver_required)` and
   `BLOCKED (manual_identity_verification_required)` alerts, then the
   outside-checkable numbers with their source files.

## Visual language (from `web/demo.html` tokens, nothing invented)

| Token | Value | Use in the film |
|---|---|---|
| bg | `#f8fafc` | every scene background, title-card paper |
| card | `#ffffff` + 2px `#1f2937` border, radius 8 | proof tiles, end card panels (same as demo `.tile`) |
| ink / muted | `#111827` / `#374151` | all type |
| accent | `#0b4f9c` | the one accent word per title card, focus rings, key-order ladder |
| bad / badbg | `#9b1c1c` / `#fde8e8` | ONLY the captured BLOCKED alerts (never decorative) |
| ok / okbg | `#14532d` / `#dcfce7` | ONLY the captured Rovo / Jira "ok" boxes |
| warn / warnbg | `#7c2d12` / `#ffedd5` | weak key, "offline harness" and limit badges (demo uses warn for weak/pending) |
| font | `system-ui` (SF Pro at render) | titles, captions, numbers |
| mono | `ui-monospace, Menlo` | source-file footnotes, key names |

Template components were copied and re-skinned: PaperTitleCard (serif amber ->
system-ui bold ink + accent blue), FlashCut (warm white -> cool `#f8fafc` bloom),
Caption (uppercase mono strip -> sentence-case 50 px system-ui on an ink plate),
DigitRoll (tabular system-ui). The template's textures and LabelGuard scenes were
not copied.

## Legibility rules applied

- Textures: full pages at deviceScaleFactor 2, hero evidence crops at 4. The
  camera (`src/lib/PageCam.tsx`) sizes the image box itself (layout-level
  zoom, no `transform: scale`), so Chromium samples down from the 4x source.
  Display zoom never exceeds the texture scale (2.0 for full pages, 4.0 for crops).
- Evidence text is shown at 40-48 px x-height-equivalent font size (16 px CSS
  text at zoom 2.6-3.0). Alerts and numbers are framed in the top 85 % of the
  frame so the caption plate never covers them.
- Captions: 50 px, max 2 lines, ink plate at 90 %, bottom safe area, hand-written
  text synced to ElevenLabs word timestamps; none on title cards or the end card.

## Motion

- Camera moves are punctuation: (1) hero -> queue in "Name it", (2) Rovo box ->
  Biomed checklist, (3) the slow pull-back on the audit log. Everything else is a
  locked framing with an 8-frame cross-dissolve between framings.
- Reveals land on the spoken word (cue frames come from `src/timeline.json`).
- No handheld shake, no glints, no particles.

## Sound

- Narration: ElevenLabs Eric (`cjVigY5qzO86Huf0OWal`, `eleven_multilingual_v2`),
  atempo 1.06 (pitch-preserving).
- SFX: only the Mixkit-verified template files (click-camera, transition-soft,
  swoosh-quick, whoosh-fast, impact-cine). swoosh-quick on every title card
  (same element, same sound), click-camera on each real button click.
- Music: Mixkit "Cat Walk" (Arulo) ducked about -24 dB under the voice, rising
  slightly on title cards and the end card; `bgm` prop renders a no-BGM version.

## Deliberate deviations

- Aesthetic rule Q11 asks for 56 px captions; the film uses 50 px (above the
  user's 40 px requirement) so the longest caption stays on one line and the
  plate covers less evidence.
- Q8 "launch party" ending is not used: video-director says close on a
  measurement, so the end card is a calm stat card.
- R4 beat sync is not used: the music is a quiet bed, not a beat-cut track.
