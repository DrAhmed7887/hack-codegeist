import { describe, it, expect, vi } from "vitest";
import { createMemoryAdapter, createStore, draftId } from "../src/forge/storage.js";
import {
  escalateDraftToJira,
  rejectDraft,
  buildJiraPayload,
  SafetyGateError,
  OPENFDA_DISCLAIMER,
  escalationLabel,
} from "../src/forge/jira.js";
import { runScheduledPoll, createFixtureFetcher, buildOpenFdaUrl, createOpenFdaFetcher } from "../src/forge/trigger.js";
import { explainRecallMatch, listPendingDrafts, checkAssetRecallStatus } from "../src/forge/rovo.js";
import { createResolverHandlers } from "../src/forge/resolver.js";

const FIXED_NOW = () => "2026-12-01T10:00:00.000Z";

function sampleInventory() {
  return [
    {
      asset_id: "AST-00001",
      device_name: "Infusion Pump Alpha",
      manufacturer: "Acme Medical",
      model: "PUMP-900",
      catalog: "CAT-900",
      udi_di: "00885914035504",
      product_code: "FRN",
      location: "ICU-A",
      department: "Critical Care",
    },
    {
      asset_id: "AST-00002",
      device_name: "Patient Monitor Beta",
      manufacturer: "Beta Devices Inc",
      model: "MON-400",
      catalog: null,
      udi_di: null,
      product_code: "MHX",
      location: "ED Bay 1",
      department: "Emergency Medicine",
    },
  ];
}

function sampleRecalls() {
  return [
    {
      product_res_number: "Z-1001-2026",
      recalling_firm: "Acme Medical",
      product_code: "FRN",
      code_info: "UDI-DI: (01) 00885914035504; Model Number: PUMP-900",
      product_description: "Infusion Pump Alpha",
      reason_for_recall: "Potential over-infusion under high pressure",
      recall_classification: "Class I",
      openfda: { device_class: ["1"] },
    },
    {
      product_res_number: "Z-1002-2026",
      recalling_firm: "Beta Devices Inc",
      product_code: "MHX",
      code_info: "No UDI or model listed in notice.",
      product_description: "Monitor accessory line",
      reason_for_recall: "Labeling discrepancy",
      recall_classification: "Class II",
      openfda: { device_class: ["2"] },
    },
  ];
}

describe("Forge KVS storage abstraction", () => {
  it("persists inventory, deduplicates drafts by recall_id::asset_id, and appends immutable audit log", async () => {
    const store = createStore(createMemoryAdapter(), { now: FIXED_NOW });
    expect(await store.getInventory()).toEqual([]);

    await store.setInventory(sampleInventory());
    expect((await store.getInventory()).length).toBe(2);

    const id = draftId("Z-1001-2026", "AST-00001");
    expect(await store.saveDraftIfNew({ id, status: "draft_awaiting_approval" })).toBe(true);
    expect(await store.saveDraftIfNew({ id, status: "draft_awaiting_approval" })).toBe(false);
    expect((await store.listDrafts()).length).toBe(1);

    const e1 = await store.appendAudit({ type: "poll", drafts_created: 1 });
    const e2 = await store.appendAudit({ type: "safety_block", gate: "approver_required" });
    expect(e1.seq).toBe(1);
    expect(e2.seq).toBe(2);
    expect((await store.listAudit()).map((e) => e.seq)).toEqual([1, 2]);
    expect((await store.listAudit({ limit: 1 })).map((e) => e.seq)).toEqual([2]);
  });
});

