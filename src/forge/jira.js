// src/forge/jira.js
//
// Human-in-the-loop Jira escalation. Nothing in this file closes, retires or
// quarantines a device: it only creates a Jira work-order issue after a named
// approver signs off, and refuses (and logs) otherwise.

import { forgeApi } from "./interop.js";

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

/** Deterministic Jira label for one draft: the idempotency key for escalation. */
export const escalationLabel = (id) => `rr-draft-${String(id).replace(/[^A-Za-z0-9_-]/g, "-")}`;

export function buildJiraPayload(draft, { approverName, approverAccountId = null, projectKey, issueType = "Task", approvedAt }) {
  const priority = draft.priority ?? "review_needed";
  const labels = ["recall-router", "fda-recall", priority, draft.key, escalationLabel(draft.id)];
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
      para(text(`Approved by ${approverName}${approverAccountId ? ` (Atlassian account ${approverAccountId})` : ""} at ${approvedAt}.`)),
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
      const forgeMod = await import("@forge/api"); const api = forgeApi(forgeMod); const route = forgeMod.route ?? forgeMod.default?.route;
      const res = await api.asApp().requestJira(route`/rest/api/3/project/search?maxResults=1`);
      if (!res.ok) throw new Error(`Jira project lookup failed: HTTP ${res.status}`);
      const body = await res.json();
      return body.values?.[0]?.key ?? null;
    },
    /** Existing issue carrying this draft's idempotency label, or null. */
    async findIssueByLabel(label) {
      const forgeMod = await import("@forge/api"); const api = forgeApi(forgeMod); const route = forgeMod.route ?? forgeMod.default?.route;
      const jql = `labels = "${label}"`;
      const res = await api.asApp().requestJira(route`/rest/api/3/search/jql?jql=${jql}&fields=key&maxResults=1`);
      if (!res.ok) throw new Error(`Jira idempotency search failed: HTTP ${res.status}`);
      const body = await res.json();
      return body.issues?.[0] ?? null;
    },
    /** The signed-in user, from Jira itself (trusted display name for the audit trail). */
    async getCurrentUser() {
      const forgeMod = await import("@forge/api"); const api = forgeApi(forgeMod); const route = forgeMod.route ?? forgeMod.default?.route;
      const res = await api.asUser().requestJira(route`/rest/api/3/myself`);
      if (!res.ok) throw new Error(`Jira user lookup failed: HTTP ${res.status}`);
      const me = await res.json();
      return { accountId: me.accountId, displayName: me.displayName };
    },
    async createIssue(payload) {
      const forgeMod = await import("@forge/api"); const api = forgeApi(forgeMod); const route = forgeMod.route ?? forgeMod.default?.route;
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
 *   Gate 1: a named approver and decision === "approved". When
 *           requireAccountId is set (the Forge runtime), the approver must also
 *           carry the Atlassian accountId from the Forge request context, which
 *           the client cannot forge; it is stored on the draft, audit and ticket.
 *   Gate 1b (requirePhysicalCheck, set on Forge): physicalLabelChecked === true,
 *           i.e. the approver attests they checked the physical label / manufacturer notice.
 *   Gate 2: a product_code_and_firm draft needs manualIdentityVerified === true.
 *   Gate 3 (structural): this function only ever creates an issue; there is no
 *           code path that closes, retires or quarantines a device.
 */
export async function escalateDraftToJira({
  draft,
  approverName,
  approverAccountId = null,
  approverTypedName = null,
  requireAccountId = false,
  decision,
  manualIdentityVerified = false,
  requirePhysicalCheck = false,
  physicalLabelChecked = false,
  store,
  transport,
  projectKey,
  now = () => new Date().toISOString(),
}) {
  if (!draft) await block(store, draft, "draft_not_found", "BLOCKED: draft not found.", approverName);
  if (typeof approverName !== "string" || approverName.trim() === "") {
    await block(store, draft, "approver_required", "BLOCKED: a named biomedical engineer or pharmacist must approve before any Jira ticket is created.", approverName);
  }
  if (requireAccountId && (typeof approverAccountId !== "string" || approverAccountId.trim() === "")) {
    await block(store, draft, "approver_identity_required", "BLOCKED: approval must come from a signed-in Atlassian user (no accountId in the request context).", approverName);
  }
  if (decision !== "approved") {
    await block(store, draft, "decision_not_approved", `BLOCKED: decision is "${decision}", only "approved" can escalate.`, approverName);
  }
  if (draft.status !== "draft_awaiting_approval") {
    await block(store, draft, "already_processed", `BLOCKED: draft is already ${draft.status}.`, approverName);
  }
  if (requirePhysicalCheck && physicalLabelChecked !== true) {
    await block(store, draft, "physical_label_check_required", "BLOCKED: the approver must confirm they checked the physical device label / manufacturer notice before approving.", approverName);
  }
  if ((draft.key === "product_code_and_firm" || draft.review_needed === true) && manualIdentityVerified !== true) {
    await block(store, draft, "manual_identity_verification_required", "BLOCKED: this is a weak product-code + firm match. The approver must confirm manual identity verification of the physical device first.", approverName);
  }

  const approvedAt = now();
  const key = projectKey ?? (await transport.getDefaultProjectKey?.());
  if (!key) throw new Error("No Jira project key configured or discoverable.");

  // Two layers against duplicate work orders:
  //  1. Claim the draft before calling Jira, so a second approval of the same
  //     draft (double click, two reviewers) is refused. Best effort: the KVS
  //     adapter has no compare-and-set, so the claim is written, re-read and
  //     only the last writer proceeds.
  //  2. Every issue carries the draft's deterministic label; before creating,
  //     and after any create error, Jira is searched for it, so a retry after
  //     a timeout-after-create reuses the issue instead of making a second.
  const claim = `${approvedAt}#${Math.random().toString(36).slice(2)}`;
  const current = await store.getDraft(draft.id);
  if (!current || current.status !== "draft_awaiting_approval") {
    await block(store, draft, "already_processed", `BLOCKED: draft is already ${current?.status ?? "missing"}.`, approverName);
  }
  await store.updateDraft(draft.id, { status: "escalating", escalation_claim: claim });
  await Promise.resolve();
  const claimed = await store.getDraft(draft.id);
  if (claimed?.escalation_claim !== claim) {
    await block(store, draft, "already_processed", "BLOCKED: another approval of this draft is already in progress.", approverName);
  }

  const payload = buildJiraPayload(draft, { approverName: approverName.trim(), approverAccountId, projectKey: key, approvedAt });
  const label = escalationLabel(draft.id);
  const findExisting = async () => (transport.findIssueByLabel ? transport.findIssueByLabel(label) : null);
  let issue;
  try {
    issue = (await findExisting()) ?? (await transport.createIssue(payload));
  } catch (e) {
    // The create may have succeeded before the error (e.g. a timeout): look again.
    const found = await findExisting().catch(() => null);
    if (found) {
      issue = found;
    } else {
      // Jira has no issue for this draft: release the claim so it can be approved again.
      await store.updateDraft(draft.id, { status: "draft_awaiting_approval", escalation_claim: null });
      throw e;
    }
  }

  const updated = await store.updateDraft(draft.id, {
    status: "escalated_to_jira",
    approved_by: approverName.trim(),
    approved_by_account_id: approverAccountId,
    approver_typed_name: approverTypedName,
    approved_at: approvedAt,
    manual_identity_verified: manualIdentityVerified === true,
    physical_label_checked: physicalLabelChecked === true,
    jira_issue_key: issue?.key ?? null,
  });
  await store.appendAudit({
    type: "approved_and_escalated",
    draft_id: draft.id,
    recall_id: draft.recall.product_res_number,
    asset_id: draft.asset.asset_id,
    approver: approverName.trim(),
    approver_account_id: approverAccountId,
    approver_typed_name: approverTypedName,
    manual_identity_verified: manualIdentityVerified === true,
    physical_label_checked: physicalLabelChecked === true,
    jira_issue_key: issue?.key ?? null,
  });
  return { ok: true, issue, payload, draft: updated };
}

/** Record a rejection. Does not touch Jira. */
export async function rejectDraft({ draft, approverName, approverAccountId = null, approverTypedName = null, requireAccountId = false, reason, store }) {
  if (!draft) await block(store, draft, "draft_not_found", "BLOCKED: draft not found.", approverName);
  if (typeof approverName !== "string" || approverName.trim() === "") {
    await block(store, draft, "approver_required", "BLOCKED: a named reviewer is required to reject a draft.", approverName);
  }
  if (requireAccountId && (typeof approverAccountId !== "string" || approverAccountId.trim() === "")) {
    await block(store, draft, "approver_identity_required", "BLOCKED: rejection must come from a signed-in Atlassian user (no accountId in the request context).", approverName);
  }
  if (draft.status !== "draft_awaiting_approval") {
    await block(store, draft, "already_processed", `BLOCKED: draft is already ${draft.status}.`, approverName);
  }
  const updated = await store.updateDraft(draft.id, {
    status: "rejected",
    rejected_by: approverName.trim(),
    rejected_by_account_id: approverAccountId,
    rejected_by_typed_name: approverTypedName,
    rejection_reason: reason?.trim?.() || "no reason given",
  });
  await store.appendAudit({
    type: "rejected",
    draft_id: draft.id,
    recall_id: draft.recall.product_res_number,
    asset_id: draft.asset.asset_id,
    approver: approverName.trim(),
    approver_account_id: approverAccountId,
    reason: reason?.trim?.() || "no reason given",
  });
  return { ok: true, draft: updated };
}
