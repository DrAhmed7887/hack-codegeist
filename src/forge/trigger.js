// src/forge/trigger.js
//
// scheduledTrigger handler. Fetches openFDA recalls, matches them against the
// stored inventory with the deterministic matcher, and saves NEW matches as
// draft_awaiting_approval. It never creates a Jira issue: escalation is only
// reachable through escalateDraftToJira after a named human approves.

import { matchRecallsToInventory, describeMatch } from "../match.js";
import { draftId } from "./storage.js";
import { buildEnforcementUrl, joinRecallClassification } from "../classification.js";

export const OPENFDA_URL = "https://api.fda.gov/device/recall.json";

/** Build the openFDA query URL for recalls posted since a date (YYYY-MM-DD). */
export function buildOpenFdaUrl(sinceDate, { limit = 100, base = OPENFDA_URL } = {}) {
  const to = new Date().toISOString().slice(0, 10);
  return `${base}?search=event_date_posted:[${sinceDate}+TO+${to}]&limit=${limit}`;
}

/**
 * Live openFDA fetcher. `fetchImpl` is injectable; default is Forge's egress-aware fetch.
 * Recall records carry no classification, so a second lookup against
 * /device/enforcement.json (by recall number) joins the FDA recall class on.
 * If that lookup fails the recalls are returned unclassified, which the matcher
 * turns into priority "review_needed" (never a low tier).
 */
export function createOpenFdaFetcher({ fetchImpl, limit = 100 } = {}) {
  return async function fetchRecalls({ sinceDate }) {
    const f = fetchImpl ?? (await import("@forge/api")).fetch;
    const res = await f(buildOpenFdaUrl(sinceDate, { limit }));
    if (res.status === 404) return []; // openFDA answers 404 when there are no results
    if (!res.ok) throw new Error(`openFDA request failed: HTTP ${res.status}`);
    const body = await res.json();
    const recalls = body.results ?? [];
    const numbers = [...new Set(recalls.map((r) => r.product_res_number).filter(Boolean))];
    const enforcement = [];
    for (let i = 0; i < numbers.length; i += 100) {
      try {
        const er = await f(buildEnforcementUrl(numbers.slice(i, i + 100)));
        if (er.ok) enforcement.push(...((await er.json()).results ?? []));
      } catch {
        // leave this batch unclassified: handled as review_needed downstream
      }
    }
    return joinRecallClassification(recalls, enforcement);
  };
}

/** Offline fetcher over a fixed list (fixtures, demo, tests). */
export function createFixtureFetcher(recalls) {
  return async () => recalls;
}

export function enrichDraft(draft, recall, asset, extracted, createdAt) {
  return {
    ...draft,
    id: draftId(draft.recall.product_res_number, draft.asset.asset_id),
    created_at: createdAt,
    recall: { ...draft.recall, reason_for_recall: recall.reason_for_recall ?? null },
    asset: { ...draft.asset, manufacturer: asset.manufacturer, model: asset.model, catalog: asset.catalog, udi_di: asset.udi_di },
    extracted,
    matched_on: describeMatch(extracted, asset, draft.key),
  };
}

/**
 * One poll cycle.
 * @param {{store: object, fetchRecalls: Function, seedInventory?: Function, now?: Function}} deps
 */
export async function runScheduledPoll({ store, fetchRecalls, seedInventory, now = () => new Date().toISOString() }) {
  let inventory = await store.getInventory();
  if (inventory.length === 0 && seedInventory) {
    inventory = await seedInventory();
    await store.setInventory(inventory);
  }
  const previous = await store.getPollState();
  const sinceDate = previous?.last_poll_date ?? new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const startedAt = now();

  const recalls = await fetchRecalls({ sinceDate });
  const { perRecall, drafts } = matchRecallsToInventory(recalls, inventory);
  const byId = new Map(recalls.map((r) => [r.product_res_number, r]));
  const assetsById = new Map(inventory.map((a) => [a.asset_id, a]));
  const extractedById = new Map(perRecall.map((p) => [p.recall_id, p.extracted]));

  let created = 0;
  let duplicates = 0;
  for (const d of drafts) {
    const recall = byId.get(d.recall.product_res_number);
    const asset = assetsById.get(d.asset.asset_id);
    const draft = enrichDraft(d, recall, asset, extractedById.get(d.recall.product_res_number), startedAt);
    (await store.saveDraftIfNew(draft)) ? created++ : duplicates++;
  }

  const metrics = {
    last_poll_at: startedAt,
    last_poll_date: startedAt.slice(0, 10),
    recalls_fetched: recalls.length,
    recalls_with_match: perRecall.filter((p) => p.hits.length > 0).length,
    drafts_created: created,
    duplicates_skipped: duplicates,
    jira_issues_created: 0, // by construction: this handler cannot create Jira issues
  };
  await store.setPollState(metrics);
  await store.appendAudit({ type: "poll", ...metrics });
  return metrics;
}
