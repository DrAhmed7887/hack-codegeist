# RecallRouter

![RecallRouter workflow: openFDA recall to approved Jira work order](docs/workflow.png)

**Buyer & stake:** A **hospital biomedical engineering manager** risks missed Class I/II FDA device recalls—and burns manual search hours per recall—because openFDA embeds UDI-DI, model, and catalog numbers inside unstructured free text (`code_info`) while the hospital fleet sits in a separate asset register.

RecallRouter is an **Atlassian Forge** app (Node 22, `scheduledTrigger`, Jira UI Kit 2, Forge KVS, and `rovo:agent`) that polls openFDA device recalls, matches them deterministically against a hospital asset inventory, explains each match via Rovo actions, and enforces a **hard human-in-the-loop approval gate** before creating a Jira work-order ticket.

## Live on Jira Cloud

RecallRouter is deployed (Forge `production` environment, app id `5834b7ae-b589-4d38-b72a-909b7e21148b`) and installed on a Jira Cloud developer site. **Load demo batch** queues **216 drafts** from the 200 bundled real openFDA recalls x the 500-asset synthetic fleet (the same count `npm run eval` reproduces offline; the hourly live openFDA poll can add more to the queue). Approving Z-1148-2025 (Philips Allura Xper FD20/10, `udi_di_exact`, Class I recall -> P1) created Jira issue **KAN-1**. Server-side gates were exercised live: a `manual_identity_verification_required` block is in the audit log, and approval requires the signed-in Atlassian user plus the physical-label check. Evidence: live captures of 10 Dec 2026 in [`docs/live/`](docs/live/) and `CLAIMS.md` claims 15-17.

**What deploying taught us:** a production-only bug (`Resolver is not a constructor`, a CommonJS default-export mismatch under the Forge bundle) passed all offline tests and was found only by deploying; fixed in commit `bb18988` (`src/forge/interop.js`).

## Measured Results (Reproducible Offline)

| Benchmark | Measured Result | Baseline / Reference | Source |
|---|---|---|---|
| **UDI-DI extraction** (30 real openFDA recalls, `sample30_seed42.json`, hand-labelled gold — *dev-set disclosure below*) | **26/26** UDI-bearing recalls (**83/83** UDI-DIs, P=1.00, R=1.00); **4/4** UDI-absent recalls left blank | v0 baseline: **12/26** recalls (**19/83** UDI-DIs, R=0.229) | [`eval/results/eval_v1.json`](eval/results/eval_v1.json) |
| **Independent non-circular matching** (35 hand-built cases incl. 10 hard negatives) | **35/35** passed (P=1.00, R=1.00, **0** false matches, **0** auto-routed `product_code_and_firm` hits) | Built independently of `scripts/make_inventory.mjs` | [`eval/independent_gold.json`](eval/independent_gold.json) |
| **Offline safety gate** (200 real openFDA recalls × 500-asset synthetic fleet) | **216** drafts queued, **0** auto-created Jira tickets, **3/3** unsafe escalation probes blocked & logged | Repeat poll creates **0** duplicate drafts (216 skipped) | [`eval/results/eval_v1.json`](eval/results/eval_v1.json) |
| **Untuned blind holdout** (15 LLM-synthesized, hand-audited records; never used to tune `src/extract.js`) | UDI-DI record level **10/11** (P=1.00, R=0.9091); blind matching **13/15** (hit P=1.00, R=0.8462, F1=0.9167, **0** false matches, **2/2** hard negatives clean, **0** auto-routed weak matches) | Real misses disclosed: `Device Identifier (DI):`, `Cat. No.`, `Order No.`, 7 lot substring FPs | [`eval/results/holdout_v1.json`](eval/results/holdout_v1.json) |
| **Offline test suite** (zero network calls) | **99/99** Vitest tests passing (9 files) | Extractor, matcher, Forge handlers, holdout, manual-baseline timer, manifest/JSX integrity | `npm test` |

## Try It in 30 Seconds (Logged Out, Zero Setup)

Live path: install via the Forge install link on the Devpost page, open **Apps -> RecallRouter — FDA Recall Queue**, click **Load demo batch** (a Jira project must exist; issues go to the first project). Offline fallback:

1. Open [`web/demo.html`](web/demo.html) directly in any browser (or run `npx serve web`) — **zero API keys, zero network calls, zero external CDNs**.
2. Inspect matched openFDA recalls against the 500-asset synthetic fleet, or paste custom FDA `code_info` text for live extraction.
3. Click **Explain with Rovo action** to inspect the deterministic match rationale and biomed inspection checklist.
4. Click **Attempt Unapproved Escalation (Safety Test)** (or try escalating a `product_code_and_firm` match without confirming manual identity verification) to watch the safety gate **BLOCK** the Jira write and append to the immutable audit log.
5. Enter a named biomedical engineer or pharmacist and click **Approve & Create Jira Ticket** to inspect the generated Jira REST v3 ADF payload.

## Reproduce Locally (Offline)

```bash
npm ci
npm test        # 99/99 offline Vitest tests, 9 files (0 network calls)
npm run validate:manifest  # offline Forge Node 22 schema check of manifest.yml (scripts/validate_manifest.mjs)
npm run eval    # Regenerates eval/results/eval_v1.json (dev set + matching + safety, 0 network calls)
node eval/run_holdout.mjs  # Regenerates eval/results/holdout_v1.json (untuned blind holdout)
npm run build:demo  # Rebuilds web/demo_core.js + web/demo_data.js
```

## Architecture (Code Decides, Rovo Explains, Human Approves)

