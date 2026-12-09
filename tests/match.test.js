import { describe, it, expect } from "vitest";
import { buildAssetIndex, matchRecallToAssets, buildWorkOrderDraft, matchRecallsToInventory } from "../src/match.js";

function makeAsset(overrides) {
  return {
    asset_id: "AST-00001",
    device_name: "Test Device",
    manufacturer: "Acme Medical",
    model: null,
    catalog: null,
    udi_di: null,
    product_code: null,
    location: "ICU-A",
    department: "Critical Care",
    ...overrides,
  };
}

function makeRecall(overrides) {
  return {
    product_res_number: "Z-0001-2026",
    recalling_firm: "Acme Medical",
    product_code: "ABC",
    code_info: "",
    product_description: "",
    reason_for_recall: "Test reason",
    openfda: { device_class: ["2"] },
    ...overrides,
  };
}

describe("matchRecallToAssets", () => {
  it("matches on udi_di_exact when the recall's UDI-DI is present verbatim in an asset", () => {
    const assets = [
      makeAsset({ asset_id: "AST-A", udi_di: "00885914035504" }),
      makeAsset({ asset_id: "AST-B", udi_di: "99999999999999" }),
    ];
    const index = buildAssetIndex(assets);
    const recall = makeRecall({ code_info: "UDI-DI: (01) 00885914035504" });

    const result = matchRecallToAssets(recall, index);

    expect(result.key_used).toBe("udi_di_exact");
    expect(result.hits.map((h) => h.asset.asset_id)).toEqual(["AST-A"]);
  });

  it("falls back to catalog_or_model_exact when no UDI-DI match exists", () => {
    const assets = [
      makeAsset({ asset_id: "AST-A", model: "TJF-Q190V" }),
      makeAsset({ asset_id: "AST-B", catalog: "OTHER-123" }),
    ];
    const index = buildAssetIndex(assets);
    const recall = makeRecall({ code_info: "Model/Catalog Number: TJF-Q190V" });

    const result = matchRecallToAssets(recall, index);

    expect(result.key_used).toBe("catalog_or_model_exact");
    expect(result.hits.map((h) => h.asset.asset_id)).toEqual(["AST-A"]);
  });

  it("falls back to product_code_and_firm when neither UDI-DI nor model/catalog match", () => {
    const assets = [
      makeAsset({ asset_id: "AST-A", product_code: "ABC", manufacturer: "Acme Medical" }),
      makeAsset({ asset_id: "AST-B", product_code: "XYZ", manufacturer: "Other Firm" }),
    ];
    const index = buildAssetIndex(assets);
    const recall = makeRecall({ product_code: "ABC", recalling_firm: "Acme Medical", code_info: "No identifiers." });

    const result = matchRecallToAssets(recall, index);

    expect(result.key_used).toBe("product_code_and_firm");
    expect(result.hits.map((h) => h.asset.asset_id)).toEqual(["AST-A"]);
  });

  it("stops at the first matching key and does not cascade to weaker keys", () => {
    // Asset A matches by UDI-DI; asset B would also match by product_code+firm.
    // Only the udi_di_exact hit should be returned.
    const assets = [
      makeAsset({ asset_id: "AST-A", udi_di: "00885914035504", product_code: "ABC", manufacturer: "Acme Medical" }),
      makeAsset({ asset_id: "AST-B", product_code: "ABC", manufacturer: "Acme Medical" }),
    ];
    const index = buildAssetIndex(assets);
    const recall = makeRecall({
      product_code: "ABC",
      recalling_firm: "Acme Medical",
      code_info: "UDI-DI: (01) 00885914035504",
    });

    const result = matchRecallToAssets(recall, index);

    expect(result.key_used).toBe("udi_di_exact");
    expect(result.hits.map((h) => h.asset.asset_id)).toEqual(["AST-A"]);
  });

  it("returns no hits and key_used=null when nothing matches", () => {
    const assets = [makeAsset({ asset_id: "AST-A", product_code: "ZZZ", manufacturer: "Nobody" })];
    const index = buildAssetIndex(assets);
    const recall = makeRecall({ product_code: "ABC", recalling_firm: "Acme Medical", code_info: "none" });

    const result = matchRecallToAssets(recall, index);

    expect(result.key_used).toBeNull();
    expect(result.hits).toEqual([]);
  });
});

