// src/forge/resolver.js
//
// Resolver functions for the UI Kit 2 dashboard (jira:globalPage). Each handler
// takes ({ payload }) and returns plain JSON. Dependencies are injected so the
// same handlers run on Forge, in tests and in the browser demo.

import matchRules from "../../rules/match_rules.json" with { type: "json" };
import { runScheduledPoll, runBundledDemoBatch } from "./trigger.js";
import { escalateDraftToJira, rejectDraft, SafetyGateError } from "./jira.js";
import { explainDraft } from "./rovo.js";

const emptyTransport = (msg) => ({
  getDefaultProjectKey: async () => {
    throw new Error(msg);
  },
  createIssue: async () => {
    throw new Error(msg);
  },
});

// requireAccountId: true on Forge, where context.accountId identifies the
// signed-in Atlassian user; the offline demo and tests have no such context.
export function createResolverHandlers({ store, transport, fetchRecalls, seedInventory, loadDemoSnapshot, projectKey, now, requireAccountId = false }) {
  const blocked = (e) => ({ ok: false, blocked: true, gate: e.gate, message: e.message });

  // On Forge the approver shown in the audit log and the ticket is the signed-in
  // user's Jira display name, not the typed name (kept only as approver_typed_name).
  async function approverIdentity(payload, context) {
    const typed = payload?.approverName;
    const accountId = context?.accountId ?? null;
    if (!requireAccountId || !accountId || !transport?.getCurrentUser) return { approverName: typed, approverAccountId: accountId };
    const me = await transport.getCurrentUser();
    if (!me?.accountId || me.accountId !== accountId) return { approverName: typed, approverAccountId: null };
    return { approverName: me.displayName || accountId, approverAccountId: accountId, approverTypedName: typed ?? null };
  }

  return {
    async getDashboardState() {
      const drafts = await store.listDrafts();
      const audit = await store.listAudit();
      const pending = drafts.filter((d) => d.status === "draft_awaiting_approval");
      const count = (p) => pending.filter((d) => (d.priority ?? "").startsWith(p)).length;
      return {
        summary: {
          pending_p1: count("P1"),
          pending_p2: count("P2"),
          pending_p3: count("P3"),
          pending_unprioritised: pending.filter((d) => !d.priority || d.priority === "review_needed").length, // recall class unknown: needs a human
          matched_assets: new Set(drafts.map((d) => d.asset.asset_id)).size,
          escalated: drafts.filter((d) => d.status === "escalated_to_jira").length,
          blocked_unsafe_escalations: audit.filter((e) => e.type === "safety_block").length,
          rules_status: matchRules.status,
          rules_banner:
            matchRules.status === "pending_signoff"
              ? "Matching and priority rules are engineering defaults pending clinical sign-off. Treat results as drafts."
              : `Rules signed by ${matchRules.signed_by} on ${matchRules.signed_on}. Priority follows the FDA recall classification, not device class. Work orders stay drafts until a named engineer approves.`,
        },
        drafts,
        audit: audit.slice(-50),
        poll_state: await store.getPollState(),
        demo_batch_state: await store.getDemoBatchState(),
      };
    },

    /** Signed-in user's display name for the read-only "Approving as" line (Forge only). */
    async getCurrentApprover({ context }) {
      const accountId = context?.accountId ?? null;
      if (!requireAccountId || !accountId || !transport?.getCurrentUser) return { signedIn: false, displayName: null };
      const me = await transport.getCurrentUser();
      if (!me?.accountId || me.accountId !== accountId) return { signedIn: false, displayName: null };
      return { signedIn: true, displayName: me.displayName || accountId };
    },

    /** Offline demo batch over the bundled 200-recall snapshot: same pipeline, no network, live poll untouched. */
    async loadDemoBatch() {
      if (!loadDemoSnapshot) return { ok: false, message: "No bundled demo snapshot available." };
      return runBundledDemoBatch({ store, snapshot: await loadDemoSnapshot(), seedInventory, now });
    },

    async runPollNow() {
      return runScheduledPoll({ store, fetchRecalls, seedInventory, now });
    },

    async approveAndEscalateDraft({ payload, context }) {
      const draft = await store.getDraft(payload?.draftId);
      try {
        const who = await approverIdentity(payload, context);
        return await escalateDraftToJira({
          draft,
          ...who,
          requireAccountId,
          decision: payload?.decision ?? "approved",
          manualIdentityVerified: payload?.manualIdentityVerified === true,
          requirePhysicalCheck: requireAccountId,
          physicalLabelChecked: payload?.physicalLabelChecked === true,
          store,
          transport,
          projectKey,
          now,
        });
      } catch (e) {
        if (e instanceof SafetyGateError) return blocked(e);
        throw e;
      }
    },

    async rejectDraft({ payload, context }) {
      const draft = await store.getDraft(payload?.draftId);
      try {
        const who = await approverIdentity(payload, context);
        return await rejectDraft({ draft, ...who, requireAccountId, reason: payload?.reason, store });
      } catch (e) {
        if (e instanceof SafetyGateError) return blocked(e);
        throw e;
      }
    },

    async explainDraft({ payload }) {
      const draft = await store.getDraft(payload?.draftId);
      return draft ? explainDraft(draft) : { found: false, message: "Draft not found." };
    },

    /**
     * Deliberately attempt an unsafe escalation so a judge can watch it fail.
     * scenario: "missing_approver" | "unverified_product_code".
     * The transport is a trap: if any gate were bypassed, the call would throw
     * "SAFETY GATE BYPASSED" instead of returning a BLOCKED result.
     */
    async testSafetyGate({ payload }) {
      const scenario = payload?.scenario ?? "missing_approver";
      const drafts = await store.listDrafts();
      const pending = drafts.filter((d) => d.status === "draft_awaiting_approval");
      const weak = pending.find((d) => d.review_needed);
      const draft =
        (scenario === "unverified_product_code" ? weak : pending[0]) ??
        {
          id: "SAFETY-TEST::SYNTHETIC",
          status: "draft_awaiting_approval",
          key: scenario === "unverified_product_code" ? "product_code_and_firm" : "udi_di_exact",
          review_needed: scenario === "unverified_product_code",
          priority: "P1-same-day",
          recall: { product_res_number: "SAFETY-TEST", recalling_firm: "n/a", product_code: "n/a" },
          asset: { asset_id: "SYNTHETIC", device_name: "n/a", location: "n/a", department: "n/a" },
        };
      const trap = emptyTransport("SAFETY GATE BYPASSED: Jira would have been called");
      try {
        await escalateDraftToJira({
          draft,
          approverName: scenario === "missing_approver" ? "" : "Safety Test",
          decision: "approved",
          manualIdentityVerified: false,
          store,
          transport: trap,
          projectKey: "TEST",
          now,
        });
        return { ok: false, blocked: false, message: "UNEXPECTED: escalation was not blocked." };
      } catch (e) {
        if (e instanceof SafetyGateError) return { ...blocked(e), scenario, draft_id: draft.id };
        throw e;
      }
    },
  };
}