describe("scheduledTrigger (runScheduledPoll)", () => {
  it("builds openFDA query URLs and pages through every result in the window", async () => {
    const url = buildOpenFdaUrl("2026-11-01", { limit: 50 });
    expect(url).toContain("https://api.fda.gov/device/recall.json?search=event_date_posted:[2026-11-01+TO+");
    expect(url).toContain("limit=50");
    expect(url).not.toContain("skip=");

    // The live fetcher pages through every result in the window, not just the first `limit`.
    const total = 7;
    const all = Array.from({ length: total }, (_, i) => ({ product_res_number: `Z-${i}` }));
    const urls = [];
    const fetchImpl = async (url) => {
      if (url.includes("/device/enforcement.json")) return { status: 200, ok: true, json: async () => ({ results: [] }) };
      urls.push(url);
      const skip = Number(/[?&]skip=(\d+)/.exec(url)?.[1] ?? 0);
      const results = all.slice(skip, skip + 3);
      if (results.length === 0) return { status: 404, ok: false, json: async () => ({}) };
      return { status: 200, ok: true, json: async () => ({ meta: { results: { total } }, results }) };
    };
    const got = await createOpenFdaFetcher({ fetchImpl, limit: 3 })({ sinceDate: "2026-11-01" });
    expect(got.map((r) => r.product_res_number)).toEqual(all.map((r) => r.product_res_number));
    expect(urls).toHaveLength(3);
    expect(urls[1]).toContain("skip=3");

    const capped = await createOpenFdaFetcher({ fetchImpl, limit: 3, maxPages: 2 })({ sinceDate: "2026-11-01" });
    expect(capped).toHaveLength(6);
    expect(capped.nextSkip).toBe(6);
    expect(got.nextSkip).toBeUndefined();
    const rest = await createOpenFdaFetcher({ fetchImpl, limit: 3, maxPages: 2 })({ sinceDate: "2026-11-01", skip: 6 });
    expect(rest.map((r) => r.product_res_number)).toEqual(["Z-6"]);
    expect(rest.nextSkip).toBeUndefined();
    expect(urls[0]).toContain("sort=event_date_posted:asc");
  });

  it("resumes a capped poll at the next unfetched offset, even when every result shares one posting date", async () => {
    const store = createStore(createMemoryAdapter(), { now: FIXED_NOW });
    const calls = [];
    const page1 = Object.defineProperty(
      [{ product_res_number: "Z-A", event_date_posted: "2026-11-02" }, { product_res_number: "Z-B", event_date_posted: "2026-11-02" }],
      "nextSkip",
      { value: 2 },
    );
    const fetchRecalls = async (args) => {
      calls.push(args);
      return calls.length === 1 ? page1 : [{ product_res_number: "Z-C", event_date_posted: "2026-11-02" }];
    };
    const m1 = await runScheduledPoll({ store, fetchRecalls, now: () => "2026-12-10T08:00:00.000Z" });
    expect(m1.window_truncated).toBe(true);
    expect(m1.resume_skip).toBe(2);
    const m2 = await runScheduledPoll({ store, fetchRecalls, now: () => "2026-12-10T09:00:00.000Z" });
    expect(calls[1]).toEqual({ sinceDate: calls[0].sinceDate, skip: 2 });
    expect(m2.window_truncated).toBe(false);
    expect(m2.resume_skip).toBe(0);
    expect(m2.last_poll_date).toBe("2026-12-10");
  });

  it("seeds inventory, matches recalls into drafts, deduplicates repeat polls, and creates zero Jira issues", async () => {
    const store = createStore(createMemoryAdapter(), { now: FIXED_NOW });
    const fetchRecalls = createFixtureFetcher(sampleRecalls());

    const m1 = await runScheduledPoll({
      store,
      fetchRecalls,
      seedInventory: async () => sampleInventory(),
      now: FIXED_NOW,
    });
    expect(m1.recalls_fetched).toBe(2);
    expect(m1.recalls_with_match).toBe(2);
    expect(m1.drafts_created).toBe(2);
    expect(m1.duplicates_skipped).toBe(0);
    expect(m1.jira_issues_created).toBe(0);

    const drafts = await store.listDrafts();
    expect(drafts.every((d) => d.status === "draft_awaiting_approval")).toBe(true);

    // Repeat poll must not create duplicate drafts
    const m2 = await runScheduledPoll({ store, fetchRecalls, now: FIXED_NOW });
    expect(m2.drafts_created).toBe(0);
    expect(m2.duplicates_skipped).toBe(2);
    expect(m2.jira_issues_created).toBe(0);
  });
});

