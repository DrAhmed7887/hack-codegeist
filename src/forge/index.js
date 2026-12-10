// src/forge/index.js
//
// Forge entrypoint (Node 22). Forge packages are imported lazily so this file
// can be imported in plain Node/Vitest without them. Exports match manifest.yml:
//   pollRecalls, resolverHandler, explainRecallMatchAction,
//   listPendingDraftsAction, checkAssetRecallStatusAction

import { createStore, createForgeAdapter } from "./storage.js";
import { createForgeJiraTransport } from "./jira.js";
import { runScheduledPoll, createOpenFdaFetcher } from "./trigger.js";
import { createResolverHandlers } from "./resolver.js";
import { resolverClass } from "./interop.js";
import { explainRecallMatch, listPendingDrafts, checkAssetRecallStatus } from "./rovo.js";

async function runtime() {
  const store = createStore(await createForgeAdapter());
  return { store, transport: createForgeJiraTransport(), fetchRecalls: createOpenFdaFetcher(), seedInventory: loadSeedInventory, loadDemoSnapshot };
}

// Demo inventory (synthetic, seeded) loaded on first poll when KVS is empty.
async function loadSeedInventory() {
  const mod = await import("../../data/inventory.json", { with: { type: "json" } });
  return mod.default.assets;
}

// Bundled snapshot of real openFDA recalls (+ cached FDA recall classes) for the
// "Load demo batch" button: static JSON imports so the Forge bundler includes them.
async function loadDemoSnapshot() {
  const [recallsFile, classFile] = await Promise.all([
    import("../../data/recalls_200.json", { with: { type: "json" } }),
    import("../../data/recall_classifications.json", { with: { type: "json" } }),
  ]);
  return { recallsFile: recallsFile.default, classFile: classFile.default };
}

/** scheduledTrigger: poll openFDA, match, save drafts. Never creates Jira issues. */
export async function pollRecalls() {
  const { store, fetchRecalls, seedInventory } = await runtime();
  return runScheduledPoll({ store, fetchRecalls, seedInventory });
}

/** jira:globalPage resolver. Uses @forge/resolver when present, else the same call protocol directly. */
export async function resolverHandler(req, backendContext) {
  const deps = await runtime();
  const handlers = createResolverHandlers({ ...deps, requireAccountId: true });
  try {
    const Resolver = resolverClass(await import("@forge/resolver"));
    const resolver = new Resolver();
    for (const [name, fn] of Object.entries(handlers)) resolver.define(name, ({ payload, context }) => fn({ payload, context }));
    return resolver.getDefinitions()(req, backendContext);
  } catch (e) {
    if (e?.code !== "ERR_MODULE_NOT_FOUND" && e?.code !== "MODULE_NOT_FOUND") throw e;
    const fn = handlers[req?.call?.functionKey];
    if (!fn) throw new Error(`Unknown resolver function: ${req?.call?.functionKey}`);
    return fn({ payload: req.call.payload, context: req.context });
  }
}

// rovo:action handlers receive the declared inputs as top-level fields.
export async function explainRecallMatchAction(payload) {
  const { store } = await runtime();
  return explainRecallMatch({ recallId: payload.recallId, assetId: payload.assetId }, { store });
}
export async function listPendingDraftsAction(payload) {
  const { store } = await runtime();
  return listPendingDrafts({ priorityFilter: payload?.priorityFilter }, { store });
}
export async function checkAssetRecallStatusAction(payload) {
  const { store } = await runtime();
  return checkAssetRecallStatus({ assetId: payload?.assetId, udiDi: payload?.udiDi }, { store });
}
