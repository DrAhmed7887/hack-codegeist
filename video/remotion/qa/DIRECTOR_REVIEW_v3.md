# Director review v3 (final: `video/RecallRouter_Demo.mp4`, 172.0 s, sha256 13fc080f...1eb7)

Trigger: code review of the v2 branch. The v2 cold open said "A Class I device
recall arrives" over recall Z-0135-2026, but openFDA classifies that recall as
**Class II** (re-checked against `api.fda.gov/device/enforcement.json`; Z-2699-2026,
the Rovo-beat draft, is also a Class II recall). The "Class I" the page shows is
`openfda.device_class`, the device's regulatory class.

Inputs: Remotion stills f0029, f0103, f0300, f0376, f1635, f1724, f1809, f1948,
f2052, f2202, f2333, f4220, f4265, f5000, f5149 (out/qa_v3/), frames from the
mastered MP4 at 1.5 s and 166 s, and `out/qa/contact_sheet_v3.jpg` (fps 1/4, 6x8).
Every changed word re-read against `eval/results/eval_v1.json`,
`eval/results/holdout_v1.json` and openFDA. Producer self-review, no clean-context agent.

Changes since v2:
- b01 caption and VO: "A recall of a Class I device arrives." Cold-open label:
  `openFDA recall Z-0135-2026 · device class I · code_info`.
- b04 caption and VO: "Drafts are sorted by FDA device class." / "Device class I
  is P1, same day." (re-voiced, 517 characters, quota guard passed).
- Proof board: the 0-false-matches tile is scoped INDEPENDENT + BLIND (was
  "DEV + BLIND", which contradicted the INDEPENDENT GOLD tile next to it).
- End card: scope chips INDEPENDENT GOLD / BLIND HOLDOUT / INDEPENDENT + BLIND
  above 35/35, 13/15 and 0.
- b04 is 2.5 s longer (the new take is 138 wpm before the 1.06 atempo); every
  later shot moved by 2.8 s. All reveals are keyed to word timestamps, so they
  still land on their words (checked at f1724 ring, f1948 click, f2202 checklist,
  f2333 0 Forge LLM calls).

```
BLOCKING   — ship this and the film fails at its job
  (none)

WEAKENING  — the film works but persuades less than it could
  (none open)

POLISH     — worth doing if time allows
  [t=0-13s] The cold open still names a device-class-I device without saying
            the recall is Class II. Accurate, but a biomed judge may still ask
            why a lowest-risk device class gets P1; that is the open rules
            sign-off question, not a film fix.
  [t=54-78s] The b04 take is a little slower than the other beats (138 wpm raw).
  Carried over from v2: second BLOCKED alert about 30 px after the 43 s
  pull-back; real Jira summary line overflow inside the page's <pre>.
```

Verdict: ship. The one factual error a domain judge could catch is gone, and the
proof numbers now carry the same benchmark scope on the proof board, the end card
and the thumbnail.
