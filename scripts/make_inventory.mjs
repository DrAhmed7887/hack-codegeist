#!/usr/bin/env node
// scripts/make_inventory.mjs
//
// Generates a seeded synthetic 500-asset hospital inventory
// (data/inventory.json). 40 assets are "planted": derived from real
// recalled products in data/recalls_200.json so the matcher has gold
// cases to find (recorded as gold truth in data/planted.json). The
// remaining 460 assets are plausible non-recalled devices built from
// openFDA device/classification product codes, with synthetic
// identifiers. No real hospital data; no PHI.
//
// Usage: node scripts/make_inventory.mjs

import { writeFile, mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { extractIdentifiers } from "../src/extract.js";

const SEED = Number(process.env.RECALLROUTER_INV_SEED ?? 20261122);
const TOTAL_ASSETS = Number(process.env.RECALLROUTER_INV_SIZE ?? 500);
const PLANTED_COUNT = Number(process.env.RECALLROUTER_PLANTED_COUNT ?? 40);

const RECALLS_PATH = fileURLToPath(new URL("../data/recalls_200.json", import.meta.url));
const INVENTORY_OUT = fileURLToPath(new URL("../data/inventory.json", import.meta.url));
const PLANTED_OUT = fileURLToPath(new URL("../data/planted.json", import.meta.url));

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

function shuffle(rand, arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function pick(rand, arr) {
  return arr[Math.floor(rand() * arr.length)];
}

function pad(n, width) {
  return String(n).padStart(width, "0");
}

const LOCATIONS = [
  "Main OR 1", "Main OR 2", "Main OR 3", "ICU-A", "ICU-B", "ICU-C",
  "ED Bay 1", "ED Bay 2", "ED Bay 3", "Radiology Suite 1", "Radiology Suite 2",
  "Cath Lab 1", "Cath Lab 2", "Endoscopy Suite", "Sterile Processing",
  "Med/Surg 3W", "Med/Surg 4E", "Pediatrics Ward", "NICU", "Oncology Infusion",
  "Dialysis Unit", "Pharmacy Satellite", "Central Supply", "PACU",
  "Labor & Delivery", "Biomed Storage", "Ambulatory Clinic A",
];

const DEPARTMENTS = [
  "Surgery", "Critical Care", "Emergency Medicine", "Radiology", "Cardiology",
  "Gastroenterology", "Sterile Processing", "Medical/Surgical", "Pediatrics",
  "Neonatology", "Oncology", "Nephrology", "Pharmacy", "Materials Management",
  "Anesthesia", "Obstetrics", "Clinical Engineering", "Ambulatory Care",
];

// Plausible non-recalled device archetypes with real-ish openFDA product
// codes (3-letter FDA product classification codes). These are generic
// device categories, not tied to any specific recalled product, used only
// to synthesize filler inventory. Product codes are real FDA codes but the
// device/model/catalog/UDI values attached to them here are synthetic.
const FILLER_DEVICE_TEMPLATES = [
  { device_name: "Infusion Pump", manufacturer: "Baxter Healthcare Corporation", product_code: "FRN" },
  { device_name: "Patient Monitor", manufacturer: "Philips Healthcare", product_code: "MHX" },
  { device_name: "Ventilator", manufacturer: "Medtronic", product_code: "CBK" },
  { device_name: "Syringe Pump", manufacturer: "B. Braun Medical Inc.", product_code: "MEA" },
  { device_name: "Defibrillator", manufacturer: "ZOLL Medical Corporation", product_code: "MKJ" },
  { device_name: "Pulse Oximeter", manufacturer: "Masimo Corporation", product_code: "DQA" },
  { device_name: "Electrosurgical Unit", manufacturer: "Medtronic", product_code: "GEI" },
  { device_name: "Sequential Compression Device", manufacturer: "Stryker Corporation", product_code: "KCY" },
  { device_name: "Enteral Feeding Pump", manufacturer: "Cardinal Health", product_code: "FRN" },
  { device_name: "Ultrasound System", manufacturer: "GE Healthcare", product_code: "LLZ" },
  { device_name: "Dialysis Machine", manufacturer: "Fresenius Medical Care", product_code: "FKX" },
  { device_name: "Anesthesia Workstation", manufacturer: "Draeger Medical", product_code: "BSZ" },
  { device_name: "Surgical Stapler", manufacturer: "Johnson & Johnson Surgical", product_code: "LZP" },
  { device_name: "Bone Drill", manufacturer: "Stryker Corporation", product_code: "HWC" },
  { device_name: "Blood Glucose Meter", manufacturer: "Abbott Diabetes Care", product_code: "NBW" },
  { device_name: "Insulin Pump", manufacturer: "Medtronic MiniMed, Inc.", product_code: "QFG" },
  { device_name: "Continuous Glucose Monitor", manufacturer: "Dexcom, Inc.", product_code: "QBJ" },
  { device_name: "Endoscope", manufacturer: "Olympus Corporation", product_code: "FDT" },
  { device_name: "Hematology Analyzer", manufacturer: "Beckman Coulter, Inc.", product_code: "JJE" },
  { device_name: "Blood Gas Analyzer", manufacturer: "Instrumentation Laboratory", product_code: "CHL" },
  { device_name: "Tourniquet Cuff", manufacturer: "ASP Global, LLC.", product_code: "KCY" },
  { device_name: "Orthopedic Implant Set", manufacturer: "Tyber Medical", product_code: "HRS" },
  { device_name: "Catheter Ablation System", manufacturer: "CardioFocus, Inc.", product_code: "OAE" },
  { device_name: "Mammography System", manufacturer: "Hologic, Inc", product_code: "MUE" },
  { device_name: "Hip Implant", manufacturer: "Encore Medical, LP", product_code: "JWH" },
  { device_name: "Knee Implant", manufacturer: "Stryker GmbH", product_code: "KTT" },
  { device_name: "Wound Dressing Kit", manufacturer: "Medline Industries, LP", product_code: "OJU" },
  { device_name: "Surgical Lot Kit", manufacturer: "Integra LifeSciences Corp", product_code: "HBF" },
  { device_name: "Blood Collection System", manufacturer: "Inpeco S.A.", product_code: "CEM" },
  { device_name: "COVID-19 Test Kit", manufacturer: "GET TESTED INTERNATIONAL", product_code: "LMG" },
];

function makeSyntheticUdiDi(rand) {
  // 14-digit numeric, GS1-like, synthetic (not a real GTIN).
  let digits = "00";
  for (let i = 0; i < 12; i++) digits += Math.floor(rand() * 10);
  return digits;
}

function makeSyntheticCatalog(rand, prefix) {
  const n = Math.floor(rand() * 900000) + 100000;
  return `${prefix}${n}`;
}

function makeFillerAsset(rand, idx) {
  const template = pick(rand, FILLER_DEVICE_TEMPLATES);
  const assetId = `AST-${pad(idx, 5)}`;
  const model = makeSyntheticCatalog(rand, "MDL-");
  const catalog = makeSyntheticCatalog(rand, "CAT-");
  return {
    asset_id: assetId,
    device_name: template.device_name,
    manufacturer: template.manufacturer,
    model,
    catalog,
    udi_di: makeSyntheticUdiDi(rand),
    product_code: template.product_code,
    location: pick(rand, LOCATIONS),
    department: pick(rand, DEPARTMENTS),
    planted: false,
  };
}

/**
 * Derive one planted asset from a real recall record using the SAME
 * extractor the matcher will run (src/extract.js), so planted assets are
 * guaranteed to carry an identifier the matcher can actually find.
 * Returns null if the recall has no usable identifier to plant.
 */
function makePlantedAsset(rand, idx, recall) {
  const extracted = extractIdentifiers(recall);
  const assetId = `AST-${pad(idx, 5)}`;
  const deviceNameGuess =
    (recall.product_description || "").split(/\n/)[0]?.slice(0, 80) ||
    recall.product_description?.slice(0, 80) ||
    "Unknown Device";

  const udiDi = extracted.udi_dis[0] ?? null;
  const catalog = extracted.catalogs[0] ?? null;
  const model = extracted.models[0] ?? (catalog ? null : extracted.catalogs[0] ?? null);

  // Determine which match key this planted asset is intended to exercise,
  // preferring the strongest available signal (mirrors match_keys_in_order).
  let intendedKey;
  if (udiDi) intendedKey = "udi_di_exact";
  else if (model || catalog) intendedKey = "catalog_or_model_exact";
  else intendedKey = "product_code_and_firm";

  return {
    asset: {
      asset_id: assetId,
      device_name: deviceNameGuess,
      manufacturer: recall.recalling_firm,
      model: model ?? null,
      catalog: catalog ?? null,
      udi_di: udiDi,
      product_code: recall.product_code ?? null,
      location: pick(rand, LOCATIONS),
      department: pick(rand, DEPARTMENTS),
      planted: true,
    },
    gold: {
      asset_id: assetId,
      recall_id: recall.product_res_number,
      intended_key: intendedKey,
      udi_di: udiDi,
      model,
      catalog,
      product_code: recall.product_code ?? null,
      manufacturer: recall.recalling_firm,
    },
  };
}

async function main() {
  console.log(`[make_inventory] seed=${SEED} total=${TOTAL_ASSETS} planted=${PLANTED_COUNT}`);

  const recallsFile = JSON.parse(await readFile(RECALLS_PATH, "utf8"));
  const recalls = recallsFile.results;

  const rand = mulberry32(SEED);

  // Prefer recalls that yield at least one extractable identifier, so
  // planted assets are matchable (mirrors how a real recall would route).
  // Order is shuffled with the seeded PRNG, then we greedily pick usable
  // candidates in that order for determinism.
  const shuffledRecalls = shuffle(rand, recalls);
  const plantedPairs = [];
  for (const recall of shuffledRecalls) {
    if (plantedPairs.length >= PLANTED_COUNT) break;
    const idx = plantedPairs.length + 1;
    const { asset, gold } = makePlantedAsset(rand, idx, recall);
    // Require at least one of udi_di/model/catalog/product_code so the
    // asset is plantable at all.
    if (asset.udi_di || asset.model || asset.catalog || asset.product_code) {
      plantedPairs.push({ asset, gold });
    }
  }

  if (plantedPairs.length < PLANTED_COUNT) {
    console.warn(
      `[make_inventory] WARNING: only found ${plantedPairs.length}/${PLANTED_COUNT} plantable recalls`
    );
  }

  // Re-number planted assets 1..N in final order for stable asset_ids.
  const plantedAssets = plantedPairs.map(({ asset }, i) => ({
    ...asset,
    asset_id: `AST-${pad(i + 1, 5)}`,
  }));
  const plantedGold = plantedPairs.map(({ gold }, i) => ({
    ...gold,
    asset_id: `AST-${pad(i + 1, 5)}`,
  }));

  const fillerCount = TOTAL_ASSETS - plantedAssets.length;
  const fillerAssets = [];
  for (let i = 0; i < fillerCount; i++) {
    const assetId = `AST-${pad(plantedAssets.length + i + 1, 5)}`;
    fillerAssets.push({ ...makeFillerAsset(rand, plantedAssets.length + i + 1), asset_id: assetId });
  }

  const allAssets = shuffle(rand, [...plantedAssets, ...fillerAssets]);

  const inventoryOut = {
    meta: {
      seed: SEED,
      total_assets: allAssets.length,
      planted_count: plantedAssets.length,
      filler_count: fillerAssets.length,
      source:
        "Synthetic hospital asset inventory. Planted assets derived from real recalled product identifiers in data/recalls_200.json (openFDA). Filler assets are plausible synthetic devices using real FDA product classification codes but synthetic identifiers. No PHI, no real hospital data.",
      generated_at: new Date().toISOString(),
      fields: [
        "asset_id", "device_name", "manufacturer", "model", "catalog",
        "udi_di", "product_code", "location", "department", "planted",
      ],
    },
    assets: allAssets,
  };

  const plantedOut = {
    meta: {
      seed: SEED,
      planted_count: plantedGold.length,
      description:
        "Gold truth: planted assets derived from data/recalls_200.json, with the match key each is intended to exercise (udi_di_exact / catalog_or_model_exact / product_code_and_firm).",
      generated_at: new Date().toISOString(),
    },
    planted: plantedGold,
  };

  await mkdir(dirname(INVENTORY_OUT), { recursive: true });
  await writeFile(INVENTORY_OUT, JSON.stringify(inventoryOut, null, 2) + "\n", "utf8");
  await writeFile(PLANTED_OUT, JSON.stringify(plantedOut, null, 2) + "\n", "utf8");

  console.log(`[make_inventory] wrote ${allAssets.length} assets to ${INVENTORY_OUT}`);
  console.log(`[make_inventory] wrote ${plantedGold.length} planted gold rows to ${PLANTED_OUT}`);
}

main().catch((err) => {
  console.error("[make_inventory] FAILED:", err);
  process.exitCode = 1;
});
