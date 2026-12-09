#!/usr/bin/env node
// scripts/fetch_classifications.mjs
//
// Looks up the FDA recall classification (Class I/II/III) of every cached
// recall in data/recalls_200.json and research/sample30_seed42.json from the
// openFDA enforcement endpoint, joined on recall_number == product_res_number,
// and caches the result (committed) in data/recall_classifications.json.
// Recalls without an enforcement record are listed as null, never guessed.
//
// Usage: node scripts/fetch_classifications.mjs   (public API, no key)

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { buildEnforcementUrl, classificationMap } from "../src/classification.js";

const p = (rel) => fileURLToPath(new URL(rel, import.meta.url));
const load = async (rel) => JSON.parse(await readFile(p(rel), "utf8"));

const [recalls200, sample30] = await Promise.all([load("../data/recalls_200.json"), load("../research/sample30_seed42.json")]);
const numbers = [...new Set([...recalls200.results, ...sample30].map((r) => r.product_res_number))].sort();

const enforcement = [];
for (let i = 0; i < numbers.length; i += 50) {
  const url = buildEnforcementUrl(numbers.slice(i, i + 50));
  let body = null;
  for (let attempt = 0; attempt < 4 && !body; attempt++) {
    const res = await fetch(url);
    if (res.status === 404) { body = { results: [] }; break; }
    if (res.ok) body = await res.json();
    else await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
  }
  if (!body) throw new Error(`enforcement lookup failed for batch starting ${numbers[i]}`);
  enforcement.push(...(body.results ?? []));
}

const map = classificationMap(enforcement);
const classifications = Object.fromEntries(numbers.map((n) => [n, map.get(n) ?? null]));
const out = {
  meta: {
    source: "https://api.fda.gov/device/enforcement.json",
    join: "recall.product_res_number === enforcement.recall_number",
    note: "Recall class (21 CFR 7.3(m)). null = no enforcement record (unclassified or not found): priority becomes review_needed.",
    generated_at: new Date().toISOString(),
    total: numbers.length,
    classified: [...map.keys()].filter((k) => numbers.includes(k)).length,
  },
  classifications,
};
await writeFile(p("../data/recall_classifications.json"), JSON.stringify(out, null, 2) + "\n", "utf8");
console.log(`[fetch_classifications] ${out.meta.classified}/${out.meta.total} classified`);
