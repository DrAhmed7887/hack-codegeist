// src/match.js
//
// Pure matching of FDA device recalls against a hospital asset inventory.
// No fs/network access: this module must run inside a Forge function.
//
// Rules come from rules/match_rules.json (never edited by code):
//   - match_keys_in_order: ["udi_di_exact", "catalog_or_model_exact", "product_code_and_firm"]
//   - product_code_only_match: "review_needed (never auto-route)"
//   - priority_by_recall_class: {"Class I": "P1-same-day", ...} keyed by the FDA RECALL
//     classification (enforcement record), never by device class. Missing -> "review_needed".
//   - human_hold: work orders are drafts until a named biomed engineer approves.

import matchRules from "../rules/match_rules.json" with { type: "json" };
import { extractIdentifiers } from "./extract.js";
import { normalizeRecallClass } from "./classification.js";

const MATCH_KEYS_IN_ORDER = matchRules.match_keys_in_order;
const PRIORITY_BY_RECALL_CLASS = matchRules.priority_by_recall_class;
// Priority when the recall classification is unknown: never a lower tier.
const PRIORITY_REVIEW_NEEDED = "review_needed";

// openFDA's openfda.device_class ("1"/"2"/"3", plus "U"/"N"/missing) is the
// DEVICE risk class (Class III = highest-risk device). It is kept as an
// informational field only and never feeds priority.
const DEVICE_CLASS_NUMERAL_TO_LABEL = {
  "1": "Class I",
  "2": "Class II",
  "3": "Class III",
};

function normalizeDeviceClass(recall) {
  const raw = recall?.openfda?.device_class;
  const value = Array.isArray(raw) ? raw[0] : raw;
  return DEVICE_CLASS_NUMERAL_TO_LABEL[value] ?? null;
}

/** FDA recall classification joined onto the recall (see src/classification.js), or null. */
function recallClassOf(recall) {
  return normalizeRecallClass(recall?.recall_classification);
}

function priorityForRecall(recall) {
  const label = recallClassOf(recall);
  return (label && PRIORITY_BY_RECALL_CLASS[label]) || PRIORITY_REVIEW_NEEDED;
}

function upper(s) {
  return typeof s === "string" ? s.toUpperCase().trim() : s;
}

