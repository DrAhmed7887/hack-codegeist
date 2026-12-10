// src/extract.js
//
// Pure extraction of device identifiers (UDI-DI, model numbers, catalog
// numbers, lot numbers) from free-text openFDA recall fields
// (code_info, product_description).
//
// No fs/network access here: this module runs inside a Forge function and in
// the logged-out browser demo (web/demo.html) from the same source.
//
// Layering (documented so a reviewer can audit each pattern):
//   1. rules/match_rules.json#udi_di_regex is the PRIMARY UDI-DI rule and is
//      read verbatim (the rules file is never edited by code).
//   2. Engineering patterns layered on top handle real openFDA formats the
//      primary rule cannot: label lists ("UDI-DI/GTIN: a, b, c"), "UID/DI"
//      (an FDA typo seen in the wild), GTIN labels, version-prefixed lists,
//      bracketed "[MODEL;GTIN]" pairs, "REF/UDI-DI/Lot" slash tables, HIBC.
//   3. Non-ID filtering (NONE / N/A / UNKNOWN, words with no digit) and a
//      leak guard (a UDI-DI, model or catalog token is never a lot).
// Model/catalog/lot patterns are engineering additions: match_rules.json does
// not define them.

import matchRules from "../rules/match_rules.json" with { type: "json" };

// --- 1. Primary rule (verbatim from rules/match_rules.json) -----------------
const UDI_DI_REGEX = new RegExp(matchRules.udi_di_regex, "gi");

// --- shared helpers ---------------------------------------------------------
const NON_ID = /^(?:NONE|N\/A|NA|NULL|UNKNOWN|TBD|NOT|ALL|AND)$/i;
const HAS_DIGIT = /\d/;
const TRAIL_PUNCT = /[.\-\/,;:]+$/;

function dedupe(arr) {
  return [...new Set(arr.filter(Boolean))];
}

function clean(token) {
  return token.replace(TRAIL_PUNCT, "").toUpperCase();
}

/** A UDI-DI value must carry a real run of digits (GTIN/EAN/DI), not a word. */
function isUdiLike(value) {
  return /\d{8}/.test(value) && !NON_ID.test(value);
}

function isModelLike(value) {
  return value.length >= 2 && HAS_DIGIT.test(value) && !NON_ID.test(value);
}

// --- 2. UDI-DI --------------------------------------------------------------
// Labels, longest first. "UID/DI" is an FDA typo observed in Z-1411-2025.
const UDI_LABEL = /\b(?:UDI[-\/ ]?DI\/GTIN|UDI[-\/ ]?DI|UID\/DI|UDI|GTIN)\b/gi;
// Words that end a UDI list segment.
const UDI_SEGMENT_STOP = /\b(?:Serial|Lots?|System|Software|Expir\w*|Model|Catalog|REF|PN|Part)\b|;|\n[ \t]*\n/i;
// 8-14 char alnum token containing a run of 8 digits: GTIN-14, EAN-13 or an
// alphanumeric DI such as "A7630006392701".
// Tokens glued to '/', '$' or '+' are HIBC secondary data (dates, lots), not DIs.
const UDI_TOKEN = /(?<![A-Z0-9\/$+])(?=[A-Z0-9]*\d{8})[A-Z0-9]{8,14}(?![A-Z0-9\/$])/gi;
// HIBC primary data string, e.g. "+B962CRX1200" (LIC + product + unit of use).
const HIBC = /(?<![A-Z0-9])\+[A-Z][A-Z0-9]{3}[A-Z0-9]{3,18}(?![A-Z0-9])/g;
// "[MODEL;GTIN]" bracketed pairs (Hologic format).
const BRACKET_PAIR = /\[\s*([A-Z0-9][A-Z0-9.\-\/]{2,30})\s*;\s*(\d{14})\s*\]/gi;
// "REF/UDI-DI/Lot:" header followed by "REF/DI/lot, lot, ..." rows (J&J format).
const SLASH_HEADER = /REF\s*\/\s*UDI[-\s]?DI\s*\/\s*Lot/i;
const SLASH_ROW = /(?:^|[\n;])\s*([A-Z0-9][A-Z0-9.\-]{3,24})\/(\d{12,14})\/([^;]*)/gi;

function labelSegments(text) {
  const labels = [...text.matchAll(UDI_LABEL)];
  const segments = [];
  for (let i = 0; i < labels.length; i++) {
    const start = labels[i].index + labels[i][0].length;
    let end = i + 1 < labels.length ? labels[i + 1].index : text.length;
    const rest = text.slice(start, end);
    const stop = rest.search(UDI_SEGMENT_STOP);
    if (stop >= 0) end = start + stop;
    segments.push(text.slice(start, end));
  }
  return segments;
}

