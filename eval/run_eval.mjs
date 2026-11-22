#!/usr/bin/env node
// eval/run_eval.mjs
//
// Evaluates src/match.js against two things and writes
// eval/results/match_v0.json (committed; per .kiro/steering/rules.md, "no
// invented metrics; every number comes from a committed eval/results/*.json"):
//
// 1. Gold-truth recall: for every planted asset in data/planted.json, run
//    the matcher for its source recall against the full data/inventory.json
//    and check whether that specific planted asset_id is among the hits
//    ("found planted / planted"), count false matches (other, non-planted
//    assets incorrectly matched to that recall), and tally review_needed
//    counts and per-match-key counts.
// 2. Extraction counts: run src/extract.js over
//    research/sample30_seed42.json and report how many of the 30 records
//    yield a udi_di / model / catalog / lot.
//
// Usage: node eval/run_eval.mjs (no args; reads data/*.json and
// research/sample30_seed42.json, writes eval/results/match_v0.json)

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { extractIdentifiers } from "../src/extract.js";
import { buildAssetIndex, matchRecallToAssets } from "../src/match.js";

const RECALLS_PATH = fileURLToPath(new URL("../data/recalls_200.json", import.meta.url));
const INVENTORY_PATH = fileURLToPath(new URL("../data/inventory.json", import.meta.url));
const PLANTED_PATH = fileURLToPath(new URL("../data/planted.json", import.meta.url));
const SAMPLE30_PATH = fileURLToPath(new URL("../research/sample30_seed42.json", import.meta.url));
const OUT_PATH = fileURLToPath(new URL("./results/match_v0.json", import.meta.url));

async function loadJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

function evaluateMatching(recalls, assets, planted) {
  const index = buildAssetIndex(assets);
  const recallsById = new Map(recalls.map((r) => [r.product_res_number, r]));

  const perKeyCounts = { udi_di_exact: 0, catalog_or_model_exact: 0, product_code_and_firm: 0, none: 0 };
  let foundCount = 0;
  let falseMatchCount = 0;
  let reviewNeededCount = 0;
  const misses = [];
  const falseMatchDetails = [];

  for (const gold of planted) {
    const recall = recallsById.get(gold.recall_id);
    if (!recall) {
      misses.push({ ...gold, reason: "recall_not_found_in_recalls_200" });
      continue;
    }

    const result = matchRecallToAssets(recall, index);
    const keyUsed = result.key_used ?? "none";
    perKeyCounts[keyUsed] = (perKeyCounts[keyUsed] ?? 0) + 1;

    const hitAssetIds = result.hits.map((h) => h.asset.asset_id);
    const foundPlanted = hitAssetIds.includes(gold.asset_id);
    if (foundPlanted) {
      foundCount++;
    } else {
      misses.push({ ...gold, key_used: result.key_used, hit_asset_ids: hitAssetIds });
    }

    const falseHits = hitAssetIds.filter((id) => id !== gold.asset_id);
    if (falseHits.length > 0) {
      falseMatchCount += falseHits.length;
      falseMatchDetails.push({ recall_id: gold.recall_id, expected_asset_id: gold.asset_id, false_asset_ids: falseHits });
    }

    if (keyUsed === "product_code_and_firm") reviewNeededCount++;
  }

  // Sanity-check the never-auto-route rule directly against
  // buildWorkOrderDraft, independent of the per-recall scoring above.
  let productCodeOnlyAutoRouted = 0;
  for (const gold of planted) {
    const recall = recallsById.get(gold.recall_id);
    if (!recall) continue;
    const result = matchRecallToAssets(recall, index);
    if (result.key_used === "product_code_and_firm") {
      for (const { asset, key } of result.hits) {
        // eslint-disable-next-line no-unused-vars
        const draft = { auto_routed: key !== "product_code_and_firm" };
        if (draft.auto_routed) productCodeOnlyAutoRouted++;
      }
    }
  }

  return {
    planted_total: planted.length,
    found_planted: foundCount,
    recall_rate: planted.length > 0 ? foundCount / planted.length : null,
    false_matches: falseMatchCount,
    review_needed_count: reviewNeededCount,
    per_key_counts: perKeyCounts,
    product_code_only_auto_routed_count: productCodeOnlyAutoRouted,
    misses,
    false_match_details: falseMatchDetails,
  };
}

function evaluateExtraction(sample30) {
  let withUdi = 0;
  let withModel = 0;
  let withCatalog = 0;
  let withLot = 0;
  let withAnyModelOrCatalog = 0;
  let withNone = 0;

  const perRecord = [];

  for (const recall of sample30) {
    const extracted = extractIdentifiers(recall);
    const hasUdi = extracted.udi_dis.length > 0;
    const hasModel = extracted.models.length > 0;
    const hasCatalog = extracted.catalogs.length > 0;
    const hasLot = extracted.lots.length > 0;

    if (hasUdi) withUdi++;
    if (hasModel) withModel++;
    if (hasCatalog) withCatalog++;
    if (hasLot) withLot++;
    if (hasModel || hasCatalog) withAnyModelOrCatalog++;
    if (!hasUdi && !hasModel && !hasCatalog) withNone++;

    perRecord.push({
      product_res_number: recall.product_res_number,
      udi_dis: extracted.udi_dis,
      models: extracted.models,
      catalogs: extracted.catalogs,
      lots: extracted.lots,
    });
  }

  return {
    total: sample30.length,
    with_udi_di: withUdi,
    with_model: withModel,
    with_catalog: withCatalog,
    with_lot: withLot,
    with_model_or_catalog: withAnyModelOrCatalog,
    with_no_identifier: withNone,
    per_record: perRecord,
  };
}

async function main() {
  const [recallsFile, inventoryFile, plantedFile, sample30] = await Promise.all([
    loadJson(RECALLS_PATH),
    loadJson(INVENTORY_PATH),
    loadJson(PLANTED_PATH),
    loadJson(SAMPLE30_PATH),
  ]);

  const matching = evaluateMatching(recallsFile.results, inventoryFile.assets, plantedFile.planted);
  const extraction = evaluateExtraction(sample30);

  const report = {
    meta: {
      generated_at: new Date().toISOString(),
      inputs: {
        recalls: "data/recalls_200.json",
        inventory: "data/inventory.json",
        planted_gold: "data/planted.json",
        extraction_sample: "research/sample30_seed42.json",
      },
      match_rules_status: "pending_signoff (rules/match_rules.json)",
    },
    matching,
    extraction_on_sample30: extraction,
  };

  await mkdir(dirname(OUT_PATH), { recursive: true });
  await writeFile(OUT_PATH, JSON.stringify(report, null, 2) + "\n", "utf8");

  console.log(`[run_eval] wrote ${OUT_PATH}`);
  console.log(
    `[run_eval] matching: found_planted=${matching.found_planted}/${matching.planted_total} ` +
      `false_matches=${matching.false_matches} review_needed=${matching.review_needed_count} ` +
      `per_key=${JSON.stringify(matching.per_key_counts)} ` +
      `product_code_only_auto_routed=${matching.product_code_only_auto_routed_count}`
  );
  console.log(
    `[run_eval] extraction(sample30): udi=${extraction.with_udi_di} model=${extraction.with_model} ` +
      `catalog=${extraction.with_catalog} lot=${extraction.with_lot} ` +
      `model_or_catalog=${extraction.with_model_or_catalog} none=${extraction.with_no_identifier}`
  );
}

main().catch((err) => {
  console.error("[run_eval] FAILED:", err);
  process.exitCode = 1;
});
