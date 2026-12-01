// Bundled by scripts/build_demo_data.mjs into web/demo_core.js (classic script, no modules)
// so web/demo.html works from file:// with the SAME extraction/matching/escalation code as Forge.
export { extractIdentifiers } from "../src/extract.js";
export { matchRecallToAssets, matchRecallsToInventory, buildAssetIndex, buildWorkOrderDraft, describeMatch } from "../src/match.js";
export { createMemoryAdapter, createStore } from "../src/forge/storage.js";
export { runScheduledPoll, createFixtureFetcher, enrichDraft } from "../src/forge/trigger.js";
export { createResolverHandlers } from "../src/forge/resolver.js";
export { OPENFDA_DISCLAIMER } from "../src/forge/jira.js";
export { listPendingDrafts, checkAssetRecallStatus } from "../src/forge/rovo.js";
export { default as matchRules } from "../rules/match_rules.json";
