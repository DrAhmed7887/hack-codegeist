# RecallRouter — Judges' Guide (Codegeist 2026)

**Track:** Apps for Specialized Industries (Healthcare) · **Bonus:** Best Agents (`rovo:agent` + 3 actions)

## 30-Second Judge Verification (No Setup / Logged Out)
1. Open [`web/demo.html`](web/demo.html) in a browser (works offline via `file://` or `npx serve web`).
2. Click **Attempt Unapproved Escalation (Safety Test)** -> observe live `SAFETY_BLOCKED` + audit log entry.
3. Click **Explain with Rovo action** -> inspect deterministic match key, extracted tokens, priority rule, checklist.
4. Run offline: `npm ci && npm test && npm run validate:manifest && npm run eval && node eval/run_holdout.mjs` (78/78 tests in 7 files, 0 network calls).

## Criteria Map (5 × 20% Verbatim + Best Agents Bonus)

| Criterion (Weight) | Evidence in Repo | Exact Files / Primitives |
|---|---|---|
| **Technological Implementation (20%)** | Node 22 Forge app on verified modules (`scheduledTrigger`, `jira:globalPage`, `rovo:agent`, `action`, KVS, Jira REST v3); zero Forge LLM calls; 78/78 offline tests (7 files); 0 duplicate drafts on repeat poll; `scripts/validate_manifest.mjs` checks the Forge Node 22 schema offline. | `manifest.yml`, `scripts/validate_manifest.mjs`, `.github/workflows/ci.yml`, `src/forge/trigger.js`, `src/forge/jira.js`, `src/forge/storage.js`, `tests/forge.test.js`, `tests/integrity.test.js` |
| **Design (20%)** | UI Kit 2 (`@forge/react`) review queue with P1/P2/P3 lozenges (FDA recall class) plus a review-needed lozenge, mandatory manual-verification checkbox on weak `product_code_and_firm` hits, clickable safety-gate test, and standalone `web/demo.html` workbench. | `src/forge/dashboard.jsx`, `src/forge/resolver.js`, `web/demo.html` |
| **Potential Impact (20%)** | Hospital biomedical engineering manager stake: catches **26/26** UDI-bearing recalls on the tuned dev set (**83/83** UDI-DIs vs v0 baseline **12/26** / **19/83**); **10/11** UDI-bearing recalls on an untuned blind holdout; **35/35** independent matching cases (0 false matches) and **13/15** blind matching cases (0 false matches); **0** auto-escalated Jira tickets. | `eval/results/eval_v1.json`, `eval/results/holdout_v1.json`, `CLAIMS.md` |
| **Innovation/Idea (20%)** | "Code decides, Rovo explains, human approves": deterministic layered openFDA UDI-DI/HIBC/GTIN extractor + hard structural `SafetyGateError` preventing automated device quarantine or unverified Jira escalation. | `src/extract.js`, `src/match.js`, `src/forge/jira.js`, `rules/match_rules.json` |
| **Presentation (20%)** | Clear Screen-1 buyer/stake README (<=150 lines), zero-setup logged-out demo (`web/demo.html`), auditable `CLAIMS.md`, and end-to-end YouTube demo (<5 min, linked on Devpost; plan in `video/DEMO_SCRIPT_3M.md`). | `README.md`, `web/demo.html`, `CLAIMS.md` |
| **Bonus: Best Agents** | `rovo:agent` (`recall-router-agent`) wired to 3 read-only Forge actions (`explain-recall-match`, `list-pending-drafts`, `check-asset-recall-status`) grounded in stored KVS drafts. | `manifest.yml#L25-L95`, `src/forge/rovo.js`, `src/forge/index.js` |

## Honest Limits (Quick Check)
- Synthetic 500-asset fleet (no PHI); openFDA records carry FDA's non-medical-decision disclaimer (`data/DATA_CARD.md`).
- `rules/match_rules.json` is signed by the clinical lead (2026-12-09, `status: "signed"`): priority follows the FDA recall classification (21 CFR 7.3(m)), not device class; unknown class is `review_needed`.
- `sample30` extraction metrics are dev-set scores (tuned; 1 known miss: `Z-0127-2026` catalog `NRT-05055-I`). The untuned blind holdout (`holdout_v1.json`) is the honest generalisation number and has real misses (`Device Identifier (DI):`, `Cat. No.`, `Order No.`).
- Manual-lookup baseline timing is pending a human run (`node scripts/time_manual_baseline.mjs`); no timing is claimed.
- `manifest.yml` `app.id` is a placeholder until HITL `forge register && forge deploy` on the developer site.
