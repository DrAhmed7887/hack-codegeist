// src/forge/rovo.js
//
// Deterministic handlers behind the rovo:agent actions. Code decides the match
// and the priority; Rovo only explains these structured results in chat.
// No LLM is called here (no Forge LLM credits in Codegeist).

import matchRules from "../../rules/match_rules.json" with { type: "json" };
import { draftId } from "./storage.js";
import { OPENFDA_DISCLAIMER } from "./jira.js";

const KEY_ORDER = matchRules.match_keys_in_order;
// review_needed (recall class unknown) sorts with P1: it must never sink below classified recalls.
const PRIORITY_RANK = { review_needed: 1, "P1-same-day": 1, "P2-7-days": 2, "P3-30-days": 3 };
const CLASS_LABEL = { "1": "Class I", "2": "Class II", "3": "Class III" };

const KEY_WHY = {
  udi_di_exact: "A UDI-DI printed in the recall text is identical to the asset's UDI-DI. Strongest identity signal.",
  catalog_or_model_exact: "A model or catalog number in the recall text is identical to the asset's model or catalog number. No UDI-DI matched.",
  product_code_and_firm: "Only the FDA product code and the recalling firm match. This is a weak signal: the asset may be a different product from the same manufacturer.",
};

export function checklistFor(draft) {
  const items = [
    "Locate the asset physically (see location and department) and read the label on the device.",
    "Compare the label's UDI / model / lot / serial with the identifiers listed in this explanation and in the manufacturer's recall notice.",
    "Read the firm's recommended action in the FDA recall record and the manufacturer notice.",
    "Decide, under your facility's recall procedure, whether the unit is affected and what to do with it. RecallRouter never quarantines, retires or closes a device for you.",
    "Record the outcome in the Jira ticket and tell the department lead.",
  ];
  if (draft.review_needed) {
    items.unshift("MANDATORY: confirm by hand that this physical device is the recalled product before approving (weak product-code + firm match).");
  }
  return items;
}

export function explainDraft(draft) {
  const label = draft.recall.recall_class ?? null;
  return {
    found: true,
    draft_id: draft.id,
    recall_id: draft.recall.product_res_number,
    asset_id: draft.asset.asset_id,
    status: draft.status,
    match_key: draft.key,
    match_key_rank: `${KEY_ORDER.indexOf(draft.key) + 1} of ${KEY_ORDER.length} (order: ${KEY_ORDER.join(" > ")})`,
    why: KEY_WHY[draft.key],
    matched_on: draft.matched_on ?? [],
    extracted_identifiers: draft.extracted ?? {},
    fda_recall_class: label,
    device_class_info: draft.recall.device_class ?? null,
    priority_rule: { priority: draft.priority, rule: label ? `FDA recall ${label} -> ${matchRules.priority_by_recall_class[label]}` : "FDA recall classification unavailable: review_needed (a person must confirm the class on FDA before setting urgency)", from: "rules/match_rules.json#priority_by_recall_class" },
    manual_identity_review_required: draft.review_needed === true,
    human_hold: matchRules.human_hold,
    rules_status: matchRules.status,
    recommended_checklist: checklistFor(draft),
    asset: draft.asset,
    recalling_firm: draft.recall.recalling_firm,
    reason_for_recall: draft.recall.reason_for_recall,
    disclaimer: OPENFDA_DISCLAIMER,
  };
}

export async function explainRecallMatch({ recallId, assetId }, { store }) {
  const draft = await store.getDraft(draftId(recallId, assetId));
  if (!draft) {
    return { found: false, message: `No stored match for recall ${recallId} and asset ${assetId}. Run a poll or check the IDs.` };
  }
  return explainDraft(draft);
}

export async function listPendingDrafts({ priorityFilter } = {}, { store }) {
  const filter = priorityFilter ? String(priorityFilter).toUpperCase().split("-")[0] : null; // "P1" from "P1" or "P1-same-day"
  const pending = (await store.listDrafts())
    .filter((d) => d.status === "draft_awaiting_approval")
    .filter((d) => !filter || (d.priority ?? "").toUpperCase().startsWith(filter))
    .sort((a, b) => (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9) || a.id.localeCompare(b.id));
  return {
    count: pending.length,
    drafts: pending.map((d) => ({
      draft_id: d.id,
      priority: d.priority,
      match_key: d.key,
      review_needed: d.review_needed,
      recall_id: d.recall.product_res_number,
      recalling_firm: d.recall.recalling_firm,
      asset_id: d.asset.asset_id,
      location: d.asset.location,
      department: d.asset.department,
    })),
    note: "These are drafts awaiting a named biomedical engineer. None has been escalated to Jira.",
  };
}

export async function checkAssetRecallStatus({ assetId, udiDi } = {}, { store }) {
  const drafts = await store.listDrafts();
  const inventory = await store.getInventory();
  const asset =
    inventory.find((a) => assetId && a.asset_id === assetId) ??
    inventory.find((a) => udiDi && a.udi_di && a.udi_di.toUpperCase() === String(udiDi).toUpperCase());
  const id = asset?.asset_id ?? assetId;
  const matches = drafts.filter((d) => d.asset.asset_id === id || (udiDi && d.asset.udi_di && d.asset.udi_di.toUpperCase() === String(udiDi).toUpperCase()));
  return {
    asset_known: Boolean(asset),
    asset_id: id ?? null,
    recall_matches: matches.map((d) => ({ draft_id: d.id, recall_id: d.recall.product_res_number, priority: d.priority, match_key: d.key, status: d.status, jira_issue_key: d.jira_issue_key ?? null })),
    summary: matches.length
      ? `${matches.length} stored recall match(es) for this asset.`
      : asset
        ? "No stored recall match for this asset in the last polls. This is not a clearance: matching only covers recalls polled so far."
        : "Asset not found in the stored inventory.",
  };
}
