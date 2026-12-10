import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  verifyHoldoutIntegrity,
  evaluateHoldoutExtraction,
  evaluateHoldoutMatching,
  runHoldoutEvaluation,
} from "../eval/run_holdout.mjs";

const ROOT = resolve(import.meta.dirname, "..");

describe("Blind holdout dataset & eval/run_holdout.mjs", () => {
  const holdout = JSON.parse(readFileSync(resolve(ROOT, "eval/blind_holdout.json"), "utf8"));
  const sample30 = JSON.parse(readFileSync(resolve(ROOT, "research/sample30_seed42.json"), "utf8"));
  const recalls200 = JSON.parse(readFileSync(resolve(ROOT, "data/recalls_200.json"), "utf8"));

  it("contains 15 blind records across all 4 required categories with zero overlap against dev/sample recalls", () => {
    expect(holdout.records.length).toBe(15);
    expect(holdout.matching_cases.length).toBe(15);

    const categories = new Set(holdout.records.map((r) => r.category));
    expect(categories).toEqual(new Set(["udi_mixed", "edge_case", "negative_non_udi", "near_miss"]));

    const existingIds = new Set([
      ...sample30.map((r) => r.product_res_number),
      ...recalls200.results.map((r) => r.product_res_number),
    ]);
    const integrity = verifyHoldoutIntegrity(holdout, existingIds);
    expect(integrity.all_expected_ids_occur_verbatim_in_text).toBe(true);
    expect(integrity.missing_from_text).toEqual([]);
    expect(integrity.zero_overlap_with_dev_and_sample_recalls).toBe(true);
    expect(integrity.overlapping_recall_ids).toEqual([]);
  });

  it("verifyHoldoutIntegrity detects missing-from-text identifiers, overlaps, and malformed inputs", () => {
    expect(verifyHoldoutIntegrity({})).toEqual({
      record_count: 0,
      matching_case_count: 0,
      all_expected_ids_occur_verbatim_in_text: true,
      missing_from_text: [],
      zero_overlap_with_dev_and_sample_recalls: true,
      overlapping_recall_ids: [],
    });

    const bad = {
      records: [
        {
          product_res_number: "Z-DUP-2026",
          product_description: "Sample device",
          code_info: "UDI-DI: 00112233445566",
          expected_udi_dis: ["00112233445566", "99999999999999"],
        },
      ],
    };
    const res = verifyHoldoutIntegrity(bad, new Set(["Z-DUP-2026"]));
    expect(res.all_expected_ids_occur_verbatim_in_text).toBe(false);
    expect(res.missing_from_text).toHaveLength(1);
    expect(res.missing_from_text[0].value).toBe("99999999999999");
    expect(res.zero_overlap_with_dev_and_sample_recalls).toBe(false);
    expect(res.overlapping_recall_ids).toEqual(["Z-DUP-2026"]);
  });

  it("evaluates blind extraction honestly, reporting true precision/recall and real untuned misses", () => {
    const ext = evaluateHoldoutExtraction(holdout);
    expect(ext.total).toBe(15);
    expect(ext.udi_di_record_level.precision).toBe(1);
    expect(ext.udi_di_record_level.fp).toBe(0);
    expect(ext.udi_di_record_level.tn).toBe(4);
    expect(ext.identifier_level_micro.udi_dis.precision).toBe(1);
    expect(ext.identifier_level_micro.models.precision).toBe(1);
    expect(ext.identifier_level_micro.catalogs.precision).toBe(1);
    // Honest blind holdout surfaces genuine unseen-label misses (never tuned away).
    expect(ext.real_misses_and_false_positives.length).toBeGreaterThan(0);
    const missedIds = ext.real_misses_and_false_positives.map((m) => m.product_res_number);
    expect(missedIds).toContain("Z-9005-2026");
    expect(missedIds).toContain("Z-9007-2026");
  });

  it("evaluates blind matching with 0 false matches, 0 auto-routed product_code_and_firm hits, and honest miss reporting", () => {
    const match = evaluateHoldoutMatching(holdout);
    expect(match.cases_total).toBe(15);
    expect(match.false_matches).toBe(0);
    expect(match.hit_level.precision).toBe(1);
    expect(match.hard_negatives_with_zero_hits).toBe(match.negatives);
    expect(match.product_code_only_auto_routed_count).toBe(0);
    expect(match.review_needed_flag_correct).toBe(match.drafts_checked);
    expect(match.auto_routed_flag_correct).toBe(match.drafts_checked);
    expect(match.real_matching_misses.map((m) => m.case_id).sort()).toEqual(["BH05", "BH07"]);
  });

  it("throws if a matching case references an unknown recall ID", () => {
    expect(() =>
      evaluateHoldoutMatching({
        records: [],
        matching_cases: [{ case_id: "BAD", recall_id: "Z-NOPE", assets: [], expected_hit_asset_ids: [] }],
      })
    ).toThrow(/unknown recall Z-NOPE/);
  });

  it("runHoldoutEvaluation matches the committed eval/results/holdout_v1.json offline", async () => {
    const live = await runHoldoutEvaluation({ writeReport: false });
    const committed = JSON.parse(readFileSync(resolve(ROOT, "eval/results/holdout_v1.json"), "utf8"));
    expect(live.meta.network_calls).toBe(0);
    expect(live).toEqual(committed);
  });
});