describe("Human-in-the-loop Jira escalation safety gates (jira.js)", () => {
  async function setupPolledStore() {
    const store = createStore(createMemoryAdapter(), { now: FIXED_NOW });
    await runScheduledPoll({
      store,
      fetchRecalls: createFixtureFetcher(sampleRecalls()),
      seedInventory: async () => sampleInventory(),
      now: FIXED_NOW,
    });
    return store;
  }

  it("BLOCKS escalation when approverName is blank and logs safety_block without calling Jira", async () => {
    const store = await setupPolledStore();
    const draft = await store.getDraft(draftId("Z-1001-2026", "AST-00001"));
    const createIssue = vi.fn();
    const transport = { getDefaultProjectKey: async () => "BIO", createIssue };

    await expect(
      escalateDraftToJira({
        draft,
        approverName: "   ",
        decision: "approved",
        store,
        transport,
        projectKey: "BIO",
        now: FIXED_NOW,
      })
    ).rejects.toThrow(SafetyGateError);

    expect(createIssue).not.toHaveBeenCalled();
    const blocks = (await store.listAudit()).filter((e) => e.type === "safety_block");
    expect(blocks.length).toBe(1);
    expect(blocks[0].gate).toBe("approver_required");
  });

  it("BLOCKS escalation when decision is not 'approved'", async () => {
    const store = await setupPolledStore();
    const draft = await store.getDraft(draftId("Z-1001-2026", "AST-00001"));
    const createIssue = vi.fn();

    await expect(
      escalateDraftToJira({
        draft,
        approverName: "Maria Lopez, CBET",
        decision: "pending",
        store,
        transport: { createIssue },
        projectKey: "BIO",
        now: FIXED_NOW,
      })
    ).rejects.toMatchObject({ gate: "decision_not_approved" });

    expect(createIssue).not.toHaveBeenCalled();
  });

  it("BLOCKS product_code_and_firm escalation unless manualIdentityVerified is true", async () => {
    const store = await setupPolledStore();
    const weakDraft = await store.getDraft(draftId("Z-1002-2026", "AST-00002"));
    expect(weakDraft.key).toBe("product_code_and_firm");
    expect(weakDraft.review_needed).toBe(true);

    const createIssue = vi.fn();
    await expect(
      escalateDraftToJira({
        draft: weakDraft,
        approverName: "Maria Lopez, CBET",
        decision: "approved",
        manualIdentityVerified: false,
        store,
        transport: { createIssue },
        projectKey: "BIO",
        now: FIXED_NOW,
      })
    ).rejects.toMatchObject({ gate: "manual_identity_verification_required" });

    expect(createIssue).not.toHaveBeenCalled();

    // Now approve WITH manualIdentityVerified: true -> succeeds
    createIssue.mockResolvedValue({ id: "10042", key: "BIO-42" });
    const res = await escalateDraftToJira({
      draft: weakDraft,
      approverName: "Maria Lopez, CBET",
      decision: "approved",
      manualIdentityVerified: true,
      store,
      transport: { createIssue },
      projectKey: "BIO",
      now: FIXED_NOW,
    });
    expect(res.ok).toBe(true);
    expect(res.issue.key).toBe("BIO-42");
    expect(res.draft.status).toBe("escalated_to_jira");
    expect(res.draft.manual_identity_verified).toBe(true);
  });

  it("creates a valid ADF Jira REST v3 payload for an approved UDI-DI match and prevents double escalation", async () => {
    const store = await setupPolledStore();
    const draft = await store.getDraft(draftId("Z-1001-2026", "AST-00001"));
    const createIssue = vi.fn().mockResolvedValue({ id: "10001", key: "BIO-1" });

    const res = await escalateDraftToJira({
      draft,
      approverName: "Dr. Elena Vance, PharmD",
      decision: "approved",
      store,
      transport: { createIssue },
      projectKey: "BIO",
      now: FIXED_NOW,
    });

    expect(res.ok).toBe(true);
    expect(createIssue).toHaveBeenCalledTimes(1);
    const payload = createIssue.mock.calls[0][0];
    expect(payload.fields.project.key).toBe("BIO");
    expect(payload.fields.priority.name).toBe("Highest");
    expect(payload.fields.labels).toContain("P1-same-day");
    expect(payload.fields.labels).toContain("udi_di_exact");
    expect(payload.fields.description.type).toBe("doc");
    expect(JSON.stringify(payload.fields.description)).toContain(OPENFDA_DISCLAIMER);
    expect(JSON.stringify(payload.fields.description)).toContain("Dr. Elena Vance, PharmD");

    // Re-escalating an already processed draft is blocked
    const updated = await store.getDraft(draft.id);
    await expect(
      escalateDraftToJira({
        draft: updated,
        approverName: "Dr. Elena Vance, PharmD",
        decision: "approved",
        store,
        transport: { createIssue },
        projectKey: "BIO",
        now: FIXED_NOW,
      })
    ).rejects.toMatchObject({ gate: "already_processed" });
  });

  it("records rejection with named reviewer and never calls Jira", async () => {
    const store = await setupPolledStore();
    const draft = await store.getDraft(draftId("Z-1002-2026", "AST-00002"));

    const res = await rejectDraft({
      draft,
      approverName: "Carlos Ruiz, Biomed Tech",
      reason: "Different hardware revision on shelf",
      store,
    });
    expect(res.ok).toBe(true);
    expect(res.draft.status).toBe("rejected");
    expect(res.draft.rejected_by).toBe("Carlos Ruiz, Biomed Tech");

    const payloadCheck = buildJiraPayload(draft, {
      approverName: "Check",
      projectKey: "BIO",
      approvedAt: FIXED_NOW(),
    });
    expect(payloadCheck.fields.description.version).toBe(1);
  });
});

