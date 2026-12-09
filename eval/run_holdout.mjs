#!/usr/bin/env node
// eval/run_holdout.mjs
//
// Honest, offline blind-holdout evaluation of src/extract.js + src/match.js
// against eval/blind_holdout.json (15 FDA-style records never used to tune the
// extractor). Writes eval/results/holdout_v1.json and prints true precision,
// recall, F1, and every real miss or false positive without post-hoc tuning.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { extractIdentifiers } from "../src/extract.js";
import { buildAssetIndex, matchRecallToAssets, buildWorkOrderDraft } from "../src/match.js";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(SCRIPT_DIR, "..");

export const DEFAULT_HOLDOUT_PATH = resolve(ROOT, "eval/blind_holdout.json");
export const DEFAULT_OUT_PATH = resolve(ROOT, "eval/results/holdout_v1.json");

const ratio = (n, d) => (d === 0 ? null : Math.round((n / d) * 10000) / 10000);
const prf = (tp, fp, fn) => {
  const precision = ratio(tp, tp + fp);
  const recall = ratio(tp, tp + fn);
  const f1 =
    precision == null || recall == null || precision + recall === 0
      ? null
      : Math.round(((2 * precision * recall) / (precision + recall)) * 10000) / 10000;
  return { tp, fp, fn, precision, recall, f1 };
};
const up = (arr) => new Set((arr ?? []).map((x) => String(x).toUpperCase()));

/**
 * Verify holdout ground-truth integrity:
 * - Every expected identifier appears verbatim (case-insensitive) in raw text
 * - Zero product_res_number overlap with dev/sample datasets (if provided)
 */
export function verifyHoldoutIntegrity(holdout, existingRecallIds = new Set()) {
  const records = holdout?.records ?? [];
  const matchingCases = holdout?.matching_cases ?? [];
  const missingFromText = [];
  const overlappingIds = [];

  for (const r of records) {
    if (existingRecallIds.has(r.product_res_number)) {
      overlappingIds.push(r.product_res_number);
    }
    const raw = `${r.product_description ?? ""}\n${r.code_info ?? ""}`.toUpperCase();
    for (const key of ["expected_udi_dis", "expected_models", "expected_catalogs", "expected_lots"]) {
      for (const val of r[key] ?? []) {
        if (!raw.includes(String(val).toUpperCase())) {
          missingFromText.push({ product_res_number: r.product_res_number, field: key, value: val });
        }
      }
    }
  }

  return {
    record_count: records.length,
    matching_case_count: matchingCases.length,
    all_expected_ids_occur_verbatim_in_text: missingFromText.length === 0,
    missing_from_text: missingFromText,
    zero_overlap_with_dev_and_sample_recalls: overlappingIds.length === 0,
    overlapping_recall_ids: overlappingIds,
  };
}

/**
 * Evaluate src/extract.js on the blind holdout records.
 */
export function evaluateHoldoutExtraction(holdout) {
  const fields = {
    udi_dis: "expected_udi_dis",
    models: "expected_models",
    catalogs: "expected_catalogs",
    lots: "expected_lots",
  };
  const micro = {
    udi_dis: [0, 0, 0],
    models: [0, 0, 0],
    catalogs: [0, 0, 0],
    lots: [0, 0, 0],
    model_or_catalog: [0, 0, 0],
  };
  const udiPresence = { tp: 0, fp: 0, fn: 0, tn: 0 };
  const perRecord = [];

  for (const r of holdout.records) {
    const e = extractIdentifiers(r);
    const hasUdi = e.udi_dis.length > 0;
    if (hasUdi && r.has_real_udi_di) udiPresence.tp++;
    else if (hasUdi && !r.has_real_udi_di) udiPresence.fp++;
    else if (!hasUdi && r.has_real_udi_di) udiPresence.fn++;
    else udiPresence.tn++;

    const diffs = {};
    for (const [field, goldKey] of Object.entries(fields)) {
      const got = up(e[field]);
      const want = up(r[goldKey]);
      const missing = [...want].filter((x) => !got.has(x));
      const unexpected = [...got].filter((x) => !want.has(x));
      micro[field][0] += want.size - missing.length;
      micro[field][1] += unexpected.length;
      micro[field][2] += missing.length;
      if (missing.length || unexpected.length) diffs[field] = { missing, unexpected };
    }

    const gotMC = up([...e.models, ...e.catalogs]);
    const wantMC = up([...(r.expected_models ?? []), ...(r.expected_catalogs ?? [])]);
    const mcMissing = [...wantMC].filter((x) => !gotMC.has(x));
    const mcUnexpected = [...gotMC].filter((x) => !wantMC.has(x));
    micro.model_or_catalog[0] += wantMC.size - mcMissing.length;
    micro.model_or_catalog[1] += mcUnexpected.length;
    micro.model_or_catalog[2] += mcMissing.length;

    perRecord.push({
      product_res_number: r.product_res_number,
      category: r.category,
      exact: Object.keys(diffs).length === 0,
      diffs,
      notes: r.notes,
    });
  }

  return {
    total: holdout.records.length,
    gold_has_real_udi_di: holdout.records.filter((r) => r.has_real_udi_di).length,
    udi_di_record_level: { ...udiPresence, ...prf(udiPresence.tp, udiPresence.fp, udiPresence.fn) },
    identifier_level_micro: Object.fromEntries(
      Object.entries(micro).map(([k, [tp, fp, fn]]) => [k, prf(tp, fp, fn)])
    ),
    records_exactly_matching_gold: perRecord.filter((r) => r.exact).length,
    real_misses_and_false_positives: perRecord
      .filter((r) => !r.exact)
      .map((r) => ({
        product_res_number: r.product_res_number,
        category: r.category,
        diffs: r.diffs,
        notes: r.notes,
      })),
  };
}

