# RecallRouter demo film: storyboard

> **Describes the stale v2 render (10 Dec 2026).** Shots 1, 6, 11 and 12 show device-class priority, "pending sign-off" and 65/65 tests. The signed rules now key priority on the FDA recall class (missing class = `review_needed`; Z-2699-2026 is a Class II recall, so P2), and `npm test` is 83/83 in 7 files. Re-render before upload; see `video/BUILD_NOTES.md`.

1920x1080, 30 fps, 5157 frames = **171.9 s** (cap 180 s). Shot boundaries come
from `src/timeline.json`, built by `scripts/build_audio.py` from the ElevenLabs
word timestamps; every reveal below fires on the frame its word is spoken.
All UI pixels are real captures of the fixed, unshimmed `web/demo.html`
(`scripts/capture.mjs`). Hand-built elements are marked (HB).

| # | Time | Shot | Picture | Narration (caption text) |
|---|---|---|---|---|
| 1 | 0.0-12.8 | `b01_cold` | Macro on the real `code_info` textarea of recall Z-0135-2026 (openFDA lists it as a Class II recall; the page shows device class I from `openfda.device_class`), HIBC string, locked. Label `openFDA recall Z-0135-2026 · device class I · code_info`. Line "Identifiers buried in free text." lands on the second sentence (2.9 s). Stat strip (HB) `5,096 openFDA device recalls · Jan 2025 to Nov 2026` + `CLAIMS.md claim 1` lands on "lists" (6.5 s). No logo, no title. | A recall of a Class I device arrives. Its device identifiers are buried in free text. openFDA lists 5,096 device recalls from January 2025 to November 2026. |
| 2 | 12.8-24.1 | `b02_name` | Live demo hero (4x crop): RecallRouter + "Buyer: the Hospital Biomedical Engineering Manager". On "matches" (16.2 s) camera move 1: page pans down to the live draft queue, Z-2699-2026 row ringed. | RecallRouter is for hospital biomedical engineering managers. It matches each recall to the device fleet and drafts the Jira work order. Nothing reaches Jira until a named engineer approves. |
| 3 | 24.1-26.0 | `card1` | PaperTitleCard "Nothing reaches Jira *unapproved.*" | (silent) |
| 4 | 26.0-51.6 | `b03_refusal` | Section 3 buttons (4x). Click ring on "Attempt Unapproved Escalation" (28.9 s); `BLOCKED (approver_required)` alert full width on "blocked" (30.9 s); audit entry `#2 safety_block (approver_required)` on "logged" (33.2 s). Click ring on "Attempt Unverified Product-Code Escalation" (36.4 s); `BLOCKED (manual_identity_verification_required)` on "blocked again" (39.7 s). Camera move 3: slow pull-back to alert + audit log; stat strip (HB) `216 offline drafts · 0 Jira issues auto-created` (43.8 s / 48.2 s). | So start with what it refuses to do. Escalate a draft with no approver: blocked. Approver required. No Jira call was made, and the attempt is logged. Now a weak product-code match nobody verified by hand: blocked again. Manual identity verification required. Across 216 offline drafts from 200 real recalls, zero Jira issues were created automatically. |
| 5 | 51.6-53.6 | `card2` | PaperTitleCard "Code *decides.* Rovo explains." | (silent) |
| 6 | 53.6-78.0 | `b04_rovo` | Queue (4x) with P1 lozenges; Z-2699-2026 `P1` + `udi_di_exact` row ringed (56.9 s). Draft detail: `P1-same-day`, `udi_di_exact`, `UDI-DI: 10850061082029` (59.6 s). Click ring on "Explain with Rovo Action" (65.6 s), green `rovo:agent action explain-recall-match (deterministic, no LLM)` box appears; camera move 2 down to the 5-item Biomed checklist (70.4 s). Badge (HB) `0 Forge LLM calls` (75.0 s). | Drafts are sorted by FDA device class. Device class I is P1, same day. This one matched on the exact UDI-DI, the strongest key. Explain with Rovo runs the explain-recall-match action. It returns why it matched, the priority rule, and a Biomed checklist for the engineer. Code decides. Rovo explains. Zero Forge LLM calls. |
| 7 | 78.0-80.0 | `card3` | PaperTitleCard "Every identifier, from *messy* text." | (silent) |
| 8 | 80.0-103.9 | `b05_extract` | Two panels per record, both real 4x crops of section 2: `code_info` (top) and "Extracted identifiers" (bottom), source label marked with an accent box: Z-2698-2026 `UDI-DI/GTIN:` (83.2 s), Z-1411-2025 `UID/DI` (85.9 s), Z-0135-2026 `+B962CRX1200` (88.4 s), counter-case Z-0811-2026 `UDI-DI: None;` -> `UDI-DI: none` (90.6 s). Key-order ladder (HB, copy of the Rovo "Key rank" order) `udi_di_exact > catalog_or_model_exact > product_code_and_firm (weak, never auto-routed)` (96.0 s / 100.0 s). | The same extractor runs in the page, offline. A UDI-DI/GTIN list. A typo: UID/DI. An HIBC barcode string. The counter-case: "UDI-DI: None" returns no UDI-DI. Keys run in a fixed order: UDI-DI, then catalog or model, then product code plus firm: weak, never auto-routed. |
| 9 | 103.9-119.8 | `b06_approve` | Approval gate (4x): approver name `J. Doe, biomed eng. (demo)` revealed left to right (107.1 s), click ring on "Approve & Create Jira Draft Ticket". `Jira DEMO-1 drafted ... POST /rest/api/3/issue` (109.7 s), ADF `"description": {"type": "doc"` (112.8 s). Badge (HB, warn) `Offline harness · live Forge deploy pending` (115.0 s). | Only a named human unlocks Jira. The engineer enters their name and approves. Now the app builds the Jira REST v3 request with an ADF evidence body. This is the offline harness. Live Forge deploy is pending. |
| 10 | 119.8-121.7 | `card4` | PaperTitleCard "Checked against *hand* labels." | (silent) |
| 11 | 121.7-142.4 | `b07_proof` | PROOF board (HB, demo `.tile` style, DigitRoll) with a scope chip above and the source file under each number (0 false matches is scoped INDEPENDENT + BLIND); tiles land on their words: 26/26 (124.9 s), 35/35 (130.2 s), 13/15 (133.6 s), 0 (137.0 s), 65/65 (138.1 s). | Every number here comes from a committed eval file. 26 of 26 UDI-bearing recalls, on the dev set it was tuned on. 35 of 35 non-circular matching cases. 13 of 15 on an untuned blind holdout. Zero false matches. 65 of 65 tests pass. |
| 12 | 142.4-159.5 | `b08_limit` | The real misses in the live page: holdout Z-9005-2026 `Device Identifier (DI): 00845678901234` -> `UDI-DI: none` (144.5 s); Z-9007-2026 `Cat. No. BPM-405` -> `Catalog: none` (147.9 s), labels marked in warn. Then disclosure list (HB): synthetic holdout + 500-asset fleet; `rules/match_rules.json` pending clinical sign-off; offline harness, live Atlassian Cloud deploy pending. | And here is what it misses. Labels it had never seen: "Device Identifier (DI):" and "Cat. No." returned none. The holdout and the 500-asset fleet are synthetic, the rules await clinical sign-off, and it runs offline until the live Atlassian Cloud deploy. |
| 13 | 159.5-171.9 | `b09_close` | END CARD (HB): RecallRouter, `35/35 matching` (chip INDEPENDENT GOLD) · `13/15 untuned blind holdout` (chip BLIND HOLDOUT) · `0 false matches` (chip INDEPENDENT + BLIND), `github.com/DrAhmed7887/hack-codegeist`, `web/demo.html opens offline, no keys`; holds 2.6 s after the last word. No caption. | RecallRouter: 35 of 35 matching, 13 of 15 blind, zero false matches. The demo opens offline, no keys. |

