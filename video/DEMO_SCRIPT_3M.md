# RecallRouter: 3:00 Demo Script (Codegeist 2026, Devpost limit 5:00)

> **Status:** the film is now built with the Remotion pipeline in `video/remotion/` (see `video/BUILD_NOTES.md` for the scene table, audio and verification). It follows this structure but uses only offline `web/demo.html` captures, captioned as an offline demo, because the Jira/Rovo shots need the human-run Forge deploy. The blind holdout it cites is the 15-record synthetic, untuned set in `eval/blind_holdout.json`.

Target runtime **3:00 (180 s)**. Public YouTube. No PHI, no copyrighted music, no third-party trademarks beyond the Atlassian/Jira/Rovo product names the app integrates with.

## Tooling (from `zayed-profile/resources.md`, verified 2026-11-25)

| Job | Tool | Cost note |
|---|---|---|
| Voiceover | **ElevenLabs**, Creator tier, active; usage-based billing disabled (`max_credit_limit_extension=0`), overage $0 (credits refresh 1 Dec 2026), **or** Dr. Ahmed Zayed's own mic | $0 overage. Re-read the live balance before generating. |
| Screen capture | **Playwright** (`playwright-recording`, 1920x1080) for `web/demo.html`; **macOS Screen Recording / OBS Studio** (free, local, 1080p @ 30 fps) for Jira/Rovo and the terminal | free |
| Edit, captions, compositing | **FFmpeg** + local open-source **Remotion** | no Motion.so credits (entitlement unknown, no purchase), no stock music |

## Shot-by-shot

| Time | Screen | Beat |
|---|---|---|
| 0:00-0:10 | `web/demo.html` hero + result tiles; lower-third overlay for the blind-holdout line (built in Remotion from `eval/results/holdout_v1.json`; the page tiles show dev-set numbers only) | Buyer, stake, verdict |
| 0:10-0:55 | `web/demo.html` logged out: paste messy `code_info` into section 2, click **Extract & match** | Live deterministic extraction and matching |
| 0:55-1:40 | Jira: **Apps -> RecallRouter — FDA Recall Queue** (`jira:globalPage`, UI Kit 2), then Rovo chat with **RecallRouter Biomed Assistant** | Draft queue, match key, priority rule, checklist, zero Forge LLM calls |
| 1:40-2:30 | Dashboard (or `web/demo.html` section 3): the two safety buttons, then approve | Hard HITL gate |
| 2:30-3:00 | Terminal: `npm test && npm run eval && node eval/run_holdout.mjs` | Reproducibility and honest limits |

## Narration (about 390 words at a calm 150 wpm, leaving room for UI pauses)

**1. 0:00-0:10 Stake + verdict (hook)**
"A hospital biomedical engineering manager faces 5,096 openFDA device recalls, with the device identifiers buried in free text, while the 500-asset fleet sits in another system. RecallRouter caught 26 of 26 UDI-bearing recalls on our 30-recall dev set, and 10 of 11, 100 percent precision, 90.9 percent recall, on an untuned blind holdout, while structurally blocking every Jira ticket until a named human approves."

**2. 0:10-0:55 Live extraction (`web/demo.html`)**
"This page runs the exact same extractor and matcher offline, logged out, with no keys. I paste real openFDA `code_info`. Here is a `UDI-DI/GTIN` list. Here is the typo `UID/DI`. Here is a HIBC string. And here is `UDI-DI: None`, which correctly yields no identifier. Extract and match. No model is involved: plain deterministic code returns the identifiers, the match key, and the asset. The order is fixed: exact UDI-DI first, then catalog or model, then product code plus firm, which is weak and never auto-routed."

**3. 0:55-1:40 Jira queue + Rovo**
"In Jira, the RecallRouter page, built on UI Kit 2, shows drafts sorted by the FDA recall classification (from openFDA `/device/enforcement.json`, not the device class): a Class I recall is P1 same-day, a recall with no known class goes to human review as Highest, Class II is P2 within seven days. A scheduled trigger polls openFDA hourly and creates drafts only. Zero tickets. Now Rovo. I ask the Biomed Assistant which drafts are waiting. That is the `list-pending-drafts` action. I ask it to explain a match, `explain-recall-match`, and it returns the match key, the exact tokens, the priority rule, and an inspection checklist. `check-asset-recall-status` answers per asset. Code decides, Rovo explains, and there are zero Forge LLM calls."

**4. 1:40-2:30 Hard gate**
"Now the part that matters. I click Attempt Unapproved Escalation: no approver. SAFETY_BLOCKED, and it is written to the audit log. Now Attempt Unverified Product-Code Escalation, a weak match without physical verification. SAFETY_BLOCKED again, logged. Now I enter a named biomedical engineer, check that I verified the physical device, and approve. Only now is a Jira REST v3 work-order ticket created, with an ADF evidence body and the approver recorded in the append-only audit log."

**5. 2:30-3:00 Reproducibility + honest limits**
"Everything reproduces offline: npm test, npm run eval, and node eval/run_holdout.mjs. The 26 of 26 is a dev-set score; I tuned on those records. The blind holdout is the honest number, and it has real misses on labels it had never seen: `Device Identifier (DI):`, `Cat. No.`, and `Order No.`. The fleet is synthetic, openFDA data carries FDA's not-for-medical-decisions disclaimer, and the signed rules have not yet been validated on a real hospital fleet."

## Pre-recording checklist
- [ ] 1080p, 30 fps; browser zoom 125%; cursor highlight / zoom-in on every button click.
- [ ] `npm ci && npm test && npm run eval && node eval/run_holdout.mjs && npm run build:demo` all green immediately before capture; show the real output, never a mock.
- [ ] Jira/Rovo shots only after the human-run `forge register && forge deploy && forge install`. Until then, shots 3-4 use `web/demo.html` and must be captioned "offline demo".
- [ ] No PHI or real hospital data on screen; fleet is the synthetic `data/inventory.json`.
- [ ] No copyrighted music; no third-party logos beyond the Atlassian products the app runs on.
- [ ] Do not show API tokens, `forge login` output, email addresses or browser bookmarks.
- [ ] Upload **public** to YouTube, runtime under 5:00, then paste the URL into the Devpost draft (`[HITL_FILL]` slot).
