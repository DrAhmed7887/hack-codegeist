# RecallRouter film v3: storyboard (Codegeist 2026)

Runtime **2:29.7** (4,491 frames, 30 fps, 1920×1080). House style: FOPDS v5 cartoon (template: `reader-film-v2`).
Cast: **Sam** (biomed engineering manager, navy overalls, ID badge, goggles), the **RecallRouter robot** (chest label "JS", meaning plain code, not AI), and a **bug** (green germ with a party hat) for the twist.
Voice: ElevenLabs George (`JBFqnCBsd6RMkjVDRZzb`), model `eleven_v4`, played at a pitch-preserving 1.06× tempo (`scripts/build_timeline.py`).
Audio: voice plus two SFX synthesized with ffmpeg (`public/sfx/pop.mp3`, `thud.mp3`). No music and no third-party audio files.

Pipeline: `narration.json` → `python3 scripts/tts.py` (balance check, 3,000-char phase cap) → `python3 scripts/build_timeline.py` → `npx remotion render src/index.ts RecallFilmV3 out/raw.mp4` → `bash scripts/master.sh out/raw.mp4` (-16 LUFS, black-frame and silence gates).

## Beats

| # | Time | Chip / title | On screen | Narration (spoken) | Capture needed |
|---|---|---|---|---|---|
| s1 | 0.0–16.2 | THE RISK / A recall, hiding in text | Real openFDA text of Z-1148-2025 with the UDI-DI highlighted on "Class"; sticker CLASS I RECALL plus a gloss ("the FDA's most serious level"); "patient at risk"; Sam worried. Then the robot and the RecallRouter wordmark, the "draft work order" ticket, and the stamp HUMAN APPROVES. Verdict and stake are on screen by 11 s. | Somewhere in this week's FDA device recalls is a Class I recall, the most serious kind, for a machine your hospital owns. Miss it, and a patient can get hurt. RecallRouter finds it inside Jira, and waits for a human to approve. | none (real text from `data/recalls_200.json`) |
| s2 | 16.2–38.2 | BUG / Matching by hand | Sam at a desk, monitor shows "Ctrl+F: 008848… 0 results"; recall free-text card; UDI-DI gloss ("the barcode number that names one exact device model"); asset register card (5 real rows of `data/inventory.json`, AST-00035 included); stickers "2 separate lists", SLOW. (comic beat: Sam yawns), "1 miss = Class I risk". | Meet Sam. Sam runs biomedical engineering at a hospital. Each recall names its devices in free text: a UDI-DI, a model, a catalog number, buried mid-paragraph. Sam's fleet sits in a separate asset register. So Sam matches them by hand. Slow. And one miss is all it takes. | none |
| s3 | 38.2–58.3 | FIX / Code reads, code matches | `docs/workflow.png` in a hard-shadow card, panning from row 1 (trigger → extractor → matcher → priority) to row 2 (KVS queue → Rovo → approval gate → Jira) on "draft". Glosses: Forge, openFDA, draft work order. Stickers "plain code, not AI" and "priority = FDA recall class"; line "signed: clinical lead, Dr Ahmed Zayed, 9 Dec 2026". | RecallRouter is an Atlassian Forge app. Every hour it pulls new recalls from openFDA. Plain code, not AI, reads out the identifiers and matches them to the fleet. Each match becomes a draft work order. Priority follows the FDA recall class, signed off by our clinical lead. | none (workflow.png) |
| s4 | 58.3–72.9 | LIVE / Live on Jira Cloud | C1, then C2 slides in. Sticker "LIVE · Jira Cloud"; "200 real openFDA recalls × 500 synthetic devices"; big outlined **216**; "drafts, 0 sent to Jira"; "P1 first". | Here it is, live on Jira Cloud. We load a demo batch: 200 real recalls against a 500-device synthetic fleet. 216 drafts land in the queue, P1 first. | **C1, C2** |
| s5 | 72.9–90.9 | SAFETY GATE / Approve stays locked | C3 (locked), then C4 (ticked) on "label.", C5 (weak match) on "weak", C6 (audit) on "Skip". Glosses: physical-label check, weak match. Stamp BLOCKED; mono line `manual_identity_verification_required`; "written to the audit log". | Now the safety gate. Approve stays grey until the signed-in engineer ticks: I checked the physical label. A weak match, on product code alone, needs a second tick: I checked the identity by hand. Skip it, and the server blocks the approval, and writes it to the audit log. | **C3, C4, C5, C6** |
| s6 | 90.9–113.5 | REAL CASE / One recall, one ticket | C7 (case card); gloss "angiography system = an X-ray machine that images blood vessels"; "exact UDI-DI match" with `00884838054219`; "Class I → P1, same day"; C8 (approved banner) on "approves,", then C9 (Jira issue); big **KAN-1**; Sam thumbs up. | One real case. Recall Z-1148-2025: a Philips Allura angiography system. Its UDI-DI matches AST-00035, in ICU-B, exactly. It is a Class I recall, so it is P1, same day. Sam checks the label, approves, and Jira issue KAN-1 is created. | **C7, C8, C9** |
| s7 | 113.5–130.4 | TWIST / The deploy caught one | Robot proud, sticker "all offline tests: PASS", then a dark error card `TypeError: Resolver is not a constructor`, the bug germ pops in ("a real bug") and the robot turns sheepish. Bundling-quirk gloss plus C10. On "fixed" the germ is flung off and the robot is proud again; stamp TESTED WHERE IT RUNS; source line "fix: commit bb18988 · tests cover both export shapes". | The twist? Every offline test passed. Then the first real deploy crashed: Resolver is not a constructor. A bundling quirk that only the live Forge runtime could show. We fixed it, and tested again, where it actually runs. | **C10** |
| s8 | 130.4–149.7 | WHY IT MATTERS / Code decides, human approves | Honest limits card (3 lines), big **13/15**, blind-holdout gloss. Then robot and Sam with "Code decides. / A human approves." End card: RecallRouter, "Atlassian Forge app for Jira · Codegeist 2026". | Honest limits: the fleet is synthetic, and the blind holdout matched 13 of 15, with real misses. The Rovo agent is deployed, but not shown here. Code decides. A human approves. And no Class I recall stays buried in a paragraph. | none |