## Every on-screen number and its source

| On screen | Source file | Key / location |
|---|---|---|
| 5,096 device recalls, Jan 2025 to Nov 2026 | `CLAIMS.md` | claim 1 ("5,096 openFDA device recalls initiated 2025-01-01..2026-11-01") |
| 216 offline drafts, 200 real recalls | `eval/results/eval_v1.json` | `safety.poll_1.drafts_created` = 216, `safety.poll_1.recalls_fetched` = 200 |
| 0 Jira issues auto-created | `eval/results/eval_v1.json` | `safety.jira_issues_created_total` = 0, `safety.unapproved_auto_escalations` = 0 |
| 0 Forge LLM calls | `CLAIMS.md` | claim 8 ("zero Forge LLM calls"), `manifest.yml` |
| 26/26 UDI-bearing recalls (dev set, tuned on it) | `eval/results/eval_v1.json` | `extraction_sample30.udi_di_record_level` tp 26, fn 0; `gold_has_real_udi_di` 26 |
| 35/35 non-circular matching cases | `eval/results/eval_v1.json` | `matching_independent.cases_passed` 35 / `cases_total` 35 |
| 13/15 untuned blind holdout | `eval/results/holdout_v1.json` | `matching_blind_holdout.cases_passed` 13 / `cases_total` 15 |
| 0 false matches | `eval/results/eval_v1.json`, `eval/results/holdout_v1.json` | `matching_independent.false_matches` 0, `matching_blind_holdout.false_matches` 0 |
| 65/65 tests | `npm test` output | "Tests 65 passed (65)", "Test Files 6 passed (6)" |
| 500-asset fleet | `data/inventory.json`, `CLAIMS.md` | claim 10 (500 synthetic assets) |
| Device Identifier (DI): / Cat. No. misses | `eval/results/holdout_v1.json` | `extraction_blind_holdout.real_misses_and_false_positives` Z-9005-2026, Z-9007-2026; `matching_blind_holdout.real_matching_misses` BH05, BH07 |
| 230 real recalls, 453 drafts, 500 assets (inside captured UI) | `web/demo.html` runtime | real page text, CLAIMS.md claim 10 |
| Holdout is synthetic | `eval/blind_holdout.json` | `meta.design_method` ("Synthesized ... hand-audited") |

Numbers that appear only inside captured UI (record ids, UDI-DIs, lots, audit
sequence numbers, `DEMO-1`) are whatever the real page rendered.

## Device class vs recall class

"Class I" in the app and in this film is the FDA **device** class (`openfda.device_class`),
which `rules/match_rules.json` `priority_by_fda_class` maps to P1. It is not the recall
classification: openFDA lists Z-0135-2026 and Z-2699-2026 as Class II recalls. The film
says "device class" everywhere. Resolved 9 Dec 2026: the signed `rules/match_rules.json`
keys priority on the recall class (`priority_by_recall_class`); the re-render must follow it.
