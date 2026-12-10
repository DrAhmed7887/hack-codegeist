import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createMemoryAdapter, createStore } from "../src/forge/storage.js";
import { createResolverHandlers } from "../src/forge/resolver.js";
import { runScheduledPoll, createFixtureFetcher } from "../src/forge/trigger.js";
import { sortDrafts, capDrafts, describeResult, jiraBrowsePath } from "../src/forge/dashboard_model.js";

const NOW = () => "2026-12-10T10:00:00.000Z";
const load = (rel) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));
const snapshot = () => ({ recallsFile: load("../data/recalls_200.json"), classFile: load("../data/recall_classifications.json") });
const inventory = () => load("../data/inventory.json").assets;

function forgeHandlers(store, createIssue, extra = {}) {
  return createResolverHandlers({
    store,
    transport: { getDefaultProjectKey: async () => "BIO", createIssue, getCurrentUser: async () => ({ accountId: "acct-1", displayName: "Real Engineer" }) },
    fetchRecalls: createFixtureFetcher([]),
    seedInventory: async () => inventory(),
    loadDemoSnapshot: async () => snapshot(),
    projectKey: "BIO",
    now: NOW,
    requireAccountId: true,
    ...extra,
  });
}

describe("bundled demo batch (works outside the live 30-day poll window)", () => {
  it("matches the bundled snapshot with no network, labels its date range, and dedups on a second run", async () => {
    const store = createStore(createMemoryAdapter(), { now: NOW });
    const fetchSpy = vi.fn(() => { throw new Error("network used"); });
    vi.stubGlobal("fetch", fetchSpy);
    try {
      const h = forgeHandlers(store, vi.fn());
      const first = await h.loadDemoBatch();
      expect(first.recalls_processed).toBe(200);
      expect(first.drafts_created).toBeGreaterThan(0);
      expect(first.posted_from).toBe("2025-02-04");
      expect(first.posted_to).toBe("2026-11-03");
      expect(first.source).toContain("bundled snapshot");
      expect(first.jira_issues_created).toBe(0);
      const drafts = await store.listDrafts();
      expect(drafts.length).toBe(first.drafts_created);
      expect(drafts.some((d) => d.priority?.startsWith("P1"))).toBe(true); // classes come from recall_classifications.json
      expect(drafts.every((d) => d.status === "draft_awaiting_approval")).toBe(true);

      const second = await h.loadDemoBatch();
      expect(second.drafts_created).toBe(0);
      expect(second.duplicates_skipped).toBe(first.drafts_created);

      expect(await store.getPollState()).toBeNull(); // live poll state untouched
      const state = await h.getDashboardState();
      expect(state.demo_batch_state.posted_to).toBe("2026-11-03");
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("is exactly the live pipeline: same drafts as runScheduledPoll over the same classified recalls", async () => {
    const snap = snapshot();
    const recalls = snap.recallsFile.results.map((r) => ({ ...r, recall_classification: snap.classFile.classifications[r.product_res_number] ?? null }));
    const a = createStore(createMemoryAdapter(), { now: NOW });
    const b = createStore(createMemoryAdapter(), { now: NOW });
    await runScheduledPoll({ store: a, fetchRecalls: createFixtureFetcher(recalls), seedInventory: async () => inventory(), now: NOW });
    await forgeHandlers(b, vi.fn()).loadDemoBatch();
    const ids = async (s) => (await s.listDrafts()).map((d) => `${d.id}|${d.priority}|${d.key}`).sort();
    expect(await ids(b)).toEqual(await ids(a));
  });
});

describe("Forge approval requires the physical-label attestation", () => {
  async function setup() {
    const store = createStore(createMemoryAdapter(), { now: NOW });
    const createIssue = vi.fn().mockResolvedValue({ key: "BIO-7" });
    const h = forgeHandlers(store, createIssue);
    await h.loadDemoBatch();
    const strong = (await store.listDrafts()).find((d) => !d.review_needed);
    return { store, createIssue, h, strong };
  }

  it("blocks and audits an approval without physicalLabelChecked, allows it with the flag", async () => {
    const { store, createIssue, h, strong } = await setup();
    const ctx = { accountId: "acct-1" };
    const r = await h.approveAndEscalateDraft({ payload: { draftId: strong.id, decision: "approved" }, context: ctx });
    expect(r.blocked).toBe(true);
    expect(r.gate).toBe("physical_label_check_required");
    expect(createIssue).not.toHaveBeenCalled();
    expect((await store.listAudit()).some((e) => e.type === "safety_block" && e.gate === "physical_label_check_required")).toBe(true);

    const ok = await h.approveAndEscalateDraft({ payload: { draftId: strong.id, decision: "approved", physicalLabelChecked: true }, context: ctx });
    expect(ok.ok).toBe(true);
    expect(ok.draft.approved_by).toBe("Real Engineer"); // blank typed name is no longer a factor
    expect(ok.draft.physical_label_checked).toBe(true);
  });

  it("keeps the weak-match gate on top of the label attestation", async () => {
    const { h, store, createIssue } = await setup();
    const weak = (await store.listDrafts()).find((d) => d.review_needed);
    if (!weak) return;
    const r = await h.approveAndEscalateDraft({ payload: { draftId: weak.id, decision: "approved", physicalLabelChecked: true }, context: { accountId: "acct-1" } });
    expect(r.gate).toBe("manual_identity_verification_required");
    expect(createIssue).not.toHaveBeenCalled();
  });

  it("getCurrentApprover returns the signed-in display name (read-only UI line)", async () => {
    const { h } = await setup();
    expect(await h.getCurrentApprover({ context: { accountId: "acct-1" } })).toEqual({ signedIn: true, displayName: "Real Engineer" });
    expect((await h.getCurrentApprover({ context: { accountId: "other" } })).signedIn).toBe(false);
    expect((await h.getCurrentApprover({ context: {} })).signedIn).toBe(false);
  });
});

describe("dashboard view model", () => {
  const mk = (id, priority) => ({ id, priority });
  it("sorts P1, P2, P3, review_needed", () => {
    const out = sortDrafts([mk("d", "review_needed"), mk("c", "P3-30-days"), mk("b", "P2-7-days"), mk("a", "P1-same-day"), mk("e", null)]);
    expect(out.map((d) => d.id)).toEqual(["a", "b", "c", "d", "e"]);
  });
  it("caps at 25 with a showing-N-of-M note and builds /browse links", () => {
    const many = Array.from({ length: 216 }, (_, i) => mk(`x${i}`, "P2-7-days"));
    const c = capDrafts(many);
    expect(c.shown).toHaveLength(25);
    expect(c.note).toBe("Showing 25 of 216");
    expect(capDrafts(many.slice(0, 3)).note).toBeNull();
    expect(jiraBrowsePath("BIO-7")).toBe("/browse/BIO-7");
  });
});

describe("KVS reads and dashboard source", () => {
  it("listDrafts does not issue one get per draft when the adapter can list by prefix", async () => {
    const inner = createMemoryAdapter();
    const gets = vi.fn(inner.get);
    const store = createStore({ ...inner, get: gets }, { now: NOW });
    for (let i = 0; i < 216; i++) await store.saveDraftIfNew({ id: `Z-${i}::A`, status: "draft_awaiting_approval" });
    gets.mockClear();
    expect((await store.listDrafts()).length).toBe(216);
    expect(gets.mock.calls.length).toBeLessThan(5);
  });

  it("dashboard.jsx wraps xcss with xcss(), has no typed approver field and offers the demo batch", () => {
    const src = readFileSync(new URL("../src/forge/dashboard.jsx", import.meta.url), "utf8");
    expect(src).not.toMatch(/xcss=\{\{/);
    expect(src).toContain("xcss({");
    expect(src).not.toContain('name="approver"');
    expect(src).toContain("Load demo batch");
    expect(src).toContain("shouldWrap");
    expect(src).toContain("<Spinner");
    expect(src).not.toContain("JSON.stringify");
    expect(src).toContain("I have checked the physical device label / manufacturer notice");
  });
});

describe("describeResult banner text", () => {
  it("demo batch result is a sentence, not JSON", () => {
    const r = describeResult({ ran_at: "2026-12-10T10:00:00Z", recalls_processed: 200, posted_from: "2025-02-04", posted_to: "2026-11-03", drafts_created: 229, duplicates_skipped: 0 });
    expect(r.text).toBe("Loaded 200 bundled openFDA recalls (posted 2025-02-04 to 2026-11-03): 229 new drafts, 0 already queued.");
    expect(r.text).not.toContain("{");
  });
  it("approval returns the issue key for a link", () => {
    const r = describeResult({ ok: true, issue: { key: "KAN-1" } });
    expect(r.issueKey).toBe("KAN-1");
    expect(jiraBrowsePath(r.issueKey)).toBe("/browse/KAN-1");
  });
  it("blocked and poll results", () => {
    expect(describeResult({ blocked: true, gate: "manual_identity_verification_required", message: "no" }).appearance).toBe("error");
    expect(describeResult({ recalls_fetched: 5, drafts_created: 2, duplicates_skipped: 3 }).text).toContain("2 new drafts, 3 already queued");
  });
});
