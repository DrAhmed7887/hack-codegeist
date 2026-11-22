#!/usr/bin/env node
// scripts/fetch_recalls.mjs
//
// Pulls a seeded random sample of openFDA device recalls initiated between
// 2025-01-01 and 2026-11-01 and caches them (committed) to data/recalls_200.json.
//
// Sampling approach: query the endpoint once to learn the total result count,
// then draw N unique random skip offsets (seeded PRNG, reproducible) in
// [0, total-1] and fetch each record individually (limit=1&skip=offset).
// This gives an unbiased-by-offset random sample rather than the first N
// records returned by the API's default ordering.
//
// Usage: node scripts/fetch_recalls.mjs
// Env overrides (optional): RECALLROUTER_SEED, RECALLROUTER_N

import { writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const SEED = Number(process.env.RECALLROUTER_SEED ?? 7);
const N = Number(process.env.RECALLROUTER_N ?? 200);
const DATE_FROM = "2025-01-01";
const DATE_TO = "2026-11-01";
const BASE_URL = "https://api.fda.gov/device/recall.json";
const OUT_PATH = fileURLToPath(new URL("../data/recalls_200.json", import.meta.url));

// Mulberry32 seeded PRNG for reproducible sampling.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildSearchParam() {
  return `event_date_initiated:[${DATE_FROM}+TO+${DATE_TO}]`;
}

async function fetchJson(url, { retries = 3, backoffMs = 500 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, backoffMs * 2 ** attempt));
      }
    }
  }
  throw lastErr;
}

async function getTotal() {
  const url = `${BASE_URL}?search=${buildSearchParam()}&limit=1&skip=0`;
  const json = await fetchJson(url);
  return json.meta.results.total;
}

function pickUniqueOffsets(rand, total, n) {
  const offsets = new Set();
  // total is known to be well above n for our date window; guard anyway.
  const max = Math.max(total - 1, 0);
  while (offsets.size < Math.min(n, total)) {
    offsets.add(Math.floor(rand() * (max + 1)));
  }
  return [...offsets].sort((a, b) => a - b);
}

async function fetchOneAtOffset(offset) {
  const url = `${BASE_URL}?search=${buildSearchParam()}&limit=1&skip=${offset}`;
  const json = await fetchJson(url);
  return json.results?.[0] ?? null;
}

async function main() {
  console.log(`[fetch_recalls] seed=${SEED} n=${N} window=${DATE_FROM}..${DATE_TO}`);
  const total = await getTotal();
  console.log(`[fetch_recalls] total matching recalls in window: ${total}`);

  const rand = mulberry32(SEED);
  const offsets = pickUniqueOffsets(rand, total, N);
  console.log(`[fetch_recalls] drew ${offsets.length} unique skip offsets`);

  const results = [];
  const CONCURRENCY = 8;
  let idx = 0;
  async function worker() {
    while (idx < offsets.length) {
      const myIdx = idx++;
      const offset = offsets[myIdx];
      const record = await fetchOneAtOffset(offset);
      if (record) results.push(record);
      if ((myIdx + 1) % 25 === 0 || myIdx === offsets.length - 1) {
        console.log(`[fetch_recalls] fetched ${myIdx + 1}/${offsets.length}`);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  // Stable order: sort by product_res_number for reproducible diffs.
  results.sort((a, b) => (a.product_res_number > b.product_res_number ? 1 : -1));

  const out = {
    meta: {
      source: "https://api.fda.gov/device/recall.json",
      disclaimer:
        "openFDA device recall data; public domain US government data. Do not rely on this for medical decisions.",
      terms: "https://open.fda.gov/terms/",
      license: "https://open.fda.gov/license/",
      search_window: { event_date_initiated_from: DATE_FROM, event_date_initiated_to: DATE_TO },
      total_available: total,
      sample_size: results.length,
      seed: SEED,
      sampling_method:
        "mulberry32 seeded PRNG drew unique random skip offsets in [0,total-1]; one record fetched per offset (limit=1&skip=offset)",
      generated_at: new Date().toISOString(),
    },
    results,
  };

  await mkdir(dirname(OUT_PATH), { recursive: true });
  await writeFile(OUT_PATH, JSON.stringify(out, null, 2) + "\n", "utf8");
  console.log(`[fetch_recalls] wrote ${results.length} recalls to ${OUT_PATH}`);
}

main().catch((err) => {
  console.error("[fetch_recalls] FAILED:", err);
  process.exitCode = 1;
});
