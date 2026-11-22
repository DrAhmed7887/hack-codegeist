import { describe, it, expect } from "vitest";
import { extractIdentifiers } from "../src/extract.js";

describe("extractIdentifiers", () => {
  it("extracts a GS1 (01) UDI-DI and a colon-labeled model number", () => {
    const recall = {
      code_info: "Lot Code: Model Number: A70107006\nUDI-DI: (01) 00885914035504",
    };
    const result = extractIdentifiers(recall);
    expect(result.udi_dis).toContain("00885914035504");
    expect(result.models).toContain("A70107006");
  });

  it("extracts a UDI-DI label alnum code (second regex alternative)", () => {
    const recall = { code_info: "PN: FLX-056-40; UDI-DI: 07640172344002; Serial No. FXX.0015." };
    const result = extractIdentifiers(recall);
    expect(result.udi_dis).toContain("07640172344002");
    expect(result.catalogs).toContain("FLX-056-40");
  });

  it("extracts Model/Catalog Number combined label", () => {
    const recall = { code_info: "Model/Catalog Number: TJF-Q190V; UDI: 04953170405563" };
    const result = extractIdentifiers(recall);
    expect(result.models).toContain("TJF-Q190V");
  });

  it("extracts catalog number from a REF: label", () => {
    const recall = { code_info: "REF: 10300012; UDI-DI: 5050474755093; Lot: UA32232" };
    const result = extractIdentifiers(recall);
    expect(result.catalogs).toContain("10300012");
  });

  it("extracts lot numbers from a comma-separated list", () => {
    const recall = { code_info: "UDI/DI 00085412046327, Lot numbers: R25B24055" };
    const result = extractIdentifiers(recall);
    expect(result.lots).toContain("R25B24055");
  });

  it("does not emit a bare label word as a model value (NUMBER/NO/REF false-positive regression)", () => {
    const recall = {
      code_info:
        "Medtronic CareLink SmartSync Device Manager, Model Number 24967A with the following software components: Software Model Number D00U005;",
    };
    const result = extractIdentifiers(recall);
    expect(result.models).not.toContain("NUMBER");
    expect(result.models).not.toContain("NO");
    expect(result.models).toContain("24967A");
    expect(result.models).toContain("D00U005");
  });

  it("does not emit REF as a model value when REF sits between label and value with no separator", () => {
    const recall = {
      product_description: "Model/Catalog Number REF M08474; Oscillation Lung Expansion Therapy",
    };
    const result = extractIdentifiers(recall);
    expect(result.models).not.toContain("REF");
    expect(result.models).toContain("M08474");
  });

  it("strips a small parenthetical/numeric index marker before the value without eating digits off the value", () => {
    const recall = { code_info: "Model Number (REF): (1) 782117;" };
    const result = extractIdentifiers(recall);
    expect(result.models).toContain("782117");
    // Regression guard: the index-marker skip must not consume leading
    // digits of the real value (it previously turned "722003" into "03").
    expect(result.models).not.toContain("03");
  });

  it("does not treat N/A as a model value", () => {
    const recall = { code_info: "Model Number: N/A" };
    const result = extractIdentifiers(recall);
    expect(result.models).toEqual([]);
  });

  it("returns empty arrays for text with no identifiers", () => {
    const recall = { code_info: "N/A", product_description: "No identifiers here." };
    const result = extractIdentifiers(recall);
    expect(result).toEqual({ udi_dis: [], models: [], catalogs: [], lots: [] });
  });

  it("handles missing fields gracefully", () => {
    const result = extractIdentifiers({});
    expect(result).toEqual({ udi_dis: [], models: [], catalogs: [], lots: [] });
  });

  it("dedupes repeated identifiers", () => {
    const recall = {
      code_info: "UDI-DI: 00885914035504; UDI-DI: 00885914035504",
    };
    const result = extractIdentifiers(recall);
    expect(result.udi_dis).toEqual(["00885914035504"]);
  });
});
