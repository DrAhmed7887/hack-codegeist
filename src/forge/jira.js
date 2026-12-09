// src/forge/jira.js
//
// Human-in-the-loop Jira escalation. Nothing in this file closes, retires or
// quarantines a device: it only creates a Jira work-order issue after a named
// approver signs off, and refuses (and logs) otherwise.

export class SafetyGateError extends Error {
  constructor(gate, message) {
    super(message);
    this.name = "SafetyGateError";
    this.gate = gate;
    this.code = "SAFETY_BLOCKED";
  }
}

export const OPENFDA_DISCLAIMER =
  "Source: openFDA device recall data. Do not rely on openFDA to make decisions regarding medical care. " +
  "Match results are a work-order draft for a biomedical engineer to verify against the physical device and the manufacturer's notice.";

// review_needed (recall class unknown) maps to Highest: unknown urgency is never downgraded.
const JIRA_PRIORITY = { review_needed: "Highest", "P1-same-day": "Highest", "P2-7-days": "High", "P3-30-days": "Medium" };

// --- ADF helpers --------------------------------------------------------------
const text = (t, marks) => ({ type: "text", text: String(t), ...(marks ? { marks } : {}) });
const para = (...nodes) => ({ type: "paragraph", content: nodes.length ? nodes : [text(" ")] });
const heading = (t) => ({ type: "heading", attrs: { level: 3 }, content: [text(t)] });
const bullets = (items) => ({
  type: "bulletList",
  content: items.map((i) => ({ type: "listItem", content: [para(text(i))] })),
});
const idList = (arr) => (arr?.length ? arr.slice(0, 12).join(", ") + (arr.length > 12 ? ` (+${arr.length - 12} more)` : "") : "none");

export function buildJiraPayload(draft, { approverName, projectKey, issueType = "Task", approvedAt }) {
  const priority = draft.priority ?? "review_needed";
  const labels = ["recall-router", "fda-recall", priority, draft.key];
  const ex = draft.extracted ?? {};
  const description = {
    type: "doc",
    version: 1,
    content: [
      para(text("Work-order DRAFT created by RecallRouter after human approval. This ticket does NOT quarantine, retire or close the device. Decide that under your facility's recall procedure.", [{ type: "strong" }])),
      heading("FDA recall"),
      bullets([
        `Recall ID: ${draft.recall.product_res_number}`,
        `Recalling firm: ${draft.recall.recalling_firm}`,
        `FDA recall class: ${draft.recall.recall_class ?? "unavailable (review needed)"}  |  Priority rule: ${priority}  |  Device class (info only): ${draft.recall.device_class ?? "unknown"}`,
        `Product code: ${draft.recall.product_code}`,
        `Reason for recall: ${draft.recall.reason_for_recall ?? "not stated"}`,
      ]),
      heading("Matched hospital asset"),
      bullets([
        `Asset ID: ${draft.asset.asset_id}  (${draft.asset.device_name})`,
        `Location: ${draft.asset.location}  |  Department: ${draft.asset.department}`,
        `Match key: ${draft.key}${draft.review_needed ? " (WEAK: product code + firm only, identity manually verified by approver)" : ""}`,
        `Matched on: ${(draft.matched_on ?? []).map((m) => `${m.field}=${m.value}`).join("; ") || "n/a"}`,
      ]),
      heading("Identifiers extracted from the recall text"),
      bullets([`UDI-DI: ${idList(ex.udi_dis)}`, `Model: ${idList(ex.models)}`, `Catalog: ${idList(ex.catalogs)}`, `Lot: ${idList(ex.lots)}`]),
      heading("Approval"),
      para(text(`Approved by ${approverName} at ${approvedAt}.`)),
      para(text(OPENFDA_DISCLAIMER, [{ type: "em" }])),
    ],
  };
  return {
    fields: {
      project: { key: projectKey },
      issuetype: { name: issueType },
      summary: `[${priority}] FDA recall ${draft.recall.product_res_number}: ${draft.asset.device_name} ${draft.asset.asset_id} (${draft.recall.recalling_firm})`.slice(0, 250),
      priority: { name: JIRA_PRIORITY[priority] ?? "Highest" },
      labels,
      description,
    },
  };
}