describe("Rovo agent actions (rovo.js) and UI Kit 2 resolver (resolver.js)", () => {
  it("runs all 3 Rovo agent actions deterministically offline", async () => {
    const store = createStore(createMemoryAdapter(), { now: FIXED_NOW });
    await runScheduledPoll({
      store,
      fetchRecalls: createFixtureFetcher(sampleRecalls()),
      seedInventory: async () => sampleInventory(),
      now: FIXED_NOW,
    });

    const exp = await explainRecallMatch({ recallId: "Z-1001-2026", assetId: "AST-00001" }, { store });
    expect(exp.found).toBe(true);
    expect(exp.match_key).toBe("udi_di_exact");
    expect(exp.priority_rule.priority).toBe("P1-same-day");
    expect(exp.manual_identity_review_required).toBe(false);
    expect(exp.recommended_checklist.length).toBeGreaterThanOrEqual(5);

    const missing = await explainRecallMatch({ recallId: "Z-9999-2026", assetId: "AST-99999" }, { store });
    expect(missing.found).toBe(false);

    const pendingAll = await listPendingDrafts({}, { store });
    expect(pendingAll.count).toBe(2);
    expect(pendingAll.drafts[0].priority).toBe("P1-same-day");

    const pendingP2 = await listPendingDrafts({ priorityFilter: "P2" }, { store });
    expect(pendingP2.count).toBe(1);
    expect(pendingP2.drafts[0].recall_id).toBe("Z-1002-2026");

    const assetStatus = await checkAssetRecallStatus({ udiDi: "00885914035504" }, { store });
    expect(assetStatus.asset_known).toBe(true);
    expect(assetStatus.asset_id).toBe("AST-00001");
    expect(assetStatus.recall_matches.length).toBe(1);
  });

  it("handles resolver actions including breakable testSafetyGate scenarios", async () => {
    const store = createStore(createMemoryAdapter(), { now: FIXED_NOW });
    const createIssue = vi.fn().mockResolvedValue({ id: "20001", key: "BIO-99" });
    const handlers = createResolverHandlers({
      store,
      transport: { getDefaultProjectKey: async () => "BIO", createIssue },
      fetchRecalls: createFixtureFetcher(sampleRecalls()),
      seedInventory: async () => sampleInventory(),
      projectKey: "BIO",
      now: FIXED_NOW,
    });

    const pollMetrics = await handlers.runPollNow();
    expect(pollMetrics.drafts_created).toBe(2);

    const gate1 = await handlers.testSafetyGate({ payload: { scenario: "missing_approver" } });
    expect(gate1.blocked).toBe(true);
    expect(gate1.gate).toBe("approver_required");

    const gate2 = await handlers.testSafetyGate({ payload: { scenario: "unverified_product_code" } });
    expect(gate2.blocked).toBe(true);
    expect(gate2.gate).toBe("manual_identity_verification_required");

    const stateBefore = await handlers.getDashboardState();
    expect(stateBefore.summary.pending_p1).toBe(1);
    expect(stateBefore.summary.pending_p2).toBe(1);
    expect(stateBefore.summary.blocked_unsafe_escalations).toBe(2);
    expect(stateBefore.summary.rules_status).toBe("signed");

    const escalated = await handlers.approveAndEscalateDraft({
      payload: {
        draftId: draftId("Z-1001-2026", "AST-00001"),
        approverName: "Samira Patel, CBET",
        decision: "approved",
      },
    });
    expect(escalated.ok).toBe(true);
    expect(escalated.issue.key).toBe("BIO-99");

    const rejected = await handlers.rejectDraft({
      payload: {
        draftId: draftId("Z-1002-2026", "AST-00002"),
        approverName: "Samira Patel, CBET",
        reason: "Unit decommissioned",
      },
    });
    expect(rejected.ok).toBe(true);

    const stateAfter = await handlers.getDashboardState();
    expect(stateAfter.summary.pending_p1).toBe(0);
    expect(stateAfter.summary.pending_p2).toBe(0);
    expect(stateAfter.summary.escalated).toBe(1);
  });

  it("on Forge, requires the signed-in accountId and refuses a second concurrent approval of one draft", async () => {
    const store = createStore(createMemoryAdapter(), { now: FIXED_NOW });
    const createIssue = vi.fn().mockResolvedValue({ id: "20002", key: "BIO-100" });
    const handlers = createResolverHandlers({
      store,
      transport: { getDefaultProjectKey: async () => "BIO", createIssue },
      fetchRecalls: createFixtureFetcher(sampleRecalls()),
      seedInventory: async () => sampleInventory(),
      projectKey: "BIO",
      now: FIXED_NOW,
      requireAccountId: true,
    });
    await handlers.runPollNow();
    const id = draftId("Z-1001-2026", "AST-00001");
    const payload = { draftId: id, approverName: "Samira Patel, CBET", decision: "approved", physicalLabelChecked: true };

    const noIdentity = await handlers.approveAndEscalateDraft({ payload, context: {} });
    expect(noIdentity.blocked).toBe(true);
    expect(noIdentity.gate).toBe("approver_identity_required");
    expect(createIssue).not.toHaveBeenCalled();

    const [a, b] = await Promise.all([
      handlers.approveAndEscalateDraft({ payload, context: { accountId: "acct-1" } }),
      handlers.approveAndEscalateDraft({ payload, context: { accountId: "acct-2" } }),
    ]);
    expect([a, b].filter((r) => r.ok)).toHaveLength(1);
    expect([a, b].filter((r) => r.blocked && r.gate === "already_processed")).toHaveLength(1);
    expect(createIssue).toHaveBeenCalledTimes(1);
    const done = await store.getDraft(id);
    expect(done.status).toBe("escalated_to_jira");
    expect(["acct-1", "acct-2"]).toContain(done.approved_by_account_id);
  });

  it("records the signed-in user's Jira display name as approver, not the typed name", async () => {
    const store = createStore(createMemoryAdapter(), { now: FIXED_NOW });
    const createIssue = vi.fn().mockResolvedValue({ key: "BIO-102" });
    const handlers = createResolverHandlers({
      store,
      transport: { getDefaultProjectKey: async () => "BIO", createIssue, getCurrentUser: async () => ({ accountId: "acct-9", displayName: "Real Engineer" }) },
      fetchRecalls: createFixtureFetcher(sampleRecalls()),
      seedInventory: async () => sampleInventory(),
      projectKey: "BIO",
      now: FIXED_NOW,
      requireAccountId: true,
    });
    await handlers.runPollNow();
    const payload = { draftId: draftId("Z-1001-2026", "AST-00001"), approverName: "Someone Else, CBET", decision: "approved", physicalLabelChecked: true };
    const r = await handlers.approveAndEscalateDraft({ payload, context: { accountId: "acct-9" } });
    expect(r.ok).toBe(true);
    expect(r.draft.approved_by).toBe("Real Engineer");
    expect(r.draft.approver_typed_name).toBe("Someone Else, CBET");
    expect(JSON.stringify(r.payload)).toContain("Approved by Real Engineer (Atlassian account acct-9)");
    expect(JSON.stringify(r.payload)).not.toContain("Approved by Someone Else");

    const mismatch = await handlers.rejectDraft({ payload: { draftId: draftId("Z-1002-2026", "AST-00002"), approverName: "X", reason: "r" }, context: { accountId: "acct-other" } });
    expect(mismatch.blocked).toBe(true);
    expect(mismatch.gate).toBe("approver_identity_required");
  });

  it("reuses the labelled Jira issue after a timeout-after-create instead of creating a second one", async () => {
    const store = createStore(createMemoryAdapter(), { now: FIXED_NOW });
    const jira = [];
    const createIssue = vi.fn(async (p) => {
      jira.push({ key: "BIO-200", labels: p.fields.labels });
      throw new Error("socket timeout"); // Jira created it, the response was lost
    });
    const findIssueByLabel = vi.fn(async (label) => jira.find((i) => i.labels.includes(label)) ?? null);
    const handlers = createResolverHandlers({
      store,
      transport: { getDefaultProjectKey: async () => "BIO", createIssue, findIssueByLabel },
      fetchRecalls: createFixtureFetcher(sampleRecalls()),
      seedInventory: async () => sampleInventory(),
      projectKey: "BIO",
      now: FIXED_NOW,
    });
    await handlers.runPollNow();
    const id = draftId("Z-1001-2026", "AST-00001");
    const r = await handlers.approveAndEscalateDraft({ payload: { draftId: id, approverName: "Samira Patel, CBET", decision: "approved" } });
    expect(r.ok).toBe(true);
    expect(r.issue.key).toBe("BIO-200");
    expect(createIssue).toHaveBeenCalledTimes(1);
    expect(jira).toHaveLength(1);
    expect(jira[0].labels).toContain(escalationLabel(id));
    expect((await store.getDraft(id)).jira_issue_key).toBe("BIO-200");
  });

  it("releases the claim when Jira refuses, so the draft can be approved again", async () => {
    const store = createStore(createMemoryAdapter(), { now: FIXED_NOW });
    const createIssue = vi.fn().mockRejectedValueOnce(new Error("HTTP 503")).mockResolvedValue({ key: "BIO-101" });
    const handlers = createResolverHandlers({
      store,
      transport: { getDefaultProjectKey: async () => "BIO", createIssue },
      fetchRecalls: createFixtureFetcher(sampleRecalls()),
      seedInventory: async () => sampleInventory(),
      projectKey: "BIO",
      now: FIXED_NOW,
    });
    await handlers.runPollNow();
    const payload = { draftId: draftId("Z-1001-2026", "AST-00001"), approverName: "Samira Patel, CBET", decision: "approved" };
    await expect(handlers.approveAndEscalateDraft({ payload })).rejects.toThrow("HTTP 503");
    expect((await store.getDraft(payload.draftId)).status).toBe("draft_awaiting_approval");
    const retry = await handlers.approveAndEscalateDraft({ payload });
    expect(retry.ok).toBe(true);
    expect(retry.issue.key).toBe("BIO-101");
  });
});
