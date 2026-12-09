import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  buildEnforcementUrl,
  classificationMap,
  joinRecallClassification,
  normalizeRecallClass,
} from "../src/classification.js";
import { createOpenFdaFetcher, runScheduledPoll } from "../src/forge/trigger.js";
import { createMemoryAdapter, createStore } from "../src/forge/storage.js";
import { buildJiraPayload } from "../src/forge/jira.js";
import { explainDraft, listPendingDrafts } from "../src/forge/rovo.js";
import { matchRecallsToInventory } from "../src/match.js";

// Trimmed real openFDA records (recall records carry no classification; enforcement records do).
const fx = JSON.parse(readFileSync(resolve(import.meta.dirname, "fixtures/openfda_recall_enforcement.json"), "utf8"));

describe("recall <-> enforcement join (fixture shaped like real openFDA records)", () => {
  it("recall records have no classification field; enforcement records do", () => {
    for (const r of fx.recalls) expect(r).not.toHaveProperty("classification");
    for (const e of fx.enforcement) expect(["Class I", "Class II", "Class III"]).toContain(e.classification);
  });

  it("joins on product_res_number == recall_number (and event ids agree)", () => {
    const joined = joinRecallClassification(fx.recalls, fx.enforcement);
    const byId = Object.fromEntries(joined.map((r) => [r.product_res_number, r]));
    expect(byId["Z-0009-2026"].recall_classification).toBe("Class II");
    expect(byId["Z-2372-2023"].recall_classification).toBe("Class I");
    for (const r of joined) {
      const e = fx.enforcement.find((x) => x.recall_number === r.product_res_number);
      expect(e.event_id).toBe(r.res_event_number);
    }
  });

  it("a Class I recall of a device_class 2 record is P1 (device class ignored)", () => {
    const joined = joinRecallClassification(fx.recalls, fx.enforcement);
    const asset = { asset_id: "AST-1", device_name: "x", manufacturer: "Covidien LP", product_code: fx.recalls[1].product_code, location: "L", department: "D" };
    const { drafts } = matchRecallsToInventory(joined, [asset]);
    const d = drafts.find((x) => x.recall.product_res_number === "Z-2372-2023");
    expect(d.priority).toBe("P1-same-day");
    expect(d.recall.device_class).toBe("Class II");
  });

  it("an unmatched recall number leaves recall_classification null (join failure is not guessed)", () => {
    const joined = joinRecallClassification(fx.recalls, [fx.enforcement[0]]);
    expect(joined.find((r) => r.product_res_number === "Z-2372-2023").recall_classification).toBeNull();
  });

  it("normalizeRecallClass accepts only the three FDA labels", () => {
    expect(normalizeRecallClass("Class I")).toBe("Class I");
    expect(normalizeRecallClass(" Class III ")).toBe("Class III");
    for (const bad of [undefined, null, "", "1", "Class IV", "Unclassified"]) expect(normalizeRecallClass(bad)).toBeNull();
    expect(classificationMap([{ recall_number: "Z-1", classification: "Class IV" }]).size).toBe(0);
  });

  it("builds an enforcement URL by recall number", () => {
    const url = buildEnforcementUrl(["Z-0009-2026", "Z-2372-2023"]);
    expect(url).toContain("/device/enforcement.json?search=recall_number:(");
    expect(url).toContain('"Z-0009-2026"+OR+"Z-2372-2023"');
  });
});

function fakeFetch({ enforcementOk = true } = {}) {
  const calls = [];
  const f = async (url) => {
    calls.push(url);
    if (url.includes("/device/enforcement.json")) {
      return enforcementOk
        ? { ok: true, status: 200, json: async () => ({ results: fx.enforcement }) }
        : { ok: false, status: 500, json: async () => ({}) };
    }
    return { ok: true, status: 200, json: async () => ({ results: fx.recalls }) };
  };
  return { f, calls };
}

describe("live fetcher classification lookup (fetch injected, no network)", () => {
  it("joins the enforcement classification onto fetched recalls", async () => {
    const { f, calls } = fakeFetch();
    const recalls = await createOpenFdaFetcher({ fetchImpl: f })({ sinceDate: "2026-01-01" });
    expect(calls.some((u) => u.includes("/device/enforcement.json"))).toBe(true);
    expect(recalls.map((r) => r.recall_classification)).toEqual(["Class II", "Class I"]);
  });

  it("enforcement lookup failure -> unclassified recalls, which become review_needed (never P3)", async () => {
    const { f } = fakeFetch({ enforcementOk: false });
    const recalls = await createOpenFdaFetcher({ fetchImpl: f })({ sinceDate: "2026-01-01" });
    expect(recalls.every((r) => r.recall_classification === null)).toBe(true);

    const store = createStore(createMemoryAdapter(), { now: () => "2026-12-09T00:00:00.000Z" });
    const inventory = [{ asset_id: "AST-1", device_name: "x", manufacturer: "Covidien LP", product_code: recalls[1].product_code, location: "L", department: "D" }];
    await runScheduledPoll({ store, fetchRecalls: async () => recalls, seedInventory: async () => inventory, now: () => "2026-12-09T00:00:00.000Z" });
    const drafts = await store.listDrafts();
    expect(drafts.length).toBeGreaterThan(0);
    for (const d of drafts) {
      expect(d.priority).toBe("review_needed");
      expect(d.classification_review_needed).toBe(true);
    }
    // sorts with P1, not last; Jira priority is Highest, never Medium
    const pending = await listPendingDrafts({}, { store });
    expect(pending.drafts[0].priority).toBe("review_needed");
    const payload = buildJiraPayload(drafts[0], { approverName: "A", projectKey: "T", approvedAt: "2026-12-09" });
    expect(payload.fields.priority.name).toBe("Highest");
    expect(payload.fields.labels).toContain("review_needed");
    expect(explainDraft(drafts[0]).priority_rule.rule).toContain("unavailable");
  });
});
