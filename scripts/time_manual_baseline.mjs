#!/usr/bin/env node
// scripts/time_manual_baseline.mjs
//
// Interactive CLI timer for measuring the manual recall-to-inventory lookup
// baseline across 3 realistic openFDA recall alerts against data/inventory.json.
// Logs elapsed seconds and accuracy to eval/results/manual_baseline_template.json
// so a human operator can finish the baseline check in <5 minutes.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { stdin as defaultInput, stdout as defaultOutput } from "node:process";
import { buildAssetIndex, matchRecallToAssets, _internal as matchInternal } from "../src/match.js";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(SCRIPT_DIR, "..");

export const DEFAULT_RECALLS_PATH = resolve(ROOT, "data/recalls_200.json");
export const DEFAULT_INVENTORY_PATH = resolve(ROOT, "data/inventory.json");
export const DEFAULT_OUTPUT_PATH = resolve(ROOT, "eval/results/manual_baseline_template.json");

// Three concise, real openFDA recalls from data/recalls_200.json that cover all
// three matching tiers (udi_di_exact, catalog_or_model_exact, product_code_and_firm)
// and each match a single unambiguous asset in data/inventory.json.
export const DEFAULT_BASELINE_RECALL_IDS = [
  "Z-0195-2026", // Class II, Baxter Healthcare Corporation, udi_di_exact -> AST-00001
  "Z-1314-2025", // Class I,  DePuy Mitek, catalog_or_model_exact -> AST-00023
  "Z-2282-2026", // Class II, Stryker Corporation, product_code_and_firm -> AST-00013
];

const round2 = (n) => Math.round(n * 100) / 100;
const round4 = (n) => Math.round(n * 10000) / 10000;

/**
 * Parse a comma/space/semicolon-separated list of asset IDs entered by the operator.
 * Empty strings or "none" / "n/a" return [].
 * @param {string} raw
 * @returns {string[]}
 */
