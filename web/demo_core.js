var RecallRouterCore = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // web/demo_entry.js
  var demo_entry_exports = {};
  __export(demo_entry_exports, {
    OPENFDA_DISCLAIMER: () => OPENFDA_DISCLAIMER,
    buildAssetIndex: () => buildAssetIndex,
    buildWorkOrderDraft: () => buildWorkOrderDraft,
    checkAssetRecallStatus: () => checkAssetRecallStatus,
    createFixtureFetcher: () => createFixtureFetcher,
    createMemoryAdapter: () => createMemoryAdapter,
    createResolverHandlers: () => createResolverHandlers,
    createStore: () => createStore,
    describeMatch: () => describeMatch,
    enrichDraft: () => enrichDraft,
    extractIdentifiers: () => extractIdentifiers,
    listPendingDrafts: () => listPendingDrafts,
    matchRecallToAssets: () => matchRecallToAssets,
    matchRecallsToInventory: () => matchRecallsToInventory,
    matchRules: () => match_rules_default2,
    runScheduledPoll: () => runScheduledPoll
  });

  // rules/match_rules.json with { type: 'json' }
  var match_rules_default = {
    status: "signed",
    signed_by: "Dr Ahmed Zayed (clinical lead)",
    signed_on: "2026-12-09",
    decision: "Priority follows the FDA recall classification (21 CFR 7.3(m)), taken from the openFDA enforcement record, not the device risk class (openfda.device_class). If the recall classification is missing, the draft is marked review_needed and is never given a lower tier.",
    note: "Matching and priority rules for routing FDA device recalls to a hospital asset inventory.",
    match_keys_in_order: ["udi_di_exact", "catalog_or_model_exact", "product_code_and_firm"],
    udi_di_regex: "\\b\\(?01\\)?\\s?(\\d{14})\\b|UDI[- /]?DI[^0-9A-Z]{0,6}([0-9A-Z]{8,14})",
    priority_by_recall_class: { "Class I": "P1-same-day", "Class II": "P2-7-days", "Class III": "P3-30-days" },
    product_code_only_match: "review_needed (never auto-route)",
    human_hold: "Work orders are drafts until a named biomed engineer approves."
  };

  // src/extract.js
  var UDI_DI_REGEX = new RegExp(match_rules_default.udi_di_regex, "gi");
  var NON_ID = /^(?:NONE|N\/A|NA|NULL|UNKNOWN|TBD|NOT|ALL|AND)$/i;
  var HAS_DIGIT = /\d/;
  var TRAIL_PUNCT = /[.\-\/,;:]+$/;
  function dedupe(arr) {
    return [...new Set(arr.filter(Boolean))];
  }
  function clean(token) {
    return token.replace(TRAIL_PUNCT, "").toUpperCase();
  }
  function isUdiLike(value) {
    return /\d{8}/.test(value) && !NON_ID.test(value);
  }
  function isModelLike(value) {
    return value.length >= 2 && HAS_DIGIT.test(value) && !NON_ID.test(value);
  }
  var UDI_LABEL = /\b(?:UDI[-\/ ]?DI\/GTIN|UDI[-\/ ]?DI|UID\/DI|UDI|GTIN)\b/gi;
  var UDI_SEGMENT_STOP = /\b(?:Serial|Lots?|System|Software|Expir\w*|Model|Catalog|REF|PN|Part)\b|;|\n[ \t]*\n/i;
  var UDI_TOKEN = /(?<![A-Z0-9\/$+])(?=[A-Z0-9]*\d{8})[A-Z0-9]{8,14}(?![A-Z0-9\/$])/gi;
  var HIBC = /(?<![A-Z0-9])\+[A-Z][A-Z0-9]{3}[A-Z0-9]{3,18}(?![A-Z0-9])/g;
  var BRACKET_PAIR = /\[\s*([A-Z0-9][A-Z0-9.\-\/]{2,30})\s*;\s*(\d{14})\s*\]/gi;
  var SLASH_HEADER = /REF\s*\/\s*UDI[-\s]?DI\s*\/\s*Lot/i;
  var SLASH_ROW = /(?:^|[\n;])\s*([A-Z0-9][A-Z0-9.\-]{3,24})\/(\d{12,14})\/([^;]*)/gi;
  function labelSegments(text2) {
    const labels = [...text2.matchAll(UDI_LABEL)];
    const segments = [];
    for (let i = 0; i < labels.length; i++) {
      const start = labels[i].index + labels[i][0].length;
      let end = i + 1 < labels.length ? labels[i + 1].index : text2.length;
      const rest = text2.slice(start, end);
      const stop = rest.search(UDI_SEGMENT_STOP);
      if (stop >= 0) end = start + stop;
      segments.push(text2.slice(start, end));
    }
    return segments;
  }
  function parseSlashRows(text2) {
    const out = { udis: [], catalogs: [], lots: [] };
    if (!SLASH_HEADER.test(text2)) return out;
    for (const m of text2.matchAll(SLASH_ROW)) {
      out.catalogs.push(clean(m[1]));
      out.udis.push(m[2]);
      for (const tok of m[3].split(/[,\s]+/)) {
        const t = clean(tok);
        if (t && HAS_DIGIT.test(t) && /^[A-Z0-9][A-Z0-9\-]{1,24}$/.test(t)) out.lots.push(t);
      }
    }
    return out;
  }
  function extractUdiDis(text2) {
    if (!text2) return [];
    const out = [];
    const re = new RegExp(UDI_DI_REGEX.source, UDI_DI_REGEX.flags);
    for (const m of text2.matchAll(re)) {
      const value = (m[1] || m[2] || "").toUpperCase();
      if (value && isUdiLike(value)) out.push(value);
    }
    for (const seg of labelSegments(text2)) {
      for (const m of seg.matchAll(UDI_TOKEN)) out.push(m[0].toUpperCase());
    }
    for (const m of text2.matchAll(HIBC)) out.push(m[0].toUpperCase());
    for (const m of text2.matchAll(BRACKET_PAIR)) out.push(m[2]);
    out.push(...parseSlashRows(text2).udis);
    return dedupe(out);
  }
  var MODEL_REGEX = /\b(?:Model(?:\/(?:Catalog|Item)\s*Number)?s?\s*(?:No\.?s?|Numbers?\.?)?\s*){1,2}(?:\([^)]*\)\s*)?(?:REF\s*)?[:#,\-]?\s*(?:(?:\(\d{1,2}\)|\d{1,2}\.)\s*){0,2}([A-Z0-9][A-Z0-9/.\-]{1,24})\b/gi;
  var LIST_NEXT = /(?:\s*,\s*(?:\(\d{1,2}\)\s*)?|\s+\(\d{1,2}\)\s*)([A-Z0-9][A-Z0-9\/.\-]{1,24})(?![A-Z0-9])/iy;
  var LINE_NEXT = /[ \t]*\n[ \t]*([A-Z0-9][A-Z0-9\/\-]{1,24})[ \t]*(?=\n|$)/iy;
  function consumeList(text2, pos, accept) {
    const values = [];
    for (; ; ) {
      let m;
      LIST_NEXT.lastIndex = pos;
      if (m = LIST_NEXT.exec(text2)) {
        const v = clean(m[1]);
        if (!accept(v)) break;
        values.push(v);
        pos = LIST_NEXT.lastIndex;
        continue;
      }
      LINE_NEXT.lastIndex = pos;
      if (m = LINE_NEXT.exec(text2)) {
        const v = clean(m[1]);
        if (!accept(v)) break;
        values.push(v);
        pos = LINE_NEXT.lastIndex;
        continue;
      }
      break;
    }
    return values;
  }
  function collect(text2, regex, accept) {
    const out = [];
    const re = new RegExp(regex.source, regex.flags);
    for (const m of text2.matchAll(re)) {
      const first = clean(m[1] ?? "");
      if (!accept(first)) continue;
      out.push(first);
      out.push(...consumeList(text2, m.index + m[0].length, accept));
    }
    return out;
  }
  function extractModels(text2) {
    if (!text2) return [];
    const out = collect(text2, MODEL_REGEX, isModelLike);
    for (const m of text2.matchAll(BRACKET_PAIR)) out.push(clean(m[1]));
    return dedupe(out);
  }
  var CATALOG_REGEX = /\b(?:Catalog\s*(?:No\.?|Number)|Item\s*(?:No\.?|Number)|REF\b|Part\s*(?:Numbers?|No\.?)|PN\b|SKU\b)(?:\s*REF\b)?\s*[:#]?\s*(?:\(\d{1,2}\)\s*)?([A-Z0-9][A-Z0-9\/.\-]{1,24})/gi;
  var PRODUCT_CODE_NUM = /\bProduct\s*Code\s*[:#]?\s*(\d{5,12})\b/gi;
  var TOKEN_BEFORE_LABEL = /(?<![A-Z0-9\-])([A-Z0-9][A-Z0-9\-\/]{3,24})[ \t]+(?:GTIN|UDI(?:[-\/ ]?DI)?)\s*[:#]?\s*\d{14}/gi;
  var LINE_BEFORE_UDI = /(?:^|\n)[ \t]*([A-Z0-9][A-Z0-9\-\/.]{3,24})[ \t]*\n[ \t]*UDI[-\s]?DI\b/gi;
  function extractCatalogs(text2) {
    if (!text2) return [];
    const out = collect(text2, CATALOG_REGEX, isModelLike);
    for (const re of [PRODUCT_CODE_NUM, TOKEN_BEFORE_LABEL, LINE_BEFORE_UDI]) {
      for (const m of text2.matchAll(new RegExp(re.source, re.flags))) {
        const v = clean(m[1]);
        if (isModelLike(v) && /[A-Z]{0,}\d/.test(v)) out.push(v);
      }
    }
    out.push(...parseSlashRows(text2).catalogs);
    return dedupe(out);
  }
  var LOT_LABEL = /\bLots?(?:\s+(?:Code|No\.?|Numbers?))?(?:\s+produced\s+from\s+\S+\s+to\s+\S+)?\s*[:#]?\s*/gi;
  var LOT_CHUNK_STOP = /\n[ \t]*\n|;|\b(?:Expir\w*|Exp|Serial|GTIN|UDI\w*|Model|Catalog|REF|Part|PN|System|Software|Versions?)\b/i;
  var LOT_TOKEN = /^[A-Z0-9][A-Z0-9\-]{1,24}$/;
  var LOT_LEAD = /^(?:Lots?|Code|No\.?|Numbers?):?$/i;
  var LOT_SKIP = /^(?:and|&)$/i;
  function extractLotsRaw(text2) {
    const out = [];
    for (const m of text2.matchAll(LOT_LABEL)) {
      const start = m.index + m[0].length;
      let rest = text2.slice(start);
      const hasColon = /[:#]\s*$/.test(m[0]);
      if (hasColon) rest = rest.replace(/^\s+/, "");
      const stop = rest.search(LOT_CHUNK_STOP);
      if (stop >= 0) rest = rest.slice(0, stop);
      const tokens = rest.split(/[,\s]+/).filter(Boolean);
      let i = 0;
      while (i < tokens.length && LOT_LEAD.test(tokens[i])) i++;
      const run = [];
      for (; i < tokens.length; i++) {
        const t = tokens[i];
        if (LOT_SKIP.test(t)) continue;
        const v = clean(t);
        if (LOT_TOKEN.test(v) && HAS_DIGIT.test(v)) run.push(v);
        else break;
      }
      out.push(...run);
    }
    out.push(...parseSlashRows(text2).lots);
    return out;
  }
  function extractIdentifiers(recall) {
    const text2 = [recall?.code_info, recall?.product_description].filter(Boolean).join("\n");
    const udi_dis = extractUdiDis(text2);
    const models = extractModels(text2);
    const catalogs = extractCatalogs(text2);
    const notLot = /* @__PURE__ */ new Set([...udi_dis, ...models, ...catalogs]);
    const lots = dedupe(extractLotsRaw(text2)).filter((l) => !notLot.has(l) && !udi_dis.some((u) => u.endsWith(l) && l.length >= 8));
    return { udi_dis, models, catalogs, lots };
  }

  // src/classification.js
  var VALID = /* @__PURE__ */ new Set(["Class I", "Class II", "Class III"]);
  function normalizeRecallClass(value) {
    const v = typeof value === "string" ? value.trim() : "";
    return VALID.has(v) ? v : null;
  }

  // src/match.js
  var MATCH_KEYS_IN_ORDER = match_rules_default.match_keys_in_order;
  var PRIORITY_BY_RECALL_CLASS = match_rules_default.priority_by_recall_class;
  var PRIORITY_REVIEW_NEEDED = "review_needed";
  var DEVICE_CLASS_NUMERAL_TO_LABEL = {
    "1": "Class I",
    "2": "Class II",
    "3": "Class III"
  };
  function normalizeDeviceClass(recall) {
    const raw = recall?.openfda?.device_class;
    const value = Array.isArray(raw) ? raw[0] : raw;
    return DEVICE_CLASS_NUMERAL_TO_LABEL[value] ?? null;
  }
  function recallClassOf(recall) {
    return normalizeRecallClass(recall?.recall_classification);
  }
  function priorityForRecall(recall) {
    const label = recallClassOf(recall);
    return label && PRIORITY_BY_RECALL_CLASS[label] || PRIORITY_REVIEW_NEEDED;
  }
  function upper(s) {
    return typeof s === "string" ? s.toUpperCase().trim() : s;
  }
  function indexBy(items, keyFn) {
    const map = /* @__PURE__ */ new Map();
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
  function buildAssetIndex(assets) {
    return {
      byUdiDi: indexBy(assets, (a) => [a.udi_di].filter(Boolean)),
      byCatalogOrModel: indexBy(assets, (a) => [a.catalog, a.model].filter(Boolean)),
      byProductCodeAndFirm: indexBy(assets, (a) => [
        a.product_code && a.manufacturer ? `${a.product_code}::${a.manufacturer}` : null
      ].filter(Boolean))
    };
  }
  function matchByKey(key, recall, extracted, index, recallFirm) {
    const found = [];
    const seenAssetIds = /* @__PURE__ */ new Set();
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
  function matchRecallToAssets(recall, index) {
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
  function buildWorkOrderDraft(recall, asset, key) {
    const reviewNeeded = key === "product_code_and_firm";
    const priority = priorityForRecall(recall);
    return {
      recall: {
        product_res_number: recall.product_res_number,
        recalling_firm: recall.recalling_firm,
        product_code: recall.product_code,
        reason_for_recall: recall.reason_for_recall ?? null,
        recall_class: recallClassOf(recall),
        device_class: normalizeDeviceClass(recall)
        // informational only; never lowers priority
      },
      asset: {
        asset_id: asset.asset_id,
        device_name: asset.device_name,
        location: asset.location,
        department: asset.department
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
      status: "draft_awaiting_approval"
    };
  }
  function matchRecallsToInventory(recalls, assets) {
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
  function describeMatch(extracted, asset, key) {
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

  // src/forge/storage.js
  var draftId = (recallId, assetId) => `${recallId}::${assetId}`;
  function createMemoryAdapter(seed = {}) {
    const data = new Map(Object.entries(seed));
    return {
      async get(key) {
        return data.has(key) ? structuredClone(data.get(key)) : void 0;
      },
      async set(key, value) {
        data.set(key, structuredClone(value));
      },
      async delete(key) {
        data.delete(key);
      },
      async listByPrefix(prefix) {
        return [...data.entries()].filter(([k]) => k.startsWith(prefix)).map(([, v]) => structuredClone(v));
      },
      _dump: () => Object.fromEntries(data)
    };
  }
  var pad = (n) => String(n).padStart(6, "0");
  function createStore(adapter, { now = () => (/* @__PURE__ */ new Date()).toISOString() } = {}) {
    return {
      async getInventory() {
        return await adapter.get("inventory") ?? [];
      },
      async setInventory(assets) {
        await adapter.set("inventory", assets);
      },
      async getDraft(id) {
        return await adapter.get(`draft:${id}`) ?? null;
      },
      async listDrafts() {
        if (adapter.listByPrefix) return (await adapter.listByPrefix("draft:")).filter(Boolean);
        const ids = await adapter.get("draft_index") ?? [];
        const drafts = await Promise.all(ids.map((id) => adapter.get(`draft:${id}`)));
        return drafts.filter(Boolean);
      },
      /** Save a draft only if its id is new. Returns true when saved, false when it was a duplicate. */
      async saveDraftIfNew(draft) {
        const existing = await adapter.get(`draft:${draft.id}`);
        if (existing) return false;
        await adapter.set(`draft:${draft.id}`, draft);
        const ids = await adapter.get("draft_index") ?? [];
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
        const count = await adapter.get("audit_count") ?? 0;
        const entry = { seq: count + 1, at: now(), ...event };
        await adapter.set(`audit:${pad(count + 1)}`, entry);
        await adapter.set("audit_count", count + 1);
        return entry;
      },
      async listAudit({ limit } = {}) {
        const count = await adapter.get("audit_count") ?? 0;
        const from = limit ? Math.max(1, count - limit + 1) : 1;
        const events = [];
        for (let i = from; i <= count; i++) events.push(await adapter.get(`audit:${pad(i)}`));
        return events.filter(Boolean);
      },
      async getPollState() {
        return await adapter.get("poll_state") ?? null;
      },
      async setPollState(state) {
        await adapter.set("poll_state", state);
      },
      async getDemoBatchState() {
        return await adapter.get("demo_batch_state") ?? null;
      },
      async setDemoBatchState(state) {
        await adapter.set("demo_batch_state", state);
      }
    };
  }

  // src/forge/trigger.js
  function createFixtureFetcher(recalls) {
    return async () => recalls;
  }
  function enrichDraft(draft, recall, asset, extracted, createdAt) {
    return {
      ...draft,
      id: draftId(draft.recall.product_res_number, draft.asset.asset_id),
      created_at: createdAt,
      recall: { ...draft.recall, reason_for_recall: recall.reason_for_recall ?? null },
      asset: { ...draft.asset, manufacturer: asset.manufacturer, model: asset.model, catalog: asset.catalog, udi_di: asset.udi_di },
      extracted,
      matched_on: describeMatch(extracted, asset, draft.key)
    };
  }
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
      await store.saveDraftIfNew(draft) ? created++ : duplicates++;
    }
    return { perRecall, created, duplicates };
  }
  async function runBundledDemoBatch({ store, snapshot, seedInventory, now = () => (/* @__PURE__ */ new Date()).toISOString() }) {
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
      jira_issues_created: 0
    };
    await store.setDemoBatchState(metrics);
    await store.appendAudit({ type: "demo_batch", ...metrics });
    return metrics;
  }
  async function runScheduledPoll({ store, fetchRecalls, seedInventory, now = () => (/* @__PURE__ */ new Date()).toISOString() }) {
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
      jira_issues_created: 0
      // by construction: this handler cannot create Jira issues
    };
    await store.setPollState(metrics);
    await store.appendAudit({ type: "poll", ...metrics });
    return metrics;
  }

  // src/forge/jira.js
  var SafetyGateError = class extends Error {
    constructor(gate, message) {
      super(message);
      this.name = "SafetyGateError";
      this.gate = gate;
      this.code = "SAFETY_BLOCKED";
    }
  };
  var OPENFDA_DISCLAIMER = "Source: openFDA device recall data. Do not rely on openFDA to make decisions regarding medical care. Match results are a work-order draft for a biomedical engineer to verify against the physical device and the manufacturer's notice.";
  var JIRA_PRIORITY = { review_needed: "Highest", "P1-same-day": "Highest", "P2-7-days": "High", "P3-30-days": "Medium" };
  var text = (t, marks) => ({ type: "text", text: String(t), ...marks ? { marks } : {} });
  var para = (...nodes) => ({ type: "paragraph", content: nodes.length ? nodes : [text(" ")] });
  var heading = (t) => ({ type: "heading", attrs: { level: 3 }, content: [text(t)] });
  var bullets = (items) => ({
    type: "bulletList",
    content: items.map((i) => ({ type: "listItem", content: [para(text(i))] }))
  });
  var idList = (arr) => arr?.length ? arr.slice(0, 12).join(", ") + (arr.length > 12 ? ` (+${arr.length - 12} more)` : "") : "none";
  var escalationLabel = (id) => `rr-draft-${String(id).replace(/[^A-Za-z0-9_-]/g, "-")}`;
  function buildJiraPayload(draft, { approverName, approverAccountId = null, projectKey, issueType = "Task", approvedAt }) {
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
          `Reason for recall: ${draft.recall.reason_for_recall ?? "not stated"}`
        ]),
        heading("Matched hospital asset"),
        bullets([
          `Asset ID: ${draft.asset.asset_id}  (${draft.asset.device_name})`,
          `Location: ${draft.asset.location}  |  Department: ${draft.asset.department}`,
          `Match key: ${draft.key}${draft.review_needed ? " (WEAK: product code + firm only, identity manually verified by approver)" : ""}`,
          `Matched on: ${(draft.matched_on ?? []).map((m) => `${m.field}=${m.value}`).join("; ") || "n/a"}`
        ]),
        heading("Identifiers extracted from the recall text"),
        bullets([`UDI-DI: ${idList(ex.udi_dis)}`, `Model: ${idList(ex.models)}`, `Catalog: ${idList(ex.catalogs)}`, `Lot: ${idList(ex.lots)}`]),
        heading("Approval"),
        para(text(`Approved by ${approverName}${approverAccountId ? ` (Atlassian account ${approverAccountId})` : ""} at ${approvedAt}.`)),
        para(text(OPENFDA_DISCLAIMER, [{ type: "em" }]))
      ]
    };
    return {
      fields: {
        project: { key: projectKey },
        issuetype: { name: issueType },
        summary: `[${priority}] FDA recall ${draft.recall.product_res_number}: ${draft.asset.device_name} ${draft.asset.asset_id} (${draft.recall.recalling_firm})`.slice(0, 250),
        priority: { name: JIRA_PRIORITY[priority] ?? "Highest" },
        labels,
        description
      }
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
      message
    });
    throw new SafetyGateError(gate, message);
  }
  async function escalateDraftToJira({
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
    now = () => (/* @__PURE__ */ new Date()).toISOString()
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
    const key = projectKey ?? await transport.getDefaultProjectKey?.();
    if (!key) throw new Error("No Jira project key configured or discoverable.");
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
    const findExisting = async () => transport.findIssueByLabel ? transport.findIssueByLabel(label) : null;
    let issue;
    try {
      issue = await findExisting() ?? await transport.createIssue(payload);
    } catch (e) {
      const found = await findExisting().catch(() => null);
      if (found) {
        issue = found;
      } else {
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
      jira_issue_key: issue?.key ?? null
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
      jira_issue_key: issue?.key ?? null
    });
    return { ok: true, issue, payload, draft: updated };
  }
  async function rejectDraft({ draft, approverName, approverAccountId = null, approverTypedName = null, requireAccountId = false, reason, store }) {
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
      rejection_reason: reason?.trim?.() || "no reason given"
    });
    await store.appendAudit({
      type: "rejected",
      draft_id: draft.id,
      recall_id: draft.recall.product_res_number,
      asset_id: draft.asset.asset_id,
      approver: approverName.trim(),
      approver_account_id: approverAccountId,
      reason: reason?.trim?.() || "no reason given"
    });
    return { ok: true, draft: updated };
  }

  // src/forge/rovo.js
  var KEY_ORDER = match_rules_default.match_keys_in_order;
  var PRIORITY_RANK = { review_needed: 1, "P1-same-day": 1, "P2-7-days": 2, "P3-30-days": 3 };
  var KEY_WHY = {
    udi_di_exact: "A UDI-DI printed in the recall text is identical to the asset's UDI-DI. Strongest identity signal.",
    catalog_or_model_exact: "A model or catalog number in the recall text is identical to the asset's model or catalog number. No UDI-DI matched.",
    product_code_and_firm: "Only the FDA product code and the recalling firm match. This is a weak signal: the asset may be a different product from the same manufacturer."
  };
  function checklistFor(draft) {
    const items = [
      "Locate the asset physically (see location and department) and read the label on the device.",
      "Compare the label's UDI / model / lot / serial with the identifiers listed in this explanation and in the manufacturer's recall notice.",
      "Read the firm's recommended action in the FDA recall record and the manufacturer notice.",
      "Decide, under your facility's recall procedure, whether the unit is affected and what to do with it. RecallRouter never quarantines, retires or closes a device for you.",
      "Record the outcome in the Jira ticket and tell the department lead."
    ];
    if (draft.review_needed) {
      items.unshift("MANDATORY: confirm by hand that this physical device is the recalled product before approving (weak product-code + firm match).");
    }
    return items;
  }
  function explainDraft(draft) {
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
      priority_rule: { priority: draft.priority, rule: label ? `FDA recall ${label} -> ${match_rules_default.priority_by_recall_class[label]}` : "FDA recall classification unavailable: review_needed (a person must confirm the class on FDA before setting urgency)", from: "rules/match_rules.json#priority_by_recall_class" },
      manual_identity_review_required: draft.review_needed === true,
      human_hold: match_rules_default.human_hold,
      rules_status: match_rules_default.status,
      recommended_checklist: checklistFor(draft),
      asset: draft.asset,
      recalling_firm: draft.recall.recalling_firm,
      reason_for_recall: draft.recall.reason_for_recall,
      disclaimer: OPENFDA_DISCLAIMER
    };
  }
  async function listPendingDrafts({ priorityFilter } = {}, { store }) {
    const filter = priorityFilter ? String(priorityFilter).toUpperCase().split("-")[0] : null;
    const pending = (await store.listDrafts()).filter((d) => d.status === "draft_awaiting_approval").filter((d) => !filter || (d.priority ?? "").toUpperCase().startsWith(filter)).sort((a, b) => (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9) || a.id.localeCompare(b.id));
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
        department: d.asset.department
      })),
      note: "These are drafts awaiting a named biomedical engineer. None has been escalated to Jira."
    };
  }
  async function checkAssetRecallStatus({ assetId, udiDi } = {}, { store }) {
    const drafts = await store.listDrafts();
    const inventory = await store.getInventory();
    const asset = inventory.find((a) => assetId && a.asset_id === assetId) ?? inventory.find((a) => udiDi && a.udi_di && a.udi_di.toUpperCase() === String(udiDi).toUpperCase());
    const id = asset?.asset_id ?? assetId;
    const matches = drafts.filter((d) => d.asset.asset_id === id || udiDi && d.asset.udi_di && d.asset.udi_di.toUpperCase() === String(udiDi).toUpperCase());
    return {
      asset_known: Boolean(asset),
      asset_id: id ?? null,
      recall_matches: matches.map((d) => ({ draft_id: d.id, recall_id: d.recall.product_res_number, priority: d.priority, match_key: d.key, status: d.status, jira_issue_key: d.jira_issue_key ?? null })),
      summary: matches.length ? `${matches.length} stored recall match(es) for this asset.` : asset ? "No stored recall match for this asset in the last polls. This is not a clearance: matching only covers recalls polled so far." : "Asset not found in the stored inventory."
    };
  }

  // src/forge/resolver.js
  var emptyTransport = (msg) => ({
    getDefaultProjectKey: async () => {
      throw new Error(msg);
    },
    createIssue: async () => {
      throw new Error(msg);
    }
  });
  function createResolverHandlers({ store, transport, fetchRecalls, seedInventory, loadDemoSnapshot, projectKey, now, requireAccountId = false }) {
    const blocked = (e) => ({ ok: false, blocked: true, gate: e.gate, message: e.message });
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
            pending_unprioritised: pending.filter((d) => !d.priority || d.priority === "review_needed").length,
            // recall class unknown: needs a human
            matched_assets: new Set(drafts.map((d) => d.asset.asset_id)).size,
            escalated: drafts.filter((d) => d.status === "escalated_to_jira").length,
            blocked_unsafe_escalations: audit.filter((e) => e.type === "safety_block").length,
            rules_status: match_rules_default.status,
            rules_banner: match_rules_default.status === "pending_signoff" ? "Matching and priority rules are engineering defaults pending clinical sign-off. Treat results as drafts." : `Rules signed by ${match_rules_default.signed_by} on ${match_rules_default.signed_on}. Priority follows the FDA recall classification, not device class. Work orders stay drafts until a named engineer approves.`
          },
          drafts,
          audit: audit.slice(-50),
          poll_state: await store.getPollState(),
          demo_batch_state: await store.getDemoBatchState()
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
            now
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
        const draft = (scenario === "unverified_product_code" ? weak : pending[0]) ?? {
          id: "SAFETY-TEST::SYNTHETIC",
          status: "draft_awaiting_approval",
          key: scenario === "unverified_product_code" ? "product_code_and_firm" : "udi_di_exact",
          review_needed: scenario === "unverified_product_code",
          priority: "P1-same-day",
          recall: { product_res_number: "SAFETY-TEST", recalling_firm: "n/a", product_code: "n/a" },
          asset: { asset_id: "SYNTHETIC", device_name: "n/a", location: "n/a", department: "n/a" }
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
            now
          });
          return { ok: false, blocked: false, message: "UNEXPECTED: escalation was not blocked." };
        } catch (e) {
          if (e instanceof SafetyGateError) return { ...blocked(e), scenario, draft_id: draft.id };
          throw e;
        }
      }
    };
  }

  // rules/match_rules.json
  var match_rules_default2 = {
    status: "signed",
    signed_by: "Dr Ahmed Zayed (clinical lead)",
    signed_on: "2026-12-09",
    decision: "Priority follows the FDA recall classification (21 CFR 7.3(m)), taken from the openFDA enforcement record, not the device risk class (openfda.device_class). If the recall classification is missing, the draft is marked review_needed and is never given a lower tier.",
    note: "Matching and priority rules for routing FDA device recalls to a hospital asset inventory.",
    match_keys_in_order: ["udi_di_exact", "catalog_or_model_exact", "product_code_and_firm"],
    udi_di_regex: "\\b\\(?01\\)?\\s?(\\d{14})\\b|UDI[- /]?DI[^0-9A-Z]{0,6}([0-9A-Z]{8,14})",
    priority_by_recall_class: { "Class I": "P1-same-day", "Class II": "P2-7-days", "Class III": "P3-30-days" },
    product_code_only_match: "review_needed (never auto-route)",
    human_hold: "Work orders are drafts until a named biomed engineer approves."
  };
  return __toCommonJS(demo_entry_exports);
})();
