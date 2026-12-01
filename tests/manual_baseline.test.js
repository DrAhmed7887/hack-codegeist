import { describe, it, expect } from "vitest";
import { readFileSync, rmSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { PassThrough } from "node:stream";
import {
  DEFAULT_BASELINE_RECALL_IDS,
  parseAssetIdsInput,
  scoreAttempt,
  selectBaselineTasks,
  formatRecallAlert,
  buildBaselineReport,
  buildPendingTemplate,
  runBaselineSession,
} from "../scripts/time_manual_baseline.mjs";

const ROOT = resolve(import.meta.dirname, "..");

describe("scripts/time_manual_baseline.mjs", () => {
  const recalls = JSON.parse(readFileSync(resolve(ROOT, "data/recalls_200.json"), "utf8")).results;
  const assets = JSON.parse(readFileSync(resolve(ROOT, "data/inventory.json"), "utf8")).assets;

  it("parseAssetIdsInput handles empty, none/n/a, quotes, delimiters, case, and deduplication", () => {
    expect(parseAssetIdsInput("")).toEqual([]);
    expect(parseAssetIdsInput("   ")).toEqual([]);
    expect(parseAssetIdsInput("none")).toEqual([]);
    expect(parseAssetIdsInput("N/A")).toEqual([]);
    expect(parseAssetIdsInput(null)).toEqual([]);
    expect(parseAssetIdsInput('"AST-00001"')).toEqual(["AST-00001"]);
    expect(parseAssetIdsInput("ast-00023, 'AST-00001'; AST-00023")).toEqual(["AST-00001", "AST-00023"]);
  });

  it("scoreAttempt computes exact_match, precision, recall, and diffs cleanly", () => {
    expect(scoreAttempt(["ast-00001"], ["AST-00001", "AST-00001"])).toEqual({
      exact_match: true,
      tp: 1,
      fp: 0,
      fn: 0,
      precision: 1,
      recall: 1,
      missing_asset_ids: [],
      extra_asset_ids: [],
    });

    expect(scoreAttempt(["AST-00001", "AST-99999"], ["AST-00001", "AST-00002"])).toEqual({
      exact_match: false,
      tp: 1,
      fp: 1,
      fn: 1,
      precision: 0.5,
      recall: 0.5,
      missing_asset_ids: ["AST-00002"],
      extra_asset_ids: ["AST-99999"],
    });

    expect(scoreAttempt([], [])).toEqual({
      exact_match: true,
      tp: 0,
      fp: 0,
      fn: 0,
      precision: 1,
      recall: 1,
      missing_asset_ids: [],
      extra_asset_ids: [],
    });
  });

  it("selectBaselineTasks selects 3 real openFDA recalls covering all 3 match tiers against data/inventory.json", () => {
    const tasks = selectBaselineTasks(recalls, assets);
    expect(tasks).toHaveLength(3);
    expect(tasks.map((t) => t.recall_id)).toEqual(DEFAULT_BASELINE_RECALL_IDS);
    expect(tasks.map((t) => t.expected_match_key)).toEqual([
      "udi_di_exact",
      "catalog_or_model_exact",
      "product_code_and_firm",
    ]);
    expect(tasks.map((t) => t.expected_asset_ids)).toEqual([
      ["AST-00001"],
      ["AST-00023"],
      ["AST-00013"],
    ]);

    expect(() => selectBaselineTasks(recalls, assets, ["Z-DOES-NOT-EXIST"])).toThrow(/not found/);
  });

  it("formatRecallAlert prints recall fields without leaking expected_asset_ids", () => {
    const tasks = selectBaselineTasks(recalls, assets);
    const rendered = formatRecallAlert(tasks[0], 0, 3);
    expect(rendered).toContain("ALERT 1/3: Z-0195-2026");
    expect(rendered).toContain("Baxter Healthcare Corporation");
    expect(rendered).toContain("00085412046327");
    expect(rendered).not.toContain("expected_asset_ids");
    expect(rendered).not.toContain(tasks[0].expected_asset_ids[0]);
  });

  it("buildPendingTemplate and buildBaselineReport compute timing statistics for odd, even, and pending trials", () => {
    const tasks = selectBaselineTasks(recalls, assets);
    const pending = buildPendingTemplate(tasks, assets.length);
    expect(pending.meta.status).toBe("pending_manual_run");
    expect(pending.summary.alerts_total).toBe(3);
    expect(pending.summary.alerts_completed).toBe(0);
    expect(pending.summary.total_elapsed_seconds).toBeNull();
    expect(pending.summary.exact_matches).toBeNull();

    const evenReport = buildBaselineReport({
      status: "completed",
      operator: "Test Biomed",
      inventorySize: 500,
      trials: [
        { elapsed_seconds: 10, score: { exact_match: true } },
        { elapsed_seconds: 30, score: { exact_match: false } },
      ],
    });
    expect(evenReport.summary.total_elapsed_seconds).toBe(40);
    expect(evenReport.summary.mean_seconds_per_alert).toBe(20);
    expect(evenReport.summary.median_seconds_per_alert).toBe(20);
    expect(evenReport.summary.exact_matches).toBe(1);
  });

  it("runBaselineSession times 3 interactive alerts end-to-end and writes JSON output", async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    let captured = "";
    output.on("data", (chunk) => {
      captured += chunk.toString("utf8");
    });

    // Clock sequence: sessionStart, t1Start, t1End(+12.5s), t2Start, t2End(+25s), t3Start, t3End(+40.25s), sessionEnd
    const timestamps = [
      1_700_000_000_000,
      1_700_000_001_000,
      1_700_000_013_500,
      1_700_000_020_000,
      1_700_000_045_000,
      1_700_000_050_000,
      1_700_000_090_250,
      1_700_000_091_000,
    ];
    let tick = 0;
    const now = () => timestamps[Math.min(tick++, timestamps.length - 1)];

    const tmpOut = join(tmpdir(), `recallrouter_manual_baseline_${Date.now()}.json`);

    // Scripted user responses: Enter to start alert 1, answer 1, Enter, answer 2, Enter, answer 3
    const scriptedLines = ["", "AST-00001", "", "AST-00023", "", "AST-99999"];
    for (const line of scriptedLines) {
      input.write(`${line}\n`);
    }
    input.end();

    try {
      const report = await runBaselineSession({
        recalls,
        assets,
        input,
        output,
        now,
        operator: "Dr. Ahmed Zayed",
        outputPath: tmpOut,
        writeOutput: true,
      });

      expect(report.meta.status).toBe("completed");
      expect(report.meta.operator).toBe("Dr. Ahmed Zayed");
      expect(report.summary.alerts_total).toBe(3);
      expect(report.summary.alerts_completed).toBe(3);
      expect(report.summary.exact_matches).toBe(2);
      expect(report.summary.total_elapsed_seconds).toBe(77.75);
      expect(report.summary.mean_seconds_per_alert).toBe(25.92);
      expect(report.summary.median_seconds_per_alert).toBe(25);
      expect(report.trials[0].elapsed_seconds).toBe(12.5);
      expect(report.trials[1].elapsed_seconds).toBe(25);
      expect(report.trials[2].elapsed_seconds).toBe(40.25);
      expect(report.trials[2].score.exact_match).toBe(false);

      expect(existsSync(tmpOut)).toBe(true);
      const saved = JSON.parse(readFileSync(tmpOut, "utf8"));
      expect(saved).toEqual(report);
      expect(captured).toContain("ALERT 1/3: Z-0195-2026");
      expect(captured).toContain("Summary: 2/3 exact");
    } finally {
      if (existsSync(tmpOut)) rmSync(tmpOut, { force: true });
    }
  });
});
