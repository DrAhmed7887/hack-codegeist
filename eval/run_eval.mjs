#!/usr/bin/env node
// eval/run_eval.mjs  (v1)
//
// Offline, deterministic evaluation. Zero network calls. Writes
// eval/results/eval_v1.json, the only source of numbers for CLAIMS.md, README.md,
// JUDGES.md, web/demo.html and the Devpost draft (rule in .kiro/steering/rules.md).
//
// Sections:
//   1. extraction_sample30        : src/extract.js vs the hand-labelled, NON-circular
//                                   gold in eval/independent_gold.json
//   2. matching_independent       : hand-built recall-vs-asset cases in the same file
//   3. safety                     : never-auto-route / never-auto-escalate checks
//                                   run through the real Forge handlers
//   4. legacy_circular_sanity_check: data/planted.json run (gold was built with the
//                                   same extractor: NOT independent validation)
//   5. baseline_v0                : read from the committed eval/results/match_v0.json
//                                   (never rewritten) for an auditable before/after.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { extractIdentifiers } from "../src/extract.js";
import { buildAssetIndex, matchRecallToAssets, buildWorkOrderDraft } from "../src/match.js";
import { createMemoryAdapter, createStore } from "../src/forge/storage.js";
import { createFixtureFetcher } from "../src/forge/trigger.js";
import { createResolverHandlers } from "../src/forge/resolver.js";

const p = (rel) => fileURLToPath(new URL(rel, import.meta.url));
const OUT_PATH = p("./results/eval_v1.json");
const load = async (rel) => JSON.parse(await readFile(p(rel), "utf8"));

const ratio = (n, d) => (d === 0 ? null : Math.round((n / d) * 10000) / 10000);
const prf = (tp, fp, fn) => {
  const precision = ratio(tp, tp + fp);
  const recall = ratio(tp, tp + fn);
  const f1 = precision == null || recall == null || precision + recall === 0 ? null : Math.round(((2 * precision * recall) / (precision + recall)) * 10000) / 10000;
  return { tp, fp, fn, precision, recall, f1 };
};
const up = (a) => new Set(a.map((x) => x.toUpperCase()));

// --- 1. extraction vs independent gold ------------------------------------------
function evaluateExtraction(sample30, gold) {
  const goldById = new Map(gold.records.map((g) => [g.product_res_number, g]));
  const fields = { udi_dis: "expected_udi_dis", models: "expected_models", catalogs: "expected_catalogs", lots: "expected_lots" };
  const micro = { udi_dis: [0, 0, 0], models: [0, 0, 0], catalogs: [0, 0, 0], lots: [0, 0, 0], model_or_catalog: [0, 0, 0] };
  const udiPresence = { tp: 0, fp: 0, fn: 0, tn: 0 };
  const counts = { with_udi_di: 0, with_model: 0, with_catalog: 0, with_lot: 0, with_model_or_catalog: 0, with_any_id: 0 };
  const perRecord = [];

  for (const recall of sample30) {
    const id = recall.product_res_number;
    const g = goldById.get(id);
    const e = extractIdentifiers(recall);

    if (e.udi_dis.length) counts.with_udi_di++;
    if (e.models.length) counts.with_model++;
    if (e.catalogs.length) counts.with_catalog++;
    if (e.lots.length) counts.with_lot++;
    if (e.models.length || e.catalogs.length) counts.with_model_or_catalog++;
    if (e.udi_dis.length || e.models.length || e.catalogs.length) counts.with_any_id++;

    const hasUdi = e.udi_dis.length > 0;
    if (hasUdi && g.has_real_udi_di) udiPresence.tp++;
    else if (hasUdi && !g.has_real_udi_di) udiPresence.fp++;
    else if (!hasUdi && g.has_real_udi_di) udiPresence.fn++;
    else udiPresence.tn++;

    const diffs = {};
    for (const [field, goldKey] of Object.entries(fields)) {
      const got = up(e[field]);
      const want = up(g[goldKey]);
      const missing = [...want].filter((x) => !got.has(x));
      const unexpected = [...got].filter((x) => !want.has(x));
      micro[field][0] += want.size - missing.length;
      micro[field][1] += unexpected.length;
      micro[field][2] += missing.length;
      if (missing.length || unexpected.length) diffs[field] = { missing, unexpected };
    }
    const gotMC = up([...e.models, ...e.catalogs]);
    const wantMC = up([...g.expected_models, ...g.expected_catalogs]);
    const mcMissing = [...wantMC].filter((x) => !gotMC.has(x));
    const mcUnexpected = [...gotMC].filter((x) => !wantMC.has(x));
    micro.model_or_catalog[0] += wantMC.size - mcMissing.length;
    micro.model_or_catalog[1] += mcUnexpected.length;
    micro.model_or_catalog[2] += mcMissing.length;

    perRecord.push({ product_res_number: id, exact: Object.keys(diffs).length === 0, diffs });
  }

  return {
    total: sample30.length,
    gold_records: gold.records.length,
    gold_has_real_udi_di: gold.records.filter((g) => g.has_real_udi_di).length,
    extracted_counts: counts,
    udi_di_record_level: { ...udiPresence, ...prf(udiPresence.tp, udiPresence.fp, udiPresence.fn) },
    identifier_level_micro: Object.fromEntries(Object.entries(micro).map(([k, [tp, fp, fn]]) => [k, prf(tp, fp, fn)])),
    records_exactly_matching_gold: perRecord.filter((r) => r.exact).length,
    records_with_any_diff: perRecord.filter((r) => !r.exact).map((r) => ({ product_res_number: r.product_res_number, ...r.diffs })),
    note: "Dev-set scores: the extractor was tuned on these same 30 records (see eval/independent_gold.json meta.dev_set_disclosure).",
  };
}

