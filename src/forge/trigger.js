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
export function buildOpenFdaUrl(sinceDate, { limit = 100, skip = 0, base = OPENFDA_URL } = {}) {
  const to = new Date().toISOString().slice(0, 10);
  const page = skip > 0 ? `&skip=${skip}` : "";
  // Oldest first, so a poll capped at maxPages can resume from the last date it saw.
  return `${base}?search=event_date_posted:[${sinceDate}+TO+${to}]&sort=event_date_posted:asc&limit=${limit}${page}`;
}

/**
 * Live openFDA fetcher. `fetchImpl` is injectable; default is Forge's egress-aware fetch.
 * Pages through every result in the window (openFDA caps one response at
 * `limit`), up to maxPages so one poll stays inside the Forge time limit.
 * Paging starts at `skip` (default 0). When the cap cuts the window short,
 * the returned array carries `nextSkip` (the offset of the first unfetched
 * result) and runScheduledPoll resumes the same window from there.
 * Recall records carry no classification, so a second lookup against
 * /device/enforcement.json (by recall number) joins the FDA recall class on.
 * If that lookup fails the recalls are returned unclassified, which the matcher
 * turns into priority "review_needed" (never a low tier).
 */
export function createOpenFdaFetcher({ fetchImpl, limit = 100, maxPages = 5 } = {}) {
  return async function fetchRecalls({ sinceDate, skip = 0 }) {
    const f = fetchImpl ?? (await import("@forge/api")).fetch;
    const recalls = [];
    let truncated = false;
    for (let page = 0; page < maxPages; page++) {
      const res = await f(buildOpenFdaUrl(sinceDate, { limit, skip: skip + page * limit }));
      if (res.status === 404) break; // openFDA answers 404 when there are no (more) results
      if (!res.ok) throw new Error(`openFDA request failed: HTTP ${res.status}`);
      const body = await res.json();
      const results = body.results ?? [];
      recalls.push(...results);
      const total = body.meta?.results?.total ?? skip + recalls.length;
      if (results.length < limit || skip + recalls.length >= total) break;
      if (page === maxPages - 1) truncated = true;
    }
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
    const joined = joinRecallClassification(recalls, enforcement);
    if (truncated) Object.defineProperty(joined, "nextSkip", { value: skip + recalls.length });
    return joined;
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

/** Match recalls to inventory and save NEW drafts (deduplicated by draft id). Shared by the live poll and the bundled demo batch. */
async function matchAndSave({ recalls, inventory, store, startedAt }) {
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
  return { perRecall, created, duplicates };
}

/**
 * Demo batch: the same deterministic extract/match/draft pipeline over the
 * bundled snapshot of real openFDA recalls (data/recalls_200.json) with the
 * cached FDA recall classes (data/recall_classifications.json). No network.
 * The live poll state is left untouched. Duplicates are skipped exactly like
 * a live poll (saveDraftIfNew by recall::asset id). Never creates Jira issues.
 * @param {{recallsFile: {meta: object, results: object[]}, classFile: {classifications: object}}} snapshot
 */
export async function runBundledDemoBatch({ store, snapshot, seedInventory, now = () => new Date().toISOString() }) {
  let inventory = await store.getInventory();
  if (inventory.length === 0 && seedInventory) {
    inventory = await seedInventory();
    await store.setInventory(inventory);
  }
  const startedAt = now();
  const classes = snapshot.classFile?.classifications ?? {};
  const recalls = snapshot.recallsFile.results.map((r) => ({ ...r, recall_classification: classes[r.product_res_number] ?? null }));
  const posted = recalls.map((r) => r.event_date_posted).filter(Boolean).sort();
  const { perRecall, created, duplicates } = await matchAndSave({ recalls, inventory, store, startedAt });
  const metrics = {
    ran_at: startedAt,
    source: "bundled snapshot data/recalls_200.json (real openFDA device recalls, no network)",
    snapshot_generated_at: snapshot.recallsFile.meta?.generated_at ?? null,
    posted_from: posted[0] ?? null,
    posted_to: posted[posted.length - 1] ?? null,
    recalls_processed: recalls.length,
    recalls_with_match: perRecall.filter((p) => p.hits.length > 0).length,
    drafts_created: created,
    duplicates_skipped: duplicates,
    jira_issues_created: 0,
  };
  await store.setDemoBatchState(metrics);
  await store.appendAudit({ type: "demo_batch", ...metrics });
  return metrics;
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
  const resumeSkip = Number.isInteger(previous?.resume_skip) ? previous.resume_skip : 0;
  const startedAt = now();

  const recalls = await fetchRecalls({ sinceDate, skip: resumeSkip });
  const { perRecall, created, duplicates } = await matchAndSave({ recalls, inventory, store, startedAt });

  // A capped poll keeps the same window and resumes at the next unfetched
  // offset (results are oldest first; saveDraftIfNew makes any overlap harmless).
  const truncated = Number.isInteger(recalls.nextSkip);
  const metrics = {
    last_poll_at: startedAt,
    last_poll_date: truncated ? sinceDate : startedAt.slice(0, 10),
    resume_skip: truncated ? recalls.nextSkip : 0,
    window_truncated: truncated,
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
