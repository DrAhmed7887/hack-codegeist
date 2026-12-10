// src/forge/dashboard_model.js
//
// Pure view-model helpers for dashboard.jsx (kept out of the JSX so they are unit-tested offline).

export const MAX_CARDS = 25;

const RANK = { P1: 0, P2: 1, P3: 2, review_needed: 3 };
export const priorityRank = (p) => RANK[(p ?? "").split("-")[0]] ?? 4;

/** P1 first, then P2, P3, review_needed, anything else; stable by draft id within a tier. */
export function sortDrafts(drafts) {
  return [...drafts].sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority) || String(a.id).localeCompare(String(b.id)));
}

/** Sorted drafts capped for rendering: { shown, total, note }. */
export function capDrafts(drafts, max = MAX_CARDS) {
  const sorted = sortDrafts(drafts);
  const shown = sorted.slice(0, max);
  return { shown, total: sorted.length, note: sorted.length > max ? `Showing ${max} of ${sorted.length}` : null };
}

export const jiraBrowsePath = (key) => `/browse/${encodeURIComponent(key)}`;