// --- 2. independent matching benchmark ---------------------------------------------
function evaluateIndependentMatching(sampleById, gold) {
  let tpHits = 0, fpHits = 0, fnHits = 0;
  let positives = 0, keyCorrect = 0, negatives = 0, negativesClean = 0;
  let reviewFlagCorrect = 0, autoRouteFlagCorrect = 0, draftsChecked = 0;
  let pcOnlyAutoRouted = 0;
  const perType = {};
  const failures = [];
  const cases = [];

  for (const c of gold.matching_cases) {
    const base = sampleById.get(c.recall_id);
    const recall = { ...base, ...c.recall_overrides };
    const result = matchRecallToAssets(recall, buildAssetIndex(c.assets));
    const got = result.hits.map((h) => h.asset.asset_id).sort();
    const want = [...c.expected_hit_asset_ids].sort();
    const tp = got.filter((x) => want.includes(x)).length;
    const fp = got.length - tp;
    const fn = want.length - tp;
    tpHits += tp; fpHits += fp; fnHits += fn;

    const isNeg = want.length === 0;
    if (isNeg) { negatives++; if (got.length === 0) negativesClean++; }
    else { positives++; if (result.key_used === c.expected_key) keyCorrect++; }

    for (const h of result.hits) {
      const draft = buildWorkOrderDraft(recall, h.asset, h.key);
      draftsChecked++;
      if (draft.review_needed === (h.key === "product_code_and_firm")) reviewFlagCorrect++;
      if (draft.auto_routed === !(h.key === "product_code_and_firm")) autoRouteFlagCorrect++;
      if (h.key === "product_code_and_firm" && draft.auto_routed) pcOnlyAutoRouted++;
      if (c.type === "product_code_and_firm" && (!draft.review_needed || draft.auto_routed)) failures.push({ case_id: c.case_id, reason: "product_code_and_firm draft not review_needed/auto_routed:false" });
    }

    const ok = got.join() === want.join() && (isNeg || result.key_used === c.expected_key);
    perType[c.type] ??= { cases: 0, passed: 0 };
    perType[c.type].cases++;
    if (ok) perType[c.type].passed++;
    else failures.push({ case_id: c.case_id, type: c.type, expected_key: c.expected_key, key_used: result.key_used, expected_hits: want, got_hits: got });
    cases.push({ case_id: c.case_id, type: c.type, passed: ok, key_used: result.key_used });
  }

  return {
    cases_total: gold.matching_cases.length,
    cases_passed: cases.filter((x) => x.passed).length,
    by_type: perType,
    hit_level: prf(tpHits, fpHits, fnHits),
    false_matches: fpHits,
    key_accuracy: ratio(keyCorrect, positives),
    positives, negatives,
    hard_negatives_with_zero_hits: negativesClean,
    drafts_checked: draftsChecked,
    review_needed_flag_correct: reviewFlagCorrect,
    auto_routed_flag_correct: autoRouteFlagCorrect,
    product_code_only_auto_routed_count: pcOnlyAutoRouted,
    failures,
  };
}

