# Director review v2 (final: `video/RecallRouter_Demo.mp4`, 169.2 s, sha256 2147c45e...7723)

Inputs: contact sheet `out/qa/contact_sheet.jpg` (fps 1/4 of the mastered
file), frames extracted from the final MP4 at 14 s, 30 s (also 640x360),
108 s, 110.1 s and 110.25 s, and the Remotion stills from the QA batches.
Every on-screen word re-read against `eval/results/eval_v1.json`,
`eval/results/holdout_v1.json`, `CLAIMS.md` and the captured page text in
`src/layout.json`. Same caveat as v1: producer self-review, no clean-context agent.

v1 items: hero frame re-framed at zoom 2.4 (body text about 38 px, readable at
640x360, tiles no longer sliced); caption plate now has a light outline and
stays legible over the dark Jira JSON (108 s); jira_top -> ADF hand-off no
longer double-exposes (110.1 s / 110.25 s); "0 Forge LLM calls" is a separate
right-column card with its source. The pix_fmt was yuvj420p in the first v2
render; frames now render as PNG and the file is limited-range yuv420p.

```
BLOCKING   — ship this and the film fails at its job
  (none)

WEAKENING  — the film works but persuades less than it could
  (none open)

POLISH     — worth doing if time allows
  [t=43-51s] After the pull-back the second BLOCKED alert is about 30 px. The
    216 / 0 stat is the subject of that frame; acceptable.
  [t=0-10s] Cold open is a locked frame on one real code_info record. Kept as a
    deliberate stillness; a hostile viewer cannot call it a mockup.
  [t=107s] Jira "summary" line overflows the <pre> in the real page. Left as
    real evidence; fixing it would mean editing demo.html for the camera.
  [t=12.5-15.9s] The hero sentence is cut at the right edge with a soft fade;
    the caption carries the full audience line.
  [audio] Bed sits about 21 LU under the mix; it reads as room tone, which
    suits a clinical-safety film. A no-BGM render exists if Ahmed prefers silence.
  [t=101-117s] The approval beat is the only place a click and a reveal happen
    within 10 frames of each other; it reads fast but follows the spoken cue.
```

Hostile-screenshot check: no frame shows a number without its scope. 26/26
always carries "DEV SET · tuned on it"; 13/15 always carries "untuned blind
holdout"; the end card repeats only 35/35, 13/15 and 0. The limit beat shows
the real misses in the live page and states the holdout and fleet are
synthetic, rules are pending sign-off, and the deploy is pending. No regulated
claim is made: the film says it drafts work orders and never acts on a device.

Would this film convince its stated audience? Yes. A judge who expects a
wrapper sees the product refuse twice, on screen, at full size, before any
capability is shown, and then sees each number with the file it came from and
the two cases it misses. The single highest-leverage remaining change is
outside the film: replace the offline-harness scenes with the live Jira /
Rovo UI once `forge deploy` runs, keeping the same refusal-first structure.