/** Jira transport backed by @forge/api asApp().requestJira (loaded lazily). */
export function createForgeJiraTransport() {
  return {
    async getDefaultProjectKey() {
      const { default: api, route } = await import("@forge/api");
      const res = await api.asApp().requestJira(route`/rest/api/3/project/search?maxResults=1`);
      if (!res.ok) throw new Error(`Jira project lookup failed: HTTP ${res.status}`);
      const body = await res.json();
      return body.values?.[0]?.key ?? null;
    },
    async createIssue(payload) {
      const { default: api, route } = await import("@forge/api");
      const res = await api.asApp().requestJira(route`/rest/api/3/issue`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`Jira issue create failed: HTTP ${res.status}`);
      return res.json();
    },
  };
}

async function block(store, draft, gate, message, approverName) {
  await store.appendAudit({
    type: "safety_block",
    gate,
    draft_id: draft?.id ?? null,
    recall_id: draft?.recall?.product_res_number ?? null,
    asset_id: draft?.asset?.asset_id ?? null,
    approver: approverName?.trim?.() || null,
    message,
  });
  throw new SafetyGateError(gate, message);
}

/**
 * Create a Jira issue from an approved draft, or refuse.
 *   Gate 1: a named approver and decision === "approved".
 *   Gate 2: a product_code_and_firm draft needs manualIdentityVerified === true.
 *   Gate 3 (structural): this function only ever creates an issue; there is no
 *           code path that closes, retires or quarantines a device.
 */
export async function escalateDraftToJira({
  draft,
  approverName,
  decision,
  manualIdentityVerified = false,
  store,
  transport,
  projectKey,
  now = () => new Date().toISOString(),
}) {
  if (!draft) await block(store, draft, "draft_not_found", "BLOCKED: draft not found.", approverName);
  if (typeof approverName !== "string" || approverName.trim() === "") {
    await block(store, draft, "approver_required", "BLOCKED: a named biomedical engineer or pharmacist must approve before any Jira ticket is created.", approverName);
  }
  if (decision !== "approved") {
    await block(store, draft, "decision_not_approved", `BLOCKED: decision is "${decision}", only "approved" can escalate.`, approverName);
  }
  if (draft.status !== "draft_awaiting_approval") {
    await block(store, draft, "already_processed", `BLOCKED: draft is already ${draft.status}.`, approverName);
  }
  if ((draft.key === "product_code_and_firm" || draft.review_needed === true) && manualIdentityVerified !== true) {
    await block(store, draft, "manual_identity_verification_required", "BLOCKED: this is a weak product-code + firm match. The approver must confirm manual identity verification of the physical device first.", approverName);
  }

  const approvedAt = now();
  const key = projectKey ?? (await transport.getDefaultProjectKey?.());
  if (!key) throw new Error("No Jira project key configured or discoverable.");
  const payload = buildJiraPayload(draft, { approverName: approverName.trim(), projectKey: key, approvedAt });
  const issue = await transport.createIssue(payload);

  const updated = await store.updateDraft(draft.id, {
    status: "escalated_to_jira",
    approved_by: approverName.trim(),
    approved_at: approvedAt,
    manual_identity_verified: manualIdentityVerified === true,
    jira_issue_key: issue?.key ?? null,
  });
  await store.appendAudit({
    type: "approved_and_escalated",
    draft_id: draft.id,
    recall_id: draft.recall.product_res_number,
    asset_id: draft.asset.asset_id,
    approver: approverName.trim(),
    manual_identity_verified: manualIdentityVerified === true,
    jira_issue_key: issue?.key ?? null,
  });
  return { ok: true, issue, payload, draft: updated };
}

/** Record a rejection. Does not touch Jira. */
export async function rejectDraft({ draft, approverName, reason, store }) {
  if (!draft) await block(store, draft, "draft_not_found", "BLOCKED: draft not found.", approverName);
  if (typeof approverName !== "string" || approverName.trim() === "") {
    await block(store, draft, "approver_required", "BLOCKED: a named reviewer is required to reject a draft.", approverName);
  }
  if (draft.status !== "draft_awaiting_approval") {
    await block(store, draft, "already_processed", `BLOCKED: draft is already ${draft.status}.`, approverName);
  }
  const updated = await store.updateDraft(draft.id, {
    status: "rejected",
    rejected_by: approverName.trim(),
    rejection_reason: reason?.trim?.() || "no reason given",
  });
  await store.appendAudit({
    type: "rejected",
    draft_id: draft.id,
    recall_id: draft.recall.product_res_number,
    asset_id: draft.asset.asset_id,
    approver: approverName.trim(),
    reason: reason?.trim?.() || "no reason given",
  });
  return { ok: true, draft: updated };
}