function parseSlashRows(text) {
  const out = { udis: [], catalogs: [], lots: [] };
  if (!SLASH_HEADER.test(text)) return out;
  for (const m of text.matchAll(SLASH_ROW)) {
    out.catalogs.push(clean(m[1]));
    out.udis.push(m[2]);
    for (const tok of m[3].split(/[,\s]+/)) {
      const t = clean(tok);
      if (t && HAS_DIGIT.test(t) && /^[A-Z0-9][A-Z0-9\-]{1,24}$/.test(t)) out.lots.push(t);
    }
  }
  return out;
}

function extractUdiDis(text) {
  if (!text) return [];
  const out = [];

  // (1) primary rule, verbatim
  const re = new RegExp(UDI_DI_REGEX.source, UDI_DI_REGEX.flags);
  for (const m of text.matchAll(re)) {
    const value = (m[1] || m[2] || "").toUpperCase();
    if (value && isUdiLike(value)) out.push(value);
  }
  // (2) layered patterns
  for (const seg of labelSegments(text)) {
    for (const m of seg.matchAll(UDI_TOKEN)) out.push(m[0].toUpperCase());
  }
  for (const m of text.matchAll(HIBC)) out.push(m[0].toUpperCase());
  for (const m of text.matchAll(BRACKET_PAIR)) out.push(m[2]);
  out.push(...parseSlashRows(text).udis);

  return dedupe(out);
}

