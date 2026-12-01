import { describe, it, expect } from "vitest";
import { extractIdentifiers } from "../src/extract.js";

describe("extractIdentifiers — core & UDI-DI formats", () => {
  it("extracts a GS1 (01) UDI-DI and a colon-labeled model number", () => {
    const recall = {
      code_info: "Lot Code: Model Number: A70107006\nUDI-DI: (01) 00885914035504",
    };
    const result = extractIdentifiers(recall);
    expect(result.udi_dis).toContain("00885914035504");
    expect(result.models).toContain("A70107006");
  });

  it("extracts GS1 (01) UDI-DI preceded by space/label (Box/Pouch UDI)", () => {
    const recall = {
      code_info:
        "Box UDI (01)00842071149628(17)280601(10)250711-237, Pouch UDI:  (01)00842071149505(17)280601",
    };
    const result = extractIdentifiers(recall);
    expect(result.udi_dis).toEqual(["00842071149628", "00842071149505"]);
  });

  it("extracts plain UDI: label and PN: catalog", () => {
    const recall = { code_info: "PN: FLX-056-40; UDI: 07640172344002: Serial No. FXX.0015." };
    const result = extractIdentifiers(recall);
    expect(result.udi_dis).toContain("07640172344002");
    expect(result.catalogs).toContain("FLX-056-40");
  });

  it("extracts slash-separated plain UDI list", () => {
    const recall = {
      code_info: "Model/Catalog Number: TJF-Q190V; UDI: 04953170405563 / 04953170452024; Serial Numbers: 12345",
    };
    const result = extractIdentifiers(recall);
    expect(result.udi_dis).toEqual(["04953170405563", "04953170452024"]);
    expect(result.models).toContain("TJF-Q190V");
  });

  it("extracts GTIN space- and colon-labeled identifiers", () => {
    const recall = {
      code_info:
        "5921-018-135 GTIN 07613154599257 5921-018-235 GTIN 07613154599295. Catalog Number: 50796150. GTIN: 04546540389954.",
    };
    const result = extractIdentifiers(recall);
    expect(result.udi_dis).toEqual([
      "07613154599257",
      "07613154599295",
      "04546540389954",
    ]);
    expect(result.catalogs).toContain("50796150");
    expect(result.catalogs).not.toContain("50796150.");
  });

  it("extracts FDA typo UID/DI identifier", () => {
    const recall = {
      code_info: "UID/DI 00887761974401, All serial numbers manufactured until 11/14/2024.",
    };
    const result = extractIdentifiers(recall);
    expect(result.udi_dis).toEqual(["00887761974401"]);
  });

  it("extracts comma-separated UDI-DI/GTIN list including alphanumeric DIs", () => {
    const recall = {
      code_info: "UDI-DI/GTIN: A7630006392701, 00763000521554, 00763000639273, A7630006392301",
    };
    const result = extractIdentifiers(recall);
    expect(result.udi_dis).toEqual([
      "A7630006392701",
      "00763000521554",
      "00763000639273",
      "A7630006392301",
    ]);
  });

  it("extracts version-prefixed UDI-DI list", () => {
    const recall = {
      code_info: "UDI-DI: V4 - 00840682124430, V6 - 00840682104807, V7 - 00840682145572; System ID",
    };
    const result = extractIdentifiers(recall);
    expect(result.udi_dis).toEqual([
      "00840682124430",
      "00840682104807",
      "00840682145572",
    ]);
  });

  it("extracts bracketed semicolon Model;UDI pairs", () => {
    const recall = {
      code_info:
        '"Model No.; UDI": [SDA-SYS-3000-2D-HTC;15420045510616], [SDA-SYS-3000-3D;15420045510623]',
    };
    const result = extractIdentifiers(recall);
    expect(result.udi_dis).toEqual(["15420045510616", "15420045510623"]);
    expect(result.models).toContain("SDA-SYS-3000-2D-HTC");
    expect(result.models).toContain("SDA-SYS-3000-3D");
    expect(result.models).not.toContain("NO");
  });

  it("extracts slash-delimited REF/UDI-DI/Lot rows (13-digit DI kept verbatim)", () => {
    const recall = {
      code_info: "REF/UDI-DI/Lot:\n10300012/5050474755093/UA32232, UA32250;",
    };
    const result = extractIdentifiers(recall);
    expect(result.catalogs).toContain("10300012");
    expect(result.udi_dis).toContain("5050474755093");
    expect(result.lots).toContain("UA32232");
    expect(result.lots).toContain("UA32250");
  });

  it("extracts HIBC primary DI starting with '+'", () => {
    const recall = {
      code_info: "1. Model Number: CRX-120; UDI: +B962CRX1200/$$7351729/16D20250501",
    };
    const result = extractIdentifiers(recall);
    expect(result.udi_dis).toContain("+B962CRX1200");
    expect(result.models).toContain("CRX-120");
  });

  it("does NOT extract 'None' as a UDI-DI", () => {
    const recall = {
      code_info: "EAN: 616612785589; SKU: 1FE; UDI-DI: None; Lot/Serial Number: All Lots;",
    };
    const result = extractIdentifiers(recall);
    expect(result.udi_dis).toEqual([]);
    expect(result.catalogs).toContain("1FE");
  });

  it("extracts catalog number from a REF: label", () => {
    const recall = { code_info: "REF: 10300012; UDI-DI: 5050474755093; Lot: UA32232" };
    const result = extractIdentifiers(recall);
    expect(result.catalogs).toContain("10300012");
    expect(result.udi_dis).toContain("5050474755093");
    expect(result.lots).toContain("UA32232");
  });

  it("extracts lot numbers from a comma-separated list without leaking UDI-DI", () => {
    const recall = { code_info: "UDI/DI 00085412046327, Lot numbers: R25B24055, R25B24056" };
    const result = extractIdentifiers(recall);
    expect(result.udi_dis).toEqual(["00085412046327"]);
    expect(result.lots).toEqual(["R25B24055", "R25B24056"]);
  });

  it("does not emit bare label words or prose words as model values", () => {
    const recall = {
      code_info:
        "Medtronic CareLink SmartSync Device Manager, Model Number 24967A with the following software components: Software Model Number D00U005; these models have available features that evaluates performance.",
    };
    const result = extractIdentifiers(recall);
    expect(result.models).not.toContain("NUMBER");
    expect(result.models).not.toContain("NO");
    expect(result.models).not.toContain("AVAILABLE");
    expect(result.models).not.toContain("EVALUATES");
    expect(result.models).not.toContain("HAVE");
    expect(result.models).toContain("24967A");
    expect(result.models).toContain("D00U005");
  });

  it("does not emit REF as a model value when REF sits between label and value", () => {
    const recall = {
      product_description: "Model/Catalog Number REF M08474; Oscillation Lung Expansion Therapy",
    };
    const result = extractIdentifiers(recall);
    expect(result.models).not.toContain("REF");
    expect(result.models).toContain("M08474");
  });

  it("strips parenthetical index marker without eating digits off the value", () => {
    const recall = { code_info: "Model Number (REF): (1) 782117;" };
    const result = extractIdentifiers(recall);
    expect(result.models).toContain("782117");
    expect(result.models).not.toContain("03");
  });

  it("does not treat N/A as a model value and returns empty arrays for blank/missing recalls", () => {
    expect(extractIdentifiers({ code_info: "Model Number: N/A" }).models).toEqual([]);
    expect(extractIdentifiers({ code_info: "N/A", product_description: "No identifiers here." })).toEqual({
      udi_dis: [],
      models: [],
      catalogs: [],
      lots: [],
    });
    expect(extractIdentifiers({})).toEqual({ udi_dis: [], models: [], catalogs: [], lots: [] });
  });

  it("dedupes repeated identifiers", () => {
    const recall = {
      code_info: "UDI-DI: 00885914035504; UDI-DI: 00885914035504",
    };
    const result = extractIdentifiers(recall);
    expect(result.udi_dis).toEqual(["00885914035504"]);
  });
});