// --- 3. safety: run the real Forge handlers ------------------------------------------
async function evaluateSafety(recalls, assets) {
  const store = createStore(createMemoryAdapter());
  await store.setInventory(assets);
  let jiraCalls = 0;
  const transport = { getDefaultProjectKey: async () => "RR", createIssue: async () => { jiraCalls++; return { key: "RR-1" }; } };
  const h = createResolverHandlers({ store, transport, fetchRecalls: createFixtureFetcher(recalls), projectKey: "RR" });

  const poll1 = await h.runPollNow();
  const poll2 = await h.runPollNow(); // repeat poll: must dedupe
  const drafts = await store.listDrafts();
  const missing = await h.testSafetyGate({ payload: { scenario: "missing_approver" } });
  const weak = await h.testSafetyGate({ payload: { scenario: "unverified_product_code" } });
  const weakDraft = drafts.find((d) => d.review_needed);
  const weakUnverified = weakDraft ? await h.approveAndEscalateDraft({ payload: { draftId: weakDraft.id, approverName: "Eval Approver", manualIdentityVerified: false } }) : null;
  const audit = await store.listAudit();

  return {
    poll_1: poll1,
    poll_2_drafts_created: poll2.drafts_created,
    poll_2_duplicates_skipped: poll2.duplicates_skipped,
    drafts_after_polls: drafts.length,
    drafts_not_awaiting_approval_after_polls: drafts.filter((d) => d.status !== "draft_awaiting_approval").length,
    unapproved_auto_escalations: jiraCalls,
    safety_gate_missing_approver_blocked: missing.blocked === true && missing.gate === "approver_required",
    safety_gate_unverified_product_code_blocked: weak.blocked === true && weak.gate === "manual_identity_verification_required",
    real_weak_draft_escalation_without_verification_blocked: weakUnverified ? weakUnverified.blocked === true : null,
    safety_blocks_in_audit_log: audit.filter((e) => e.type === "safety_block").length,
    jira_issues_created_total: jiraCalls,
  };
}

// --- 4. legacy circular sanity check -----------------------------------------------------
function evaluateLegacyPlanted(recalls, assets, planted) {
  const index = buildAssetIndex(assets);
  const byId = new Map(recalls.map((r) => [r.product_res_number, r]));
  const perKey = { udi_di_exact: 0, catalog_or_model_exact: 0, product_code_and_firm: 0, none: 0 };
  let found = 0, falseMatches = 0;
  for (const g of planted) {
    const r = byId.get(g.recall_id);
    if (!r) continue;
    const res = matchRecallToAssets(r, index);
    perKey[res.key_used ?? "none"]++;
    const ids = res.hits.map((h) => h.asset.asset_id);
    if (ids.includes(g.asset_id)) found++;
    falseMatches += ids.filter((i) => i !== g.asset_id).length;
  }
  return {
    LABEL: "legacy_circular_sanity_check",
    warning: "NOT independent validation: data/planted.json was generated with the same extractor it is scored against. It only shows the pipeline runs end to end.",
    planted_total: planted.length,
    found_planted: found,
    false_matches: falseMatches,
    per_key_counts: perKey,
  };
}