export function parseAssetIdsInput(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed || /^(?:none|n\/a|na|0)$/i.test(trimmed)) return [];
  const tokens = trimmed
    .split(/[\s,;]+/)
    .map((t) => t.trim().replace(/^["'`]+|["'`]+$/g, "").toUpperCase())
    .filter((t) => t.length > 0 && !/^(?:NONE|N\/A|NA)$/i.test(t));
  return [...new Set(tokens)].sort();
}

/**
 * Score an operator's entered asset IDs against expected asset IDs.
 * @param {string[]} enteredIds
 * @param {string[]} expectedIds
 */
export function scoreAttempt(enteredIds, expectedIds) {
  const got = [...new Set(enteredIds.map((x) => String(x).trim().toUpperCase()))].sort();
  const want = [...new Set(expectedIds.map((x) => String(x).trim().toUpperCase()))].sort();
  const wantSet = new Set(want);
  const gotSet = new Set(got);

  const tp = got.filter((id) => wantSet.has(id)).length;
  const extra_asset_ids = got.filter((id) => !wantSet.has(id));
  const missing_asset_ids = want.filter((id) => !gotSet.has(id));
  const fp = extra_asset_ids.length;
  const fn = missing_asset_ids.length;

  const exact_match = fp === 0 && fn === 0;
  const precision = tp + fp === 0 ? (fn === 0 ? 1 : 0) : round4(tp / (tp + fp));
  const recall = tp + fn === 0 ? 1 : round4(tp / (tp + fn));

  return {
    exact_match,
    tp,
    fp,
    fn,
    precision,
    recall,
    missing_asset_ids,
    extra_asset_ids,
  };
}

/**
 * Select the baseline recall tasks and compute ground-truth matches against inventory.
 * @param {Array<object>} recalls
 * @param {Array<object>} assets
 * @param {string[]} [recallIds]
 */
export function selectBaselineTasks(recalls, assets, recallIds = DEFAULT_BASELINE_RECALL_IDS) {
  const byId = new Map(recalls.map((r) => [r.product_res_number, r]));
  const index = buildAssetIndex(assets);

  return recallIds.map((id) => {
    const recall = byId.get(id);
    if (!recall) {
      throw new Error(`Baseline recall ${id} not found in recalls dataset`);
    }
    const matched = matchRecallToAssets(recall, index);
    const expectedAssetIds = matched.hits.map((h) => h.asset.asset_id).sort();
    return {
      recall_id: recall.product_res_number,
      recalling_firm: recall.recalling_firm ?? null,
      product_code: recall.product_code ?? null,
      device_class: matchInternal.normalizeDeviceClass(recall) ?? "Unclassified", // informational only
      recall_class: matchInternal.recallClassOf(recall) ?? "Unclassified",
      product_description: recall.product_description ?? "",
      code_info: recall.code_info ?? "",
      reason_for_recall: recall.reason_for_recall ?? "",
      expected_match_key: matched.key_used,
      expected_asset_ids: expectedAssetIds,
    };
  });
}

/**
 * Format a single recall alert for terminal display (never reveals expected asset IDs).
 * @param {object} task
 * @param {number} index - 0-based index
 * @param {number} total
 */
export function formatRecallAlert(task, index, total) {
  const divider = "=".repeat(72);
  return [
    "",
    divider,
    `ALERT ${index + 1}/${total}: ${task.recall_id} (FDA recall ${task.recall_class}; device class ${task.device_class}, info only)`,
    divider,
    `Recalling Firm : ${task.recalling_firm}`,
    `Product Code   : ${task.product_code}`,
    `Product Desc   : ${task.product_description}`,
    `Code Info      : ${task.code_info}`,
    `Reason         : ${task.reason_for_recall}`,
    divider,
    "Search data/inventory.json for matching asset_id(s) (e.g. AST-00123).",
  ].join("\n");
}

function median(nums) {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? round2((sorted[mid - 1] + sorted[mid]) / 2) : round2(sorted[mid]);
}

/**
 * Build the structured manual baseline report JSON object.
 */
export function buildBaselineReport({
  status = "completed",
  operator = null,
  inventorySize = 0,
  trials = [],
  startedAt = null,
  completedAt = null,
}) {
  const timed = trials.filter((t) => typeof t.elapsed_seconds === "number");
  const totalElapsed = timed.length ? round2(timed.reduce((s, t) => s + t.elapsed_seconds, 0)) : null;
  const meanElapsed = timed.length ? round2(totalElapsed / timed.length) : null;
  const medianElapsed = timed.length ? median(timed.map((t) => t.elapsed_seconds)) : null;
  const exactMatches = trials.filter((t) => t.score?.exact_match === true).length;

  return {
    meta: {
      schema_version: "manual_baseline_v1",
      status,
      operator,
      inventory_source: "data/inventory.json",
      inventory_asset_count: inventorySize,
      recalls_source: "data/recalls_200.json",
      command: "node scripts/time_manual_baseline.mjs",
      started_at: startedAt,
      completed_at: completedAt,
      note:
        status === "pending_manual_run"
          ? "Template awaiting a live human-timed baseline run via `node scripts/time_manual_baseline.mjs`."
          : "Human-timed manual lookup of 3 real openFDA recalls against data/inventory.json.",
    },
    summary: {
      alerts_total: trials.length,
      alerts_completed: timed.length,
      exact_matches: status === "pending_manual_run" ? null : exactMatches,
      total_elapsed_seconds: totalElapsed,
      mean_seconds_per_alert: meanElapsed,
      median_seconds_per_alert: medianElapsed,
    },
    trials,
  };
}

/**
 * Build an unfilled template JSON object ready to be populated by a live human run.
 */
export function buildPendingTemplate(tasks, inventorySize) {
  const trials = tasks.map((task, idx) => ({
    alert_number: idx + 1,
    recall_id: task.recall_id,
    device_class: task.device_class,
    recall_class: task.recall_class,
    recalling_firm: task.recalling_firm,
    product_code: task.product_code,
    expected_match_key: task.expected_match_key,
    expected_asset_ids: task.expected_asset_ids,
    entered_asset_ids: null,
    elapsed_seconds: null,
    started_at: null,
    completed_at: null,
    score: null,
  }));

  return buildBaselineReport({
    status: "pending_manual_run",
    operator: null,
    inventorySize,
    trials,
    startedAt: null,
    completedAt: null,
  });
}

function createPromptReader(input, output) {
  const rl = createInterface({ input, output });
  const queue = [];
  const waiters = [];
  let closed = false;

  rl.on("line", (line) => {
    if (waiters.length > 0) waiters.shift().resolve(line);
    else queue.push(line);
  });
  rl.on("close", () => {
    closed = true;
    while (waiters.length > 0) {
      waiters.shift().reject(new Error("Input closed before prompt was answered"));
    }
  });

  return {
    question(promptText) {
      output.write(promptText);
      if (queue.length > 0) return Promise.resolve(queue.shift());
      if (closed) return Promise.reject(new Error("Input closed before prompt was answered"));
      return new Promise((resolve, reject) => waiters.push({ resolve, reject }));
    },
    close() {
      rl.close();
    },
  };
}

/**
 * Run an interactive timed manual baseline session.
 */
export async function runBaselineSession({
  recalls,
  assets,
  recallIds = DEFAULT_BASELINE_RECALL_IDS,
  input = defaultInput,
  output = defaultOutput,
  now = () => Date.now(),
  operator = null,
  outputPath = DEFAULT_OUTPUT_PATH,
  writeOutput = true,
}) {
  const tasks = selectBaselineTasks(recalls, assets, recallIds);
  const rl = createPromptReader(input, output);
  const writeLine = (line = "") => output.write(`${line}\n`);

  try {
    writeLine("RecallRouter — Manual Recall-to-Inventory Lookup Baseline Timer");
    writeLine(`Inventory file: data/inventory.json (${assets.length} synthetic assets)`);
    writeLine(`Alerts to time: ${tasks.length} realistic openFDA recalls (<5 min total)`);
    writeLine("Tip: Keep data/inventory.json open in another terminal or editor (Cmd+F / grep / jq).");
    writeLine("");

    let resolvedOperator = operator;
    if (!resolvedOperator) {
      const answer = await rl.question("Operator name (press Enter for 'Manual Operator'): ");
      resolvedOperator = answer.trim() || "Manual Operator";
    }

    const sessionStartMs = now();
    const trials = [];

    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i];
      await rl.question(`\nPress Enter when ready to reveal Alert ${i + 1}/${tasks.length} and start the timer...`);

      const startMs = now();
      writeLine(formatRecallAlert(task, i, tasks.length));
      const rawAnswer = await rl.question("Matching asset_id(s) (comma-separated, or 'none'): ");
      const endMs = now();

      const elapsedSeconds = round2(Math.max(0, (endMs - startMs) / 1000));
      const enteredAssetIds = parseAssetIdsInput(rawAnswer);
      const score = scoreAttempt(enteredAssetIds, task.expected_asset_ids);

      writeLine(
        `Recorded ${elapsedSeconds.toFixed(2)}s | Entered: [${enteredAssetIds.join(", ") || "none"}] | ` +
          `Expected: [${task.expected_asset_ids.join(", ") || "none"}] | ` +
          `${score.exact_match ? "EXACT MATCH" : "MISMATCH"}`
      );

      trials.push({
        alert_number: i + 1,
        recall_id: task.recall_id,
        device_class: task.device_class,
        recall_class: task.recall_class,
        recalling_firm: task.recalling_firm,
        product_code: task.product_code,
        expected_match_key: task.expected_match_key,
        expected_asset_ids: task.expected_asset_ids,
        entered_asset_ids: enteredAssetIds,
        elapsed_seconds: elapsedSeconds,
        started_at: new Date(startMs).toISOString(),
        completed_at: new Date(endMs).toISOString(),
        score,
      });
    }

    const sessionEndMs = now();
    const report = buildBaselineReport({
      status: "completed",
      operator: resolvedOperator,
      inventorySize: assets.length,
      trials,
      startedAt: new Date(sessionStartMs).toISOString(),
      completedAt: new Date(sessionEndMs).toISOString(),
    });

    if (writeOutput && outputPath) {
      await mkdir(dirname(outputPath), { recursive: true });
      await writeFile(outputPath, JSON.stringify(report, null, 2) + "\n", "utf8");
      writeLine(`\nSaved manual baseline log to ${outputPath}`);
    }

    writeLine(
      `Summary: ${report.summary.exact_matches}/${report.summary.alerts_total} exact | ` +
        `total=${report.summary.total_elapsed_seconds}s | mean=${report.summary.mean_seconds_per_alert}s/alert`
    );

    return report;
  } finally {
    rl.close();
  }
}