// --- 3. Model ---------------------------------------------------------------
// Labels seen in the wild: "Model Number:", "Model No.", "Model/Catalog
// Number:", "Model/Item Number (Kit):", "Model Numbers:", "Software Model
// Number", "Model No - X", duplicated labels, a bare "REF" between label and
// value, and "(1)" / "1." index markers before the value. A value is only
// accepted if it contains a digit, so prose ("models available", "Model No.;")
// can never be captured as a model.
const MODEL_REGEX = /\b(?:Model(?:\/(?:Catalog|Item)\s*Number)?s?\s*(?:No\.?s?|Numbers?\.?)?\s*){1,2}(?:\([^)]*\)\s*)?(?:REF\s*)?[:#,\-]?\s*(?:(?:\(\d{1,2}\)|\d{1,2}\.)\s*){0,2}([A-Z0-9][A-Z0-9/.\-]{1,24})\b/gi;

// Continuation of a value list: ", (2) X", ", X" or " (12) X".
const LIST_NEXT = /(?:\s*,\s*(?:\(\d{1,2}\)\s*)?|\s+\(\d{1,2}\)\s*)([A-Z0-9][A-Z0-9\/.\-]{1,24})(?![A-Z0-9])/iy;
// A bare token alone on the next line ("Model No UTSL72AA\nUTSL72AB").
const LINE_NEXT = /[ \t]*\n[ \t]*([A-Z0-9][A-Z0-9\/\-]{1,24})[ \t]*(?=\n|$)/iy;

/** Starting right after a match, consume a comma/index/newline list of values. */
function consumeList(text, pos, accept) {
  const values = [];
  for (;;) {
    let m;
    LIST_NEXT.lastIndex = pos;
    if ((m = LIST_NEXT.exec(text))) {
      const v = clean(m[1]);
      if (!accept(v)) break;
      values.push(v);
      pos = LIST_NEXT.lastIndex;
      continue;
    }
    LINE_NEXT.lastIndex = pos;
    if ((m = LINE_NEXT.exec(text))) {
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

function collect(text, regex, accept) {
  const out = [];
  const re = new RegExp(regex.source, regex.flags);
  for (const m of text.matchAll(re)) {
    const first = clean(m[1] ?? "");
    if (!accept(first)) continue;
    out.push(first);
    out.push(...consumeList(text, m.index + m[0].length, accept));
  }
  return out;
}

function extractModels(text) {
  if (!text) return [];
  const out = collect(text, MODEL_REGEX, isModelLike);
  for (const m of text.matchAll(BRACKET_PAIR)) out.push(clean(m[1]));
  return dedupe(out);
}

// --- 4. Catalog / REF / part / item / SKU ------------------------------------
// "REF" and "Item Number" may be followed by the value with no colon
// ("Item Number REF EICA88720R", "REF: MMT-1885, MMT-1886"). Values need a
// digit, so "Part Numbers of the BeneView..." captures nothing.
const CATALOG_REGEX = /\b(?:Catalog\s*(?:No\.?|Number)|Item\s*(?:No\.?|Number)|REF\b|Part\s*(?:Numbers?|No\.?)|PN\b|SKU\b)(?:\s*REF\b)?\s*[:#]?\s*(?:\(\d{1,2}\)\s*)?([A-Z0-9][A-Z0-9\/.\-]{1,24})/gi;
// Manufacturer "Product Code 1717021" (digits only, to avoid the 3-letter FDA code).
const PRODUCT_CODE_NUM = /\bProduct\s*Code\s*[:#]?\s*(\d{5,12})\b/gi;
// "5921-018-135 GTIN 07613154599257": a catalog token directly before a GTIN/UDI label.
const TOKEN_BEFORE_LABEL = /(?<![A-Z0-9\-])([A-Z0-9][A-Z0-9\-\/]{3,24})[ \t]+(?:GTIN|UDI(?:[-\/ ]?DI)?)\s*[:#]?\s*\d{14}/gi;
// Tabular Medline block: a code alone on a line, UDI-DI on the next line.
const LINE_BEFORE_UDI = /(?:^|\n)[ \t]*([A-Z0-9][A-Z0-9\-\/.]{3,24})[ \t]*\n[ \t]*UDI[-\s]?DI\b/gi;

function extractCatalogs(text) {
  if (!text) return [];
  const out = collect(text, CATALOG_REGEX, isModelLike);
  for (const re of [PRODUCT_CODE_NUM, TOKEN_BEFORE_LABEL, LINE_BEFORE_UDI]) {
    for (const m of text.matchAll(new RegExp(re.source, re.flags))) {
      const v = clean(m[1]);
      if (isModelLike(v) && /[A-Z]{0,}\d/.test(v)) out.push(v);
    }
  }
  out.push(...parseSlashRows(text).catalogs);
  return dedupe(out);
}

// --- 5. Lot -------------------------------------------------------------------
// "Lot Code:", "Lot No.:", "Lot Number 351729", "Lots 939241\n88241", "Lots
// produced from 01SEP2016 to 01MAR2023:\n\nS0823STY, ...". The chunk after the
// label (up to a blank line, ';', or the next label word) is read as a strict
// run of lot tokens starting right after the label: the first token must carry a
// digit ("Lots shipped from ..." and "Lot/Serial Number: All Lots" yield nothing),
// and the run stops at the first token that is not a lot.
const LOT_LABEL = /\bLots?(?:\s+(?:Code|No\.?|Numbers?))?(?:\s+produced\s+from\s+\S+\s+to\s+\S+)?\s*[:#]?\s*/gi;
const LOT_CHUNK_STOP = /\n[ \t]*\n|;|\b(?:Expir\w*|Exp|Serial|GTIN|UDI\w*|Model|Catalog|REF|Part|PN|System|Software|Versions?)\b/i;
const LOT_TOKEN = /^[A-Z0-9][A-Z0-9\-]{1,24}$/;
const LOT_LEAD = /^(?:Lots?|Code|No\.?|Numbers?):?$/i;
const LOT_SKIP = /^(?:and|&)$/i;

function extractLotsRaw(text) {
  const out = [];
  for (const m of text.matchAll(LOT_LABEL)) {
    const start = m.index + m[0].length;
    let rest = text.slice(start);
    // Skip whitespace (incl. blank lines) between a ":"-terminated label and its list.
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
  out.push(...parseSlashRows(text).lots);
  return out;
}

/**
 * Extract identifiers from a recall's free-text fields.
 * @param {{code_info?: string, product_description?: string}} recall
 * @returns {{udi_dis: string[], models: string[], catalogs: string[], lots: string[]}}
 */
export function extractIdentifiers(recall) {
  const text = [recall?.code_info, recall?.product_description].filter(Boolean).join("\n");

  const udi_dis = extractUdiDis(text);
  const models = extractModels(text);
  const catalogs = extractCatalogs(text);

  // Leak guard: a UDI-DI, model or catalog token is never a lot number.
  const notLot = new Set([...udi_dis, ...models, ...catalogs]);
  const lots = dedupe(extractLotsRaw(text)).filter((l) => !notLot.has(l) && !udi_dis.some((u) => u.endsWith(l) && l.length >= 8));

  return { udi_dis, models, catalogs, lots };
}

export const _internal = {
  UDI_DI_REGEX,
  MODEL_REGEX,
  CATALOG_REGEX,
  LOT_LABEL,
  extractUdiDis,
  extractModels,
  extractCatalogs,
  extractLots: (text) => dedupe(extractLotsRaw(text)),
};
