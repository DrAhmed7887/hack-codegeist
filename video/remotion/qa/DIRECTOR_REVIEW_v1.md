# Director review v1 (render `out/RecallRouter_Demo_v1.mp4`, 169.1 s)

Reviewed against `~/.claude/agents/video-director.md` (sections 1-7),
`WINNING_VIDEO_RECIPE.md` section 7 and shotcraft `final-review.md`. Inputs:
contact sheet `out/qa/contact_sheet_v1.jpg` (fps 1/4), stills
`out/qa/f*.png` + 640x360 copies, and extracted frames at 14 s and 108 s.
Reviewer note: no clean-context director agent was available; this pass was
done by the producer, so it errs toward harsher calls.

Spine check. Viewer: a judge who assumes an AI wrapper acting on devices.
One thing: it refuses without a named human, and its matches are checked
against hand labels. Centre of gravity: the two BLOCKED alerts at 28-40 s and
the proof board at 119-139 s. Both are present and on the spoken cue.

```
BLOCKING   — ship this and the film fails at its job
  (none)

WEAKENING  — the film works but persuades less than it could
  [t=12.5-15.9s] "Name it" frame shows the whole demo hero at zoom 1.62: body
    text is about 26 px, below the 32 px floor, and the tops of the five result
    tiles are sliced off at the crop edge, which reads as a broken frame.
    Fix: frame only the "RecallRouter" title + "Buyer: the Hospital Biomedical
    Engineering Manager." lines at zoom 2.4 (38 px body), drop the tile row,
    soft-fade the right edge where the sentence continues.
  [t=106.9-110s] The caption plate (#111827 at 90 %) sits on the dark Jira
    <pre> (#0f172a) and loses its edge; it reads as JSON text bleeding into the
    caption. Fix: 2 px light outline on the caption plate.
  [t=110.0s] jira_top -> ADF crossfade runs 8 f each way with the two <pre>
    blocks at different positions: a double exposure of two JSON listings for
    about 6 frames. Fix: 4 f out, then 5 f in starting on the cut.
  [t=70.0s] (found in stills before v1) the "0 Forge LLM calls" badge sat on
    top of the "Biomed checklist" heading. Fixed before v1 by moving the claim
    to a right-column card with its source (CLAIMS.md claim 8); verified in
    f2180.

POLISH     — worth doing if time allows
  [t=43-51s] After the pull-back the second BLOCKED alert drops to about 30 px.
    The 216 / 0 stat is the subject there, so acceptable, but do not pull back
    further.
  [t=0-10s] The cold open is a locked frame for 10 s. Stillness is deliberate
    (one subject, real messy text); keep it.
  [t=107s] The Jira summary line runs off the <pre> edge ("KL Owen C").
    That is the real page overflow; leave it (ugly artifact = evidence).
  [audio] Music bed is about 22 dB under the voice; it is felt more than heard.
    Matches the clinical tone; keep.
```

Recipe section 7 checklist: (1) stake by 10 s yes, spoken + on screen;
(2) live UI at 12.5 s, no title slide; (3) capture script runs from a fresh
reload per state, 2 full runs with 0 page errors; (4) every number in
STORYBOARD.md with a file, proof at 70-82 % of runtime, repeated on end card;
(5) limit shown with the failing case (Z-9005-2026, Z-9007-2026 in the live
page); (6) captions 50 px, titles <= 5 words; (7) demo opens offline;
(8) blackdetect 0, -16.0 LUFS; (9) 169 s < 180 s; (10) upload is HITL.

Would this film convince its stated audience? Yes: the first live product
beat is the refusal, the alerts are the largest text in the film while they
are spoken, and every number carries its file. The single highest-leverage
change is the 12-16 s frame: it is the judge's first look at the product and
it is currently the least legible frame in the film.