/**
 * Evaluate src/match.js (end-to-end with src/extract.js) on the blind holdout matching cases.
 */
export function evaluateHoldoutMatching(holdout) {
  const byId = new Map(holdout.records.map((r) => [r.product_res_number, r]));
  let tpHits = 0;
  let fpHits = 0;
  let fnHits = 0;
  let positives = 0;
  let keyCorrect = 0;
  let negatives = 0;
  let negativesClean = 0;
  let draftsChecked = 0;
  let reviewFlagCorrect = 0;
  let autoRouteFlagCorrect = 0;
  let pcOnlyAutoRouted = 0;
  const perType = {};
  const realMisses = [];
  const cases = [];

  for (const c of holdout.matching_cases ?? []) {
    const base = byId.get(c.recall_id);
    if (!base) {
      throw new Error(`Holdout matching case ${c.case_id} references unknown recall ${c.recall_id}`);
    }
    const recall = { ...base, ...(c.recall_overrides ?? {}) };
    const result = matchRecallToAssets(recall, buildAssetIndex(c.assets));
    const got = result.hits.map((h) => h.asset.asset_id).sort();
    const want = [...c.expected_hit_asset_ids].sort();

    const tp = got.filter((x) => want.includes(x)).length;
    const fp = got.length - tp;
    const fn = want.length - tp;
    tpHits += tp;
    fpHits += fp;
    fnHits += fn;

    const isNeg = want.length === 0;
    if (isNeg) {
      negatives++;
      if (got.length === 0) negativesClean++;
    } else {
      positives++;
      if (result.key_used === c.expected_key) keyCorrect++;
    }

    for (const h of result.hits) {
      const draft = buildWorkOrderDraft(recall, h.asset, h.key);
      draftsChecked++;
      if (draft.review_needed === (h.key === "product_code_and_firm")) reviewFlagCorrect++;
      if (draft.auto_routed === !(h.key === "product_code_and_firm")) autoRouteFlagCorrect++;
      if (h.key === "product_code_and_firm" && draft.auto_routed) pcOnlyAutoRouted++;
    }

    const ok = got.join() === want.join() && (isNeg || result.key_used === c.expected_key);
    perType[c.type] ??= { cases: 0, passed: 0 };
    perType[c.type].cases++;
    if (ok) perType[c.type].passed++;
    else {
      realMisses.push({
        case_id: c.case_id,
        recall_id: c.recall_id,
        type: c.type,
        description: c.description,
        expected_key: c.expected_key,
        key_used: result.key_used,
        expected_hits: want,
        got_hits: got,
      });
    }
    cases.push({ case_id: c.case_id, recall_id: c.recall_id, type: c.type, passed: ok, key_used: result.key_used });
  }

  return {
    cases_total: (holdout.matching_cases ?? []).length,
    cases_passed: cases.filter((x) => x.passed).length,
    by_type: perType,
    hit_level: prf(tpHits, fpHits, fnHits),
    false_matches: fpHits,
    key_accuracy: ratio(keyCorrect, positives),
    positives,
    negatives,
    hard_negatives_with_zero_hits: negativesClean,
    drafts_checked: draftsChecked,
    review_needed_flag_correct: reviewFlagCorrect,
    auto_routed_flag_correct: autoRouteFlagCorrect,
    product_code_only_auto_routed_count: pcOnlyAutoRouted,
    real_matching_misses: realMisses,
  };
}