/** Build a set-valued index from a list of strings -> items, case-insensitive. */
function indexBy(items, keyFn) {
  const map = new Map();
  for (const item of items) {
    const keys = keyFn(item);
    for (const rawKey of keys) {
      if (!rawKey) continue;
      const key = upper(rawKey);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
  }
  return map;
}

/**
 * Index an inventory of assets for fast lookup by each match key type.
 * @param {Array<object>} assets
 */
export function buildAssetIndex(assets) {
  return {
    byUdiDi: indexBy(assets, (a) => [a.udi_di].filter(Boolean)),
    byCatalogOrModel: indexBy(assets, (a) => [a.catalog, a.model].filter(Boolean)),
    byProductCodeAndFirm: indexBy(assets, (a) => [
      a.product_code && a.manufacturer ? `${a.product_code}::${a.manufacturer}` : null,
    ].filter(Boolean)),
  };
}

/**
 * Find assets matching a recall for a single match key type.
 * @returns {Array<{asset: object, key: string}>}
 */
function matchByKey(key, recall, extracted, index, recallFirm) {
  const found = [];
  const seenAssetIds = new Set();

  function add(asset) {
    if (!seenAssetIds.has(asset.asset_id)) {
      seenAssetIds.add(asset.asset_id);
      found.push({ asset, key });
    }
  }

  if (key === "udi_di_exact") {
    for (const udi of extracted.udi_dis) {
      for (const asset of index.byUdiDi.get(upper(udi)) ?? []) add(asset);
    }
  } else if (key === "catalog_or_model_exact") {
    for (const candidate of [...extracted.models, ...extracted.catalogs]) {
      for (const asset of index.byCatalogOrModel.get(upper(candidate)) ?? []) add(asset);
    }
  } else if (key === "product_code_and_firm") {
    const productCode = recall.product_code;
    if (productCode && recallFirm) {
      const lookupKey = `${upper(productCode)}::${upper(recallFirm)}`;
      for (const asset of index.byProductCodeAndFirm.get(lookupKey) ?? []) add(asset);
    }
  }

  return found;
}

/**
 * Match a single recall against the asset index, trying match keys in the
 * order defined by match_rules.json#match_keys_in_order. The first key that
 * produces any hits wins (stops cascading to weaker keys), matching the
 * intent that udi_di_exact is strongest and product_code_and_firm is
 * weakest/review-only.
 *
 * @param {object} recall - raw openFDA recall record
 * @param {object} index - result of buildAssetIndex(assets)
 * @returns {{recall_id: string, matches: Array<object>}}
 */
export function matchRecallToAssets(recall, index) {
  const extracted = extractIdentifiers(recall);
  const recallFirm = recall.recalling_firm;

  for (const key of MATCH_KEYS_IN_ORDER) {
    const hits = matchByKey(key, recall, extracted, index, recallFirm);
    if (hits.length > 0) {
      return { recall_id: recall.product_res_number, key_used: key, hits, extracted };
    }
  }

  return { recall_id: recall.product_res_number, key_used: null, hits: [], extracted };
}

/**
 * Build a draft work order for a single recall/asset/key match.
 * The app never closes, retires, or quarantines a device by itself: this
 * always returns a draft awaiting a named biomed engineer's approval
 * (human_hold, per rules/match_rules.json and .kiro/steering/rules.md).
 */
export function buildWorkOrderDraft(recall, asset, key) {
  const reviewNeeded = key === "product_code_and_firm";
  const priority = priorityForRecall(recall);

  return {
    recall: {
      product_res_number: recall.product_res_number,
      recalling_firm: recall.recalling_firm,
      product_code: recall.product_code,
      reason_for_recall: recall.reason_for_recall ?? null,
      recall_class: recallClassOf(recall),
      device_class: normalizeDeviceClass(recall), // informational only; never lowers priority
    },
    asset: {
      asset_id: asset.asset_id,
      device_name: asset.device_name,
      location: asset.location,
      department: asset.department,
    },
    key,
    priority,
    // Human flag: recall classification missing, so priority could not be set.
    classification_review_needed: priority === PRIORITY_REVIEW_NEEDED,
    review_needed: reviewNeeded,
    // Never auto-routed: product_code-only matches always require review,
    // regardless of priority. Every draft requires human sign-off anyway
    // (human_hold), but product-code-only matches are additionally flagged
    // because product_code+firm alone is a weak identity signal.
    auto_routed: !reviewNeeded,
    status: "draft_awaiting_approval",
  };
}

/**
 * Match a list of recalls against an inventory of assets, producing one
 * draft work order per (recall, matched asset) pair.
 *
 * @param {Array<object>} recalls
 * @param {Array<object>} assets
 * @returns {{index: object, perRecall: Array<object>, drafts: Array<object>}}
 */
export function matchRecallsToInventory(recalls, assets) {
  const index = buildAssetIndex(assets);
  const perRecall = [];
  const drafts = [];

  for (const recall of recalls) {
    const result = matchRecallToAssets(recall, index);
    perRecall.push(result);
    for (const { asset, key } of result.hits) {
      drafts.push(buildWorkOrderDraft(recall, asset, key));
    }
  }

  return { index, perRecall, drafts };
}

/**
 * Which extracted recall tokens matched which asset fields, for evidence in
 * drafts, Jira tickets and Rovo explanations. Pure; does not affect matching.
 * @returns {Array<{field: string, value: string}>}
 */
export function describeMatch(extracted, asset, key) {
  const out = [];
  if (key === "udi_di_exact") {
    for (const u of extracted.udi_dis) if (upper(asset.udi_di) === upper(u)) out.push({ field: "udi_di", value: u });
  } else if (key === "catalog_or_model_exact") {
    for (const m of extracted.models) if (upper(asset.model) === upper(m)) out.push({ field: "model", value: m });
    for (const c of extracted.catalogs) if (upper(asset.catalog) === upper(c)) out.push({ field: "catalog", value: c });
  } else if (key === "product_code_and_firm") {
    out.push({ field: "product_code", value: asset.product_code }, { field: "manufacturer", value: asset.manufacturer });
  }
  return out;
}

export const _internal = {
  MATCH_KEYS_IN_ORDER,
  PRIORITY_BY_RECALL_CLASS,
  PRIORITY_REVIEW_NEEDED,
  DEVICE_CLASS_NUMERAL_TO_LABEL,
  normalizeDeviceClass,
  recallClassOf,
  priorityForRecall,
};