Every number on screen traces to a source: 200 / 500 / 216 (CLAIMS.md claim 6), 13 of 15 (claim 11, blind matching), Class I → P1 same day signed 2026-12-09 (README, `rules/match_rules.json`), Z-1148-2025 / UDI-DI 00884838054219 / Class I (`data/recalls_200.json`, `data/recall_classifications.json`), AST-00035 / ICU-B (`data/inventory.json`), KAN-1 (live run; also `tests/forge_ui.test.js`), "Resolver is not a constructor" (commit bb18988).

## Capture shot list (phase 2, live Jira Cloud global page)

Capture at 2880×1800 (1440×900 CSS at 2×) into `public/captures/<id>.png`. Then set `ready: true`, `nat` and an optional `crop` in `src/captures.ts`. A capture slot is about 1150–1180 px wide on screen, so any text we need readable must be at least 28 px at 1080p after the crop, which means about 14 px CSS text or larger in a crop up to about 1440 CSS px wide.

| id | Exact UI state | Must be readable |
|---|---|---|
| C1_dashboard_empty | Global page with an empty queue (fresh KVS, or after clearing), signed in, "Load demo batch" button visible and not yet clicked | page title, "Approving as <user>", the Load demo batch button |
| C2_queue_loaded | Right after Load demo batch: the result banner and a queue sorted P1 first | the banner sentence with the draft count, the **top 5 cards** (recall id, asset id, priority chip) |
| C3_gate_locked | One P1 udi_di_exact draft expanded: physical-label checkbox **unticked**, Approve **disabled/grey** | checkbox label text, the disabled Approve button |
| C4_gate_ticked | The same card, box **ticked**, Approve **enabled** (do not click yet if this is Z-1148-2025) | ticked box, enabled Approve |
| C5_weak_match | A `product_code_and_firm` draft expanded: **both** boxes shown (physical label + manual identity check) | both checkbox labels, the match-key text |
| C6_audit_block | Audit log showing a `safety_block` entry with `manual_identity_verification_required` (produce it by trying to approve a weak match without the identity tick, or via the server path that logs it) | the audit row text in full |
| C7_case_card | Z-1148-2025 → AST-00035 card: match key `udi_di_exact`, ICU-B, Class I, `P1-same-day` | all four fields |
| C8_approved_banner | After ticking the label and clicking Approve on that card: success banner with the **KAN-1** issue-key link | the banner and the KAN-1 link |
| C9_jira_issue | The Jira issue page for KAN-1: summary, priority, description (work-order text) | summary, priority, the recall and asset ids |
| C10_error_log | `forge logs` terminal output or the developer console showing `Resolver is not a constructor` from the failed deploy (if the log has expired, a still of the terminal from history, or drop C10 and keep the drawn error card) | the error line |

Also capture a short screen clip of the click on Load demo batch and the click on Approve (with spinner), at 30 fps, as optional motion inserts for s4 and s6.

## Open items / blockers

1. **The draft count must match on screen.** Narration says 216 (claim 6, offline). If the live banner in C2 shows any other number (the coordinator noted 229 came from the hourly poll mixing in), recapture on a clean queue that produces 216, or crop the banner count out. Never show 229.
2. **CLAIMS.md is stale for the live facts:** claims 8, 13 and 14 still say "deploy pending" / placeholder `app.id` / stale render. KAN-1 and the live approval are not yet a CLAIMS row. Update before upload, since the film claims a live deploy.
3. C1 needs an empty queue. If KVS already holds drafts, they need clearing first (owner decision).
4. C10 depends on whether the deploy log still exists.
5. Phase 2 checks: 1 fps contact sheet plus every transition, full-res key frames, `scripts/master.sh` gates (-16 LUFS, no black, no silence > 4 s), and the Codegeist checklist (< 5 min, public YouTube, works end to end, no unlicensed music). G4 is Ahmed watching with sound.