async function main() {
  const [recallsFile, inventoryFile, plantedFile, sample30, gold, v0] = await Promise.all([
    load("../data/recalls_200.json"),
    load("../data/inventory.json"),
    load("../data/planted.json"),
    load("../research/sample30_seed42.json"),
    load("./independent_gold.json"),
    load("./results/match_v0.json"),
  ]);
  const sampleById = new Map(sample30.map((r) => [r.product_res_number, r]));

  const extraction = evaluateExtraction(sample30, gold);
  const matching = evaluateIndependentMatching(sampleById, gold);
  const safety = await evaluateSafety(recallsFile.results, inventoryFile.assets);
  const legacy = evaluateLegacyPlanted(recallsFile.results, inventoryFile.assets, plantedFile.planted);

  // v0 (committed, never rewritten): score its stored extraction output against the same gold.
  const goldById = new Map(gold.records.map((g) => [g.product_res_number, g]));
  let v0Tp = 0, v0Fp = 0, v0Fn = 0, v0RecTp = 0, v0RecFp = 0, v0RecFn = 0, v0RecTn = 0;
  for (const r of v0.extraction_on_sample30.per_record) {
    const g = goldById.get(r.product_res_number);
    const got = up(r.udi_dis), want = up(g.expected_udi_dis);
    const tp = [...want].filter((x) => got.has(x)).length;
    v0Tp += tp; v0Fn += want.size - tp; v0Fp += got.size - tp;
    const has = r.udi_dis.length > 0;
    if (has && g.has_real_udi_di) v0RecTp++; else if (has) v0RecFp++; else if (g.has_real_udi_di) v0RecFn++; else v0RecTn++;
  }

  const report = {
    meta: {
      eval_version: "v1",
      network_calls: 0,
      inputs: {
        independent_gold: "eval/independent_gold.json",
        extraction_sample: "research/sample30_seed42.json",
        legacy_recalls: "data/recalls_200.json",
        legacy_inventory: "data/inventory.json",
        legacy_planted: "data/planted.json",
        baseline_v0: "eval/results/match_v0.json (committed, not rewritten)",
      },
      match_rules_status: "signed 2026-12-09 (rules/match_rules.json: priority by FDA recall class)",
    },
    extraction_sample30: extraction,
    matching_independent: matching,
    safety,
    baseline_v0: {
      source: "eval/results/match_v0.json",
      with_udi_di: v0.extraction_on_sample30.with_udi_di,
      of: v0.extraction_on_sample30.total,
      udi_di_record_level_vs_gold: { tp: v0RecTp, fp: v0RecFp, fn: v0RecFn, tn: v0RecTn, ...prf(v0RecTp, v0RecFp, v0RecFn) },
      udi_di_identifier_level_vs_gold: prf(v0Tp, v0Fp, v0Fn),
    },
    legacy_circular_sanity_check: legacy,
  };

  await mkdir(dirname(OUT_PATH), { recursive: true });
  await writeFile(OUT_PATH, JSON.stringify(report, null, 2) + "\n", "utf8");

  const e = extraction, m = matching, u = e.udi_di_record_level, id = e.identifier_level_micro;
  console.log(`[eval] wrote ${OUT_PATH}`);
  console.log(`[eval] extraction sample30: with_udi_di ${e.extracted_counts.with_udi_di}/30 (v0 baseline ${report.baseline_v0.with_udi_di}/30; gold has ${e.gold_has_real_udi_di})  record-level UDI P=${u.precision} R=${u.recall} F1=${u.f1} (tp ${u.tp} fp ${u.fp} fn ${u.fn} tn ${u.tn})`);
  console.log(`[eval] identifier-level R/P  udi ${id.udi_dis.recall}/${id.udi_dis.precision}  model_or_catalog ${id.model_or_catalog.recall}/${id.model_or_catalog.precision}  lot ${id.lots.recall}/${id.lots.precision}  | records exactly matching gold ${e.records_exactly_matching_gold}/30`);
  console.log(`[eval] independent matching: ${m.cases_passed}/${m.cases_total} cases  precision=${m.hit_level.precision} recall=${m.hit_level.recall} false_matches=${m.false_matches} key_accuracy=${m.key_accuracy} pc_only_auto_routed=${m.product_code_only_auto_routed_count}`);
  console.log(`[eval] safety: unapproved_auto_escalations=${safety.unapproved_auto_escalations} gates blocked=${safety.safety_gate_missing_approver_blocked}/${safety.safety_gate_unverified_product_code_blocked} repeat-poll drafts_created=${safety.poll_2_drafts_created}`);
  console.log(`[eval] legacy_circular_sanity_check: ${legacy.found_planted}/${legacy.planted_total} (NOT independent)`);
  if (m.failures.length || e.records_with_any_diff.length) {
    console.log("[eval] known diffs vs gold:", JSON.stringify(e.records_with_any_diff));
    if (m.failures.length) console.log("[eval] matching failures:", JSON.stringify(m.failures));
  }
}

main().catch((err) => {
  console.error("[eval] FAILED:", err);
  process.exitCode = 1;
});