function parseCliArgs(argv) {
  const opts = { initTemplate: false, help: false, operator: null, outputPath: DEFAULT_OUTPUT_PATH };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--init-template") opts.initTemplate = true;
    else if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--operator" && argv[i + 1]) opts.operator = argv[++i];
    else if (arg === "--output" && argv[i + 1]) opts.outputPath = resolve(process.cwd(), argv[++i]);
  }
  return opts;
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    console.log("Usage: node scripts/time_manual_baseline.mjs [--operator <name>] [--output <path>] [--init-template]");
    return;
  }

  const [recallsFile, inventoryFile, classFile] = await Promise.all([
    readFile(DEFAULT_RECALLS_PATH, "utf8").then(JSON.parse),
    readFile(DEFAULT_INVENTORY_PATH, "utf8").then(JSON.parse),
    readFile(resolve(ROOT, "data/recall_classifications.json"), "utf8").then(JSON.parse),
  ]);
  // FDA recall class comes from the openFDA enforcement record, not the recall record.
  recallsFile.results = recallsFile.results.map((r) => ({ ...r, recall_classification: classFile.classifications[r.product_res_number] ?? null }));

  if (opts.initTemplate) {
    const tasks = selectBaselineTasks(recallsFile.results, inventoryFile.assets);
    const template = buildPendingTemplate(tasks, inventoryFile.assets.length);
    await mkdir(dirname(opts.outputPath), { recursive: true });
    await writeFile(opts.outputPath, JSON.stringify(template, null, 2) + "\n", "utf8");
    console.log(`[manual-baseline] wrote pending template to ${opts.outputPath}`);
    return;
  }

  await runBaselineSession({
    recalls: recallsFile.results,
    assets: inventoryFile.assets,
    operator: opts.operator,
    outputPath: opts.outputPath,
    writeOutput: true,
  });
}

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((err) => {
    console.error("[manual-baseline] FAILED:", err);
    process.exitCode = 1;
  });
}
