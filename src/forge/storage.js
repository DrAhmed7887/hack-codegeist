// src/forge/storage.js
//
// Key-value store abstraction for RecallRouter state. Runs on an injected
// in-memory adapter in tests / the browser demo and on Forge KVS at runtime.
//
// Layout (one value per key, so no single value nears the KVS per-key size limit):
//   inventory            -> array of assets (synthetic demo inventory, ~170 KB for 500 assets)
//   draft:<id>           -> one draft, id = "<recall_id>::<asset_id>"   (deduped by id)
//   draft_index          -> array of draft ids
//   audit:<000001>       -> one audit event (append-only: never rewritten or deleted)
//   audit_count          -> number of audit events
//   poll_state           -> metrics of the last scheduled poll

export const draftId = (recallId, assetId) => `${recallId}::${assetId}`;

/** In-memory adapter with the same get/set/delete surface as Forge KVS. */
export function createMemoryAdapter(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {
    async get(key) {
      return data.has(key) ? structuredClone(data.get(key)) : undefined;
    },
    async set(key, value) {
      data.set(key, structuredClone(value));
    },
    async delete(key) {
      data.delete(key);
    },
    _dump: () => Object.fromEntries(data),
  };
}

/**
 * Forge runtime adapter. @forge/kvs is preferred; the legacy `storage` export
 * of @forge/api is the fallback. Both are loaded lazily so importing this file
 * in plain Node never requires the Forge packages.
 */
export async function createForgeAdapter() {
  try {
    const { kvs } = await import("@forge/kvs");
    return {
      get: (k) => kvs.get(k),
      set: (k, v) => kvs.set(k, v),
      delete: (k) => kvs.delete(k),
    };
  } catch {
    const { storage } = await import("@forge/api");
    return {
      get: (k) => storage.get(k),
      set: (k, v) => storage.set(k, v),
      delete: (k) => storage.delete(k),
    };
  }
}

const pad = (n) => String(n).padStart(6, "0");

export function createStore(adapter, { now = () => new Date().toISOString() } = {}) {
  return {
    async getInventory() {
      return (await adapter.get("inventory")) ?? [];
    },
    async setInventory(assets) {
      await adapter.set("inventory", assets);
    },

    async getDraft(id) {
      return (await adapter.get(`draft:${id}`)) ?? null;
    },
    async listDrafts() {
      const ids = (await adapter.get("draft_index")) ?? [];
      const drafts = await Promise.all(ids.map((id) => adapter.get(`draft:${id}`)));
      return drafts.filter(Boolean);
    },
    /** Save a draft only if its id is new. Returns true when saved, false when it was a duplicate. */
    async saveDraftIfNew(draft) {
      const existing = await adapter.get(`draft:${draft.id}`);
      if (existing) return false;
      await adapter.set(`draft:${draft.id}`, draft);
      const ids = (await adapter.get("draft_index")) ?? [];
      await adapter.set("draft_index", [...ids, draft.id]);
      return true;
    },
    async updateDraft(id, patch) {
      const existing = await adapter.get(`draft:${id}`);
      if (!existing) return null;
      const next = { ...existing, ...patch, updated_at: now() };
      await adapter.set(`draft:${id}`, next);
      return next;
    },

    /** Append-only audit log. Events are never updated or deleted. */
    async appendAudit(event) {
      const count = (await adapter.get("audit_count")) ?? 0;
      const entry = { seq: count + 1, at: now(), ...event };
      await adapter.set(`audit:${pad(count + 1)}`, entry);
      await adapter.set("audit_count", count + 1);
      return entry;
    },
    async listAudit({ limit } = {}) {
      const count = (await adapter.get("audit_count")) ?? 0;
      const from = limit ? Math.max(1, count - limit + 1) : 1;
      const events = [];
      for (let i = from; i <= count; i++) events.push(await adapter.get(`audit:${pad(i)}`));
      return events.filter(Boolean);
    },

    async getPollState() {
      return (await adapter.get("poll_state")) ?? null;
    },
    async setPollState(state) {
      await adapter.set("poll_state", state);
    },
  };
}
