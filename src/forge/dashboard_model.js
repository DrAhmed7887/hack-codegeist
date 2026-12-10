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

/**
 * Turn a resolver result into a human banner: { appearance, title, text, issueKey }.
 * Never prints raw JSON; unknown shapes fall back to a generic sentence.
 */
export function describeResult(r) {
  if (!r || typeof r !== "object") return { appearance: "success", title: "Done", text: "Done.", issueKey: null };
  if (r.blocked) return { appearance: "error", title: `BLOCKED (${r.gate})`, text: r.message ?? "Blocked by a safety gate.", issueKey: null };
  if (r.ok === false) return { appearance: "error", title: "Not done", text: r.message ?? "The action did not complete.", issueKey: null };
  if (r.issue?.key) return { appearance: "success", title: "Approved", text: " created.", issueKey: r.issue.key };
  if (r.message) return { appearance: "success", title: "Done", text: r.message, issueKey: null };
  if (r.recalls_processed != null && r.posted_from !== undefined) {
    const range = r.posted_from && r.posted_to ? ` (posted ${r.posted_from} to ${r.posted_to})` : "";
    return { appearance: "success", title: "Demo batch loaded", text: `Loaded ${r.recalls_processed} bundled openFDA recalls${range}: ${r.drafts_created} new drafts, ${r.duplicates_skipped} already queued.`, issueKey: null };
  }
  if (r.recalls_fetched != null) {
    return { appearance: "success", title: "Poll complete", text: `Fetched ${r.recalls_fetched} recalls from openFDA: ${r.drafts_created} new drafts, ${r.duplicates_skipped} already queued.`, issueKey: null };
  }
  if (r.ok === true && r.draft) return { appearance: "success", title: "Done", text: `Draft ${r.draft.id ?? ""} is now ${r.draft.status}.`.replace("  ", " "), issueKey: null };
  return { appearance: "success", title: "Done", text: "Done.", issueKey: null };
}
