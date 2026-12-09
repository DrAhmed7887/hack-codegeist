// src/classification.js
//
// Recall classification (Class I/II/III, 21 CFR 7.3(m)) lives on the openFDA
// /device/enforcement.json record, NOT on /device/recall.json. The two are
// joined on the recall number:
//   recall.product_res_number === enforcement.recall_number   (e.g. "Z-0009-2026")
// (recall.res_event_number === enforcement.event_id is a second, consistent key.)
// Pure module: no fs/network. Fetching is done by callers (trigger.js, scripts).

export const ENFORCEMENT_URL = "https://api.fda.gov/device/enforcement.json";
const VALID = new Set(["Class I", "Class II", "Class III"]);

/** Normalize an enforcement `classification` value to "Class I"/"Class II"/"Class III" or null. */
export function normalizeRecallClass(value) {
  const v = typeof value === "string" ? value.trim() : "";
  return VALID.has(v) ? v : null;
}

/** openFDA query URL for the enforcement records of a list of recall numbers (<= 100). */
export function buildEnforcementUrl(recallNumbers, { base = ENFORCEMENT_URL } = {}) {
  const terms = recallNumbers.map((n) => `"${n}"`).join("+OR+");
  return `${base}?search=recall_number:(${terms})&limit=100`;
}

/** Map recall_number -> normalized classification from enforcement records. */
export function classificationMap(enforcementRecords) {
  const map = new Map();
  for (const e of enforcementRecords ?? []) {
    const cls = normalizeRecallClass(e?.classification);
    if (e?.recall_number && cls) map.set(e.recall_number, cls);
  }
  return map;
}

/**
 * Attach `recall_classification` to each recall (null when no enforcement
 * record or an unrecognised value: never guessed from device_class).
 */
export function joinRecallClassification(recalls, enforcementRecords) {
  const map = classificationMap(enforcementRecords);
  return recalls.map((r) => ({ ...r, recall_classification: map.get(r.product_res_number) ?? null }));
}