/**
 * Run the full blind-holdout evaluation and optionally write the JSON report.
 */
export async function runHoldoutEvaluation({
  holdoutPath = DEFAULT_HOLDOUT_PATH,
  outPath = DEFAULT_OUT_PATH,
  writeReport = true,
} = {}) {
  const [holdout, sample30, recalls200] = await Promise.all([
    readFile(holdoutPath, "utf8").then(JSON.parse),
    readFile(resolve(ROOT, "research/sample30_seed42.json"), "utf8").then(JSON.parse),
    readFile(resolve(ROOT, "data/recalls_200.json"), "utf8").then(JSON.parse),
  ]);

  const existingIds = new Set([
    ...sample30.map((r) => r.product_res_number),
    ...recalls200.results.map((r) => r.product_res_number),
  ]);

  const integrity = verifyHoldoutIntegrity(holdout, existingIds);
  const extraction = evaluateHoldoutExtraction(holdout);
  const matching = evaluateHoldoutMatching(holdout);

  const report = {
    meta: {
      eval_version: "holdout_v1",
      network_calls: 0,
      holdout_source: "eval/blind_holdout.json",
      blind_protocol: holdout.meta?.blind_protocol ?? "Never tuned on holdout records.",
      match_rules_status: "signed 2026-12-09 (rules/match_rules.json: priority by FDA recall class)",
    },
    integrity,
    extraction_blind_holdout: extraction,
    matching_blind_holdout: matching,
  };

  if (writeReport && outPath) {
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  }

  return report;
}

async function main() {
  const report = await runHoldoutEvaluation();
  const e = report.extraction_blind_holdout;
  const m = report.matching_blind_holdout;
  const u = e.udi_di_record_level;
  const id = e.identifier_level_micro;

  console.log(`[holdout] wrote ${DEFAULT_OUT_PATH}`);
  console.log(
    `[holdout] integrity: ${report.integrity.record_count} records, ${report.integrity.matching_case_count} matching cases | ` +
      `verbatim_in_text=${report.integrity.all_expected_ids_occur_verbatim_in_text} | ` +
      `zero_dev_overlap=${report.integrity.zero_overlap_with_dev_and_sample_recalls}`
  );
  console.log(
    `[holdout] extraction (${e.total} blind records): UDI record-level P=${u.precision} R=${u.recall} F1=${u.f1} ` +
      `(tp=${u.tp} fp=${u.fp} fn=${u.fn} tn=${u.tn})`
  );
  console.log(
    `[holdout] identifier-level micro P/R/F1: ` +
      `udi_dis=${id.udi_dis.precision}/${id.udi_dis.recall}/${id.udi_dis.f1} ` +
      `models=${id.models.precision}/${id.models.recall}/${id.models.f1} ` +
      `catalogs=${id.catalogs.precision}/${id.catalogs.recall}/${id.catalogs.f1} ` +
      `model_or_catalog=${id.model_or_catalog.precision}/${id.model_or_catalog.recall}/${id.model_or_catalog.f1} ` +
      `lots=${id.lots.precision}/${id.lots.recall}/${id.lots.f1}`
  );
  console.log(
    `[holdout] records exactly matching gold: ${e.records_exactly_matching_gold}/${e.total}`
  );
  if (e.real_misses_and_false_positives.length > 0) {
    console.log("[holdout] HONEST EXTRACTION MISSES / FPs:");
    for (const miss of e.real_misses_and_false_positives) {
      console.log(`  - ${miss.product_res_number} [${miss.category}]: ${JSON.stringify(miss.diffs)}`);
    }
  }
  console.log(
    `[holdout] matching (${m.cases_passed}/${m.cases_total} passed): ` +
      `hit P=${m.hit_level.precision} R=${m.hit_level.recall} F1=${m.hit_level.f1} | ` +
      `false_matches=${m.false_matches} | key_accuracy=${m.key_accuracy} | ` +
      `pc_only_auto_routed=${m.product_code_only_auto_routed_count}`
  );
  if (m.real_matching_misses.length > 0) {
    console.log("[holdout] HONEST MATCHING MISSES:");
    for (const miss of m.real_matching_misses) {
      console.log(
        `  - ${miss.case_id} (${miss.recall_id}, ${miss.type}): expected ${JSON.stringify(miss.expected_hits)} (${miss.expected_key}), got ${JSON.stringify(miss.got_hits)} (${miss.key_used})`
      );
    }
  }
}

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((err) => {
    console.error("[holdout] FAILED:", err);
    process.exitCode = 1;
  });
}
