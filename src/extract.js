// src/extract.js
//
// Pure extraction of device identifiers (UDI-DI, model numbers, catalog
// numbers, lot numbers) from free-text openFDA recall fields
// (code_info, product_description).
//
// No fs/network access here: this module must run inside a Forge function.
//
// The UDI-DI regex comes verbatim from rules/match_rules.json
// (udi_di_regex), per the binding steering rule that the matching/priority
// rules file is never edited by code. Model/catalog/lot regexes are
// engineering additions (match_rules.json does not define them) based on
// patterns observed in research/SAMPLE30.md and data/recalls_200.json
// free-text code_info fields (e.g. "Model Number:", "REF:", "Catalog
// Number:", "Lot Numbers:").

import matchRules from "../rules/match_rules.json" with { type: "json" };

// --- UDI-DI -----------------------------------------------------------
// Verbatim from rules/match_rules.json#udi_di_regex. Two alternatives:
//   1. GS1 AI (01) followed by a 14-digit GTIN/DI, e.g. "(01) 00885914035504"
//   2. "UDI-DI"/"UDI DI"/"UDI/DI" label followed by an 8-14 char alnum code
const UDI_DI_REGEX = new RegExp(matchRules.udi_di_regex, "gi");

// --- Model number -------------------------------------------------------
// Labels seen in the wild: "Model Number:", "Model No.", "Model/Catalog
// Number:", "Model/Item Number (Kit):", "Model Numbers:", "Software Model
// Number", "Model No - X" (dash separator), duplicated labels ("Model No.
// Model No. X"), a bare "REF" tag between label and value ("Model/Catalog
// Number REF M08474"), and small parenthetical/numeric index markers
// before the value ("Model Numbers (REF): (1) 782117", "Model number
// (REF): 1. 781342"). The label alternation always consumes a real label
// word (never leaves a bare "Number"/"No"/"REF" token to be mis-captured
// as the value itself). The 1-2 digit index-marker skip requires an
// explicit "(n)" or "n." boundary so it can't eat digits off the front of
// the real value.
const MODEL_REGEX = /\b(?:Model(?:\/(?:Catalog|Item)\s*Number)?s?\s*(?:No\.?s?|Numbers?\.?)?\s*){1,2}(?:\([^)]*\)\s*)?(?:REF\s*)?[:#,\-]?\s*(?:(?:\(\d{1,2}\)|\d{1,2}\.)\s*){0,2}([A-Z0-9][A-Z0-9/.\-]{1,24})\b/gi;

// --- Catalog / REF / part number ----------------------------------------
// Labels seen: "Catalog Number:", "REF:", "REF/UDI-DI:", "Part Number:",
// "PN:", "Part Numbers of ..." (no colon directly before code, excluded).
const CATALOG_REGEX = /\b(?:Catalog\s*(?:No\.?|Number)|REF|Part\s*Number|PN)\s*[:#]\s*([A-Z0-9][A-Z0-9/.\-]{1,24})/gi;

// --- Lot number -----------------------------------------------------------
// Labels seen: "Lot Code:", "Lot No.:", "Lot Number(s):", "Lot:", "Lots",
// "Kit Lot Numbers:". We capture the run of comma/space separated tokens
// following the label up to the next sentence-ish boundary (.;|\n) and then
// split it into individual lot tokens.
const LOT_LABEL_REGEX = /\bLot(?:s)?\s*(?:Code|No\.?|Numbers?)?\s*[:#]\s*([^\n;]+?)(?=(?:\.\s|\n|;|$))/gi;
const LOT_TOKEN_SPLIT_REGEX = /[,\s]+/;
const LOT_TOKEN_VALID_REGEX = /^[A-Z0-9][A-Z0-9\-]{1,24}$/i;

function dedupe(arr) {
  return [...new Set(arr.filter(Boolean))];
}

function extractUdiDis(text) {
  if (!text) return [];
  const out = [];
  let m;
  const re = new RegExp(UDI_DI_REGEX.source, UDI_DI_REGEX.flags);
  while ((m = re.exec(text)) !== null) {
    const value = m[1] || m[2];
    if (value) out.push(value.toUpperCase());
  }
  return dedupe(out);
}

function extractModels(text) {
  if (!text) return [];
  const out = [];
  let m;
  const re = new RegExp(MODEL_REGEX.source, MODEL_REGEX.flags);
  while ((m = re.exec(text)) !== null) {
    const value = m[1];
    if (value && !/^(N\/A|NA|None)$/i.test(value)) out.push(value.toUpperCase());
  }
  return dedupe(out);
}

function extractCatalogs(text) {
  if (!text) return [];
  const out = [];
  let m;
  const re = new RegExp(CATALOG_REGEX.source, CATALOG_REGEX.flags);
  while ((m = re.exec(text)) !== null) {
    const value = m[1];
    if (value && !/^(N\/A|NA|None)$/i.test(value)) out.push(value.toUpperCase());
  }
  return dedupe(out);
}

function extractLots(text) {
  if (!text) return [];
  const out = [];
  let m;
  const re = new RegExp(LOT_LABEL_REGEX.source, LOT_LABEL_REGEX.flags);
  while ((m = re.exec(text)) !== null) {
    const chunk = m[1];
    if (!chunk) continue;
    for (const token of chunk.split(LOT_TOKEN_SPLIT_REGEX)) {
      const cleaned = token.replace(/^[,;]+|[,;]+$/g, "");
      if (!cleaned) continue;
      if (/^(All|Lots?|Code|Numbers?|No\.?|and|produced|from|to|Up|Date)$/i.test(cleaned)) continue;
      if (LOT_TOKEN_VALID_REGEX.test(cleaned) && /\d/.test(cleaned)) {
        out.push(cleaned.toUpperCase());
      }
    }
  }
  return dedupe(out);
}

/**
 * Extract identifiers from a recall's free-text fields.
 * @param {{code_info?: string, product_description?: string}} recall
 * @returns {{udi_dis: string[], models: string[], catalogs: string[], lots: string[]}}
 */
export function extractIdentifiers(recall) {
  const text = [recall?.code_info, recall?.product_description].filter(Boolean).join("\n");

  return {
    udi_dis: extractUdiDis(text),
    models: extractModels(text),
    catalogs: extractCatalogs(text),
    lots: extractLots(text),
  };
}

export const _internal = {
  UDI_DI_REGEX,
  MODEL_REGEX,
  CATALOG_REGEX,
  LOT_LABEL_REGEX,
  extractUdiDis,
  extractModels,
  extractCatalogs,
  extractLots,
};
