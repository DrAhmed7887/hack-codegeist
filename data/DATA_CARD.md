# Data Card — RecallRouter

## 1. `data/recalls_200.json`

**What it is:** A seeded random sample of 200 openFDA device recall records.

**Source:** [openFDA Device Recall API](https://api.fda.gov/device/recall.json),
a public-domain US government dataset. See `meta.disclaimer`, `meta.terms`,
`meta.license` inside the file itself (also reproduced here):

> Do not rely on openFDA to make decisions regarding medical care. While we
> make every effort to ensure that data is accurate, you should assume all
> results are unvalidated.

- Terms: https://open.fda.gov/terms/
- License: https://open.fda.gov/license/

**Query window:** `event_date_initiated` between `2025-01-01` and
`2026-11-01`. As of generation time this window matched **5,096** total
records (`meta.total_available`).

**Sampling method (`scripts/fetch_recalls.mjs`):**
1. Query the endpoint once to get the total match count for the window.
2. Seed a `mulberry32` PRNG with `seed=7`.
3. Draw 200 unique random integer offsets in `[0, total-1]`.
4. Fetch one record per offset (`limit=1&skip=<offset>`), 8 requests
   concurrently.
5. Sort the 200 results by `product_res_number` for stable, reviewable
   diffs, and write them with a `meta` block recording the seed, window,
   total available, and generation timestamp.

This draws a sample spread across the whole result set rather than just the
first page the API would return by default.

**Regeneration:** `npm run fetch:recalls` (requires network access to
`api.fda.gov`). Re-running with the same seed and the same underlying
openFDA dataset reproduces the same 200 offsets; the actual records
returned can change if openFDA's underlying data changes.

## 2. `data/inventory.json` + `data/planted.json`

**What it is:** A synthetic 500-asset hospital device inventory, used to
exercise the matcher. **No PHI. No real hospital data.** Assets are either
"planted" (derived from real recalled products) or "filler" (plausible
synthetic devices).

**Fields per asset:** `asset_id`, `device_name`, `manufacturer`, `model`,
`catalog`, `udi_di`, `product_code`, `location`, `department`, `planted`
(boolean).

**Generation (`scripts/make_inventory.mjs`, seed `20261122`):**

- **Planted assets (40 of 500):** For each of a seeded-shuffled subset of
  `data/recalls_200.json`, the script runs the *same* `extractIdentifiers()`
  function from `src/extract.js` that the matcher later runs, and builds an
  asset carrying whatever identifier(s) that recall actually yields (a real
  UDI-DI, model, catalog number, and/or product code pulled from the
  recall's own `code_info`/`product_description` text). This guarantees every
  planted asset is matchable by the same extraction logic used at match
  time — there is no separate "idealized" identifier that the extractor
  wouldn't actually find in production. Using the shared extractor also
  means the planted set's `intended_key` distribution (which of
  `udi_di_exact` / `catalog_or_model_exact` / `product_code_and_firm` each
  planted asset is expected to be found by) reflects what's really there in
  the openFDA text, not an assumption about it.
  - `device_name` is derived from the first line of the recall's
    `product_description`.
  - `manufacturer` is the recall's `recalling_firm` verbatim.
  - `location`/`department` are assigned from a fixed list using the seeded
    PRNG (not tied to the recall).
  - Recorded as gold truth in `data/planted.json`, one row per planted
    asset: `asset_id`, `recall_id`, `intended_key`, and the identifier
    values used.
- **Filler assets (460 of 500):** Built from a fixed list of ~30 plausible
  device archetypes (e.g. "Infusion Pump" / Baxter, "Patient Monitor" /
  Philips), each tagged with a real FDA device-classification product code
  for that device category. The `model`, `catalog`, and `udi_di` values
  attached to filler assets are **synthetic** (seeded-PRNG-generated,
  `MDL-######` / `CAT-######` / 14-digit numeric), not real GTINs — they
  exist only so the inventory has plausible non-matching identifiers to
  test against false-positive rates.
- All 500 assets (planted + filler) are shuffled together with the seeded
  PRNG before writing, so planted assets are not clustered at the start of
  the file.

**Regeneration:** `npm run make:inventory` (pure, no network; reads
`data/recalls_200.json`, writes `data/inventory.json` and
`data/planted.json`). Deterministic given the same `recalls_200.json` and
seed.

## 3. Disclaimers

- openFDA recall data is public domain US government data and, per
  openFDA's own terms, must not be relied on for medical decisions.
- The synthetic inventory does not represent any real hospital, patient, or
  biomedical engineering department. It is a test fixture.
- `rules/match_rules.json` (matching keys, priority mapping, UDI-DI regex)
  is signed by the clinical lead (priority follows the FDA recall class) and is not
  edited by this data generation code.