```text
openFDA Device Recall API (public domain)
   │
   ▼  Forge scheduledTrigger (hourly, src/forge/trigger.js)
Deterministic Extractor + Matcher (src/extract.js, src/match.js)
   │  Rules: rules/match_rules.json (udi_di_exact > catalog_or_model_exact > product_code_and_firm)
   ▼
Forge KVS Draft Queue (src/forge/storage.js) — status: draft_awaiting_approval (0 auto Jira tickets)
   ├──► Atlassian Rovo Agent (rovo:agent + 3 GET actions, src/forge/rovo.js) -> explains match & checklist
   └──► Jira UI Kit 2 Queue (jira:globalPage, src/forge/dashboard.jsx + resolver.js)
           │
           ▼  HARD HUMAN-IN-THE-LOOP GATE (src/forge/jira.js — blocks blank approver & unverified weak matches)
        Jira REST v3 Work-Order Ticket (POST /rest/api/3/issue) + Immutable Audit Log
```

## Atlassian Forge Primitives Used

| Forge Primitive | Key (`manifest.yml`) | Implementation | Role |
|---|---|---|---|
| `scheduledTrigger` | `recall-poll-trigger` (`interval: hour`) | [`src/forge/trigger.js`](src/forge/trigger.js) | Polls openFDA, matches fleet, queues deduplicated drafts (never auto-creates tickets) |
| `jira:globalPage` (UI Kit 2) | `recall-router-dashboard` (`render: native`) | [`src/forge/dashboard.jsx`](src/forge/dashboard.jsx), [`src/forge/resolver.js`](src/forge/resolver.js) | Biomed review queue, named approval gate, breakable safety test controls, audit log |
| `rovo:agent` + 3 `action`s | `recall-router-agent`, `explain-recall-match`, `list-pending-drafts`, `check-asset-recall-status` | [`src/forge/rovo.js`](src/forge/rovo.js) | Deterministic match rationale, priority rules, and biomed inspection checklists (no Forge LLM calls) |
| Forge KVS (`@forge/kvs`) | `storage:app` scope | [`src/forge/storage.js`](src/forge/storage.js) | Stores fleet inventory, deduplicated drafts (`recall_id::asset_id`), poll state, append-only audit log |
| Jira REST v3 (`@forge/api`) | `read:jira-work`, `write:jira-work` | [`src/forge/jira.js`](src/forge/jira.js) | Creates ADF work-order issues strictly after passing named-approver and weak-match gates |

## Limits

- **Synthetic hospital fleet (no PHI):** `data/inventory.json` is a 500-asset synthetic test fixture derived from openFDA product names; no real hospital or patient data is included.
- **openFDA disclaimer:** openFDA device recall records are public-domain US government data and must not be relied on to make medical-care decisions; engineers must verify physical labels and manufacturer notices.
- **Priority follows the FDA recall classification, not device class:** `rules/match_rules.json` (`status: "signed"`, Dr Ahmed Zayed as clinical lead, 2026-12-09) maps the recall class (21 CFR 7.3(m)) via `priority_by_recall_class`: Class I recall -> P1-same-day, Class II -> P2-7-days, Class III -> P3-30-days. The recall class is read from the openFDA `/device/enforcement.json` record and joined on `recall.product_res_number == enforcement.recall_number` (`src/classification.js`); `/device/recall.json` records carry no classification. `openfda.device_class` (the device risk class, where Class III is the highest-risk device) is shown for information only and never changes priority. If the recall class is missing or the lookup fails, the draft gets priority `review_needed` with a human warning, never a low tier. Cached classifications for the demo data: `data/recall_classifications.json` (`node scripts/fetch_classifications.mjs`).
- **Dev-set disclosure on `sample30`:** Extraction patterns in `src/extract.js` were tuned on the 30 hand-labelled recalls in `eval/independent_gold.json` (1 known catalog miss remains: `Z-0127-2026` `REF E NRT-05055-I`); matching precision/recall is verified on 35 independent cases.
- **Dedup is sequential, not atomic:** drafts are keyed `recall_id::asset_id` and a repeat run skips them (216 then 0 new), but Forge KVS has no compare-and-set here, so two loads landing in the same instant could double-count a draft.
- **Rovo chat not demonstrated yet:** the `rovo:agent` and its 3 actions are deployed, but Rovo chat could not be opened on the developer site (it showed "Get Rovo"), so no Rovo chat run is claimed. The same explanation logic runs behind the dashboard's **Explain match** button (`explainDraft` resolver) and the offline `web/demo.html`.
- **Approver identity, not yet role-based:** on Forge, approval and rejection require the signed-in user's Atlassian `accountId` from the request context; the approver recorded on the draft, the audit log and the ticket is that user's Jira display name (`/rest/api/3/myself`, scope `read:jira-user`), not the typed name. A second concurrent approval of one draft is refused, and each ticket carries a per-draft label that is checked before any create or retry. The claim is best effort (Forge KVS here has no compare-and-set), so two approvals landing in the same instant could still race. Restricting approval to a Jira project role or group is not built yet.
- **Zero Forge LLM calls:** All matching and priority routing are deterministic JS; Rovo uses read-only `action` handlers so no paid Forge LLM quota is consumed.

CI (`.github/workflows/ci.yml`, Node 22) runs all of the above plus a `rules/match_rules.json` signed-rules check and a gitleaks scan. Demo video plan: [`video/DEMO_SCRIPT_3M.md`](video/DEMO_SCRIPT_3M.md). Manual-lookup baseline (human-timed, not yet run): `node scripts/time_manual_baseline.mjs`.

## Author

Built by **Dr. Ahmed Zayed** (MB BCh, University of Alexandria; 12+ years as a physician; M.Sc. candidate in Applied Health Informatics & Digital Medicine, RWTH Aachen · GitHub `@DrAhmed7887`). License: Apache-2.0.