describe("buildWorkOrderDraft — product_code-only must never auto-route", () => {
  it("marks product_code_and_firm matches as review_needed=true and auto_routed=false", () => {
    const recall = makeRecall({ openfda: { device_class: ["1"] } });
    const asset = makeAsset({ asset_id: "AST-A", product_code: "ABC", manufacturer: "Acme Medical" });

    const draft = buildWorkOrderDraft(recall, asset, "product_code_and_firm");

    expect(draft.review_needed).toBe(true);
    expect(draft.auto_routed).toBe(false);
    expect(draft.status).toBe("draft_awaiting_approval");
  });

  it("marks udi_di_exact matches as auto_routed=true and review_needed=false", () => {
    const recall = makeRecall({ openfda: { device_class: ["2"] } });
    const asset = makeAsset({ asset_id: "AST-A", udi_di: "00885914035504" });

    const draft = buildWorkOrderDraft(recall, asset, "udi_di_exact");

    expect(draft.review_needed).toBe(false);
    expect(draft.auto_routed).toBe(true);
    expect(draft.status).toBe("draft_awaiting_approval");
  });

  it("marks catalog_or_model_exact matches as auto_routed=true and review_needed=false", () => {
    const recall = makeRecall({ openfda: { device_class: ["3"] } });
    const asset = makeAsset({ asset_id: "AST-A", model: "TJF-Q190V" });

    const draft = buildWorkOrderDraft(recall, asset, "catalog_or_model_exact");

    expect(draft.review_needed).toBe(false);
    expect(draft.auto_routed).toBe(true);
  });

  it("every draft is always status=draft_awaiting_approval regardless of key (human_hold)", () => {
    const recall = makeRecall({});
    const asset = makeAsset({ asset_id: "AST-A" });
    for (const key of ["udi_di_exact", "catalog_or_model_exact", "product_code_and_firm"]) {
      const draft = buildWorkOrderDraft(recall, asset, key);
      expect(draft.status).toBe("draft_awaiting_approval");
    }
  });

  it("end-to-end: a recall only matchable by product_code_and_firm never produces an auto_routed draft", () => {
    const assets = [makeAsset({ asset_id: "AST-A", product_code: "ABC", manufacturer: "Acme Medical" })];
    const recalls = [makeRecall({ product_code: "ABC", recalling_firm: "Acme Medical", code_info: "no ids" })];

    const { drafts } = matchRecallsToInventory(recalls, assets);

    expect(drafts.length).toBe(1);
    expect(drafts[0].key).toBe("product_code_and_firm");
    expect(drafts[0].auto_routed).toBe(false);
    expect(drafts[0].review_needed).toBe(true);
  });
});

describe("priority_by_recall_class mapping (FDA RECALL class, not device class)", () => {
  const asset = makeAsset({ asset_id: "AST-A", udi_di: "00885914035504" });
  const draftFor = (overrides) =>
    buildWorkOrderDraft(makeRecall({ code_info: "UDI-DI: 00885914035504", ...overrides }), asset, "udi_di_exact");

  it.each([
    ["Class I", "P1-same-day"],
    ["Class II", "P2-7-days"],
    ["Class III", "P3-30-days"],
  ])("maps recall classification %s to %s", (cls, expectedPriority) => {
    const draft = draftFor({ recall_classification: cls });
    expect(draft.priority).toBe(expectedPriority);
    expect(draft.classification_review_needed).toBe(false);
    expect(draft.recall.recall_class).toBe(cls);
  });

  it("a Class I recall of a device-class-3 device (pacemaker-like) is P1-same-day", () => {
    const draft = draftFor({ recall_classification: "Class I", openfda: { device_class: ["3"], device_name: "Pacemaker, implantable (synthetic)" } });
    expect(draft.priority).toBe("P1-same-day");
    expect(draft.recall.device_class).toBe("Class III"); // informational only
  });

  it("a Class III recall of a device-class-1 device is P3-30-days (device class never raises or lowers it)", () => {
    const draft = draftFor({ recall_classification: "Class III", openfda: { device_class: ["1"] } });
    expect(draft.priority).toBe("P3-30-days");
  });

  it.each([
    ["missing", {}],
    ["null", { recall_classification: null }],
    ["empty string", { recall_classification: "" }],
    ["unrecognised value", { recall_classification: "Not Yet Classified" }],
  ])("%s recall classification -> review_needed, never P3, whatever the device class", (_label, extra) => {
    for (const dc of ["1", "2", "3", "U"]) {
      const draft = draftFor({ ...extra, openfda: { device_class: [dc] } });
      expect(draft.priority).toBe("review_needed");
      expect(draft.priority).not.toBe("P3-30-days");
      expect(draft.classification_review_needed).toBe(true);
      expect(draft.status).toBe("draft_awaiting_approval");
    }
  });

  it("missing openfda block entirely is still review_needed", () => {
    const draft = draftFor({ recall_classification: undefined, openfda: {} });
    expect(draft.priority).toBe("review_needed");
  });
});

describe("matchRecallsToInventory", () => {
  it("produces one draft per (recall, matched asset) pair across multiple recalls", () => {
    const assets = [
      makeAsset({ asset_id: "AST-A", udi_di: "00885914035504" }),
      makeAsset({ asset_id: "AST-B", model: "MOD-1" }),
    ];
    const recalls = [
      makeRecall({ product_res_number: "Z-0001-2026", code_info: "UDI-DI: 00885914035504" }),
      makeRecall({ product_res_number: "Z-0002-2026", code_info: "Model Number: MOD-1" }),
    ];

    const { drafts } = matchRecallsToInventory(recalls, assets);

    expect(drafts.length).toBe(2);
    expect(drafts.map((d) => d.recall.product_res_number).sort()).toEqual(["Z-0001-2026", "Z-0002-2026"]);
  });
});
