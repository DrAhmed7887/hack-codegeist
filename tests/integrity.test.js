import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { parseYaml, loadManifest, validateManifest } from "../scripts/validate_manifest.mjs";
import { transformSync } from "esbuild";

const ROOT = resolve(import.meta.dirname, "..");

describe("Repo integrity, Forge manifest, and offline safety checks", () => {
  it("keeps rules/match_rules.json as signed by the clinical lead (priority follows recall class)", () => {
    const rules = JSON.parse(readFileSync(resolve(ROOT, "rules/match_rules.json"), "utf8"));
    expect(rules.status).toBe("signed");
    expect(rules.signed_by).toBe("Dr Ahmed Zayed (clinical lead)");
    expect(rules.signed_on).toBe("2026-12-09");
    expect(rules.decision).toContain("21 CFR 7.3(m)");
    expect(rules.priority_by_fda_class).toBeUndefined();
    expect(rules.match_keys_in_order).toEqual([
      "udi_di_exact",
      "catalog_or_model_exact",
      "product_code_and_firm",
    ]);
    expect(rules.priority_by_recall_class).toEqual({
      "Class I": "P1-same-day",
      "Class II": "P2-7-days",
      "Class III": "P3-30-days",
    });
  });

  it("declares verified Forge modules in manifest.yml with Node 22 and zero Forge LLM calls", () => {
    const manifest = readFileSync(resolve(ROOT, "manifest.yml"), "utf8");
    expect(manifest).toContain("name: nodejs22.x");
    expect(manifest).toContain("scheduledTrigger:");
    expect(manifest).toContain("jira:globalPage:");
    expect(manifest).toContain("rovo:agent:");
    expect(manifest).toContain("action:");
    expect(manifest).toContain("https://api.fda.gov");
    expect(manifest).not.toMatch(/^\s*llm:/m);
    expect(manifest).not.toContain("@forge/llm");
  });

  it("syntax-checks src/forge/dashboard.jsx via esbuild JSX transform offline", () => {
    const jsx = readFileSync(resolve(ROOT, "src/forge/dashboard.jsx"), "utf8");
    const out = transformSync(jsx, { loader: "jsx", format: "esm" });
    expect(out.code).toContain("ForgeReconciler");
    expect(out.code).toContain("testSafetyGate");
  });

  it("has a complete independent hand-labelled gold set and fresh offline eval_v1.json", () => {
    const gold = JSON.parse(readFileSync(resolve(ROOT, "eval/independent_gold.json"), "utf8"));
    expect(gold.records.length).toBe(30);
    expect(gold.matching_cases.length).toBeGreaterThanOrEqual(20);

    const evalV1 = JSON.parse(readFileSync(resolve(ROOT, "eval/results/eval_v1.json"), "utf8"));
    expect(evalV1.meta.network_calls).toBe(0);
    expect(evalV1.safety.unapproved_auto_escalations).toBe(0);
    expect(evalV1.matching_independent.product_code_only_auto_routed_count).toBe(0);
  });

  it("ships a zero-dependency logged-out web/demo.html harness with no external script/stylesheet URLs", () => {
    for (const rel of ["web/demo.html", "web/demo_core.js", "web/demo_data.js"]) {
      expect(existsSync(resolve(ROOT, rel))).toBe(true);
    }
    const html = readFileSync(resolve(ROOT, "web/demo.html"), "utf8");
    expect(html).not.toMatch(/<(script|link)[^>]+https?:\/\//i);

    // Regression: h() must flatten array children (Rovo checklist <ol>) instead of passing an Array to appendChild.
    const hSrc = html.match(/function h\(tag, attrs\) \{[\s\S]*?\r?\n  \}\r?\n/);
    expect(hSrc).not.toBeNull();
    const makeNode = (type, tag) => ({
      __node: true, nodeType: type, tagName: tag, childNodes: [], attrs: {}, className: "", textContent: "",
      setAttribute(k, v) { this.attrs[k] = String(v); },
      appendChild(c) {
        if (!c || c.__node !== true) throw new TypeError("Failed to execute 'appendChild' on 'Node': parameter 1 is not of type 'Node'.");
        this.childNodes.push(c);
        return c;
      },
    });
    const fakeDocument = {
      createElement: (tag) => makeNode(1, tag),
      createTextNode: (t) => Object.assign(makeNode(3, "#text"), { textContent: t }),
    };
    const h = new Function("document", `${hSrc[0]}; return h;`)(fakeDocument);
    const ol = h("ol", {}, ["a", "b"].map((t) => h("li", { text: t })));
    expect(ol.childNodes.map((n) => [n.tagName, n.textContent])).toEqual([["li", "a"], ["li", "b"]]);
    const mixed = h("div", { class: "msg" }, "x", null, [h("b", { text: "y" }), [undefined, "z"]], false, 7);
    expect(mixed.className).toBe("msg");
    expect(mixed.childNodes.map((n) => n.textContent)).toEqual(["x", "y", "z", "7"]);
  });
});

describe("manifest.yml offline Forge Node 22 schema validation (scripts/validate_manifest.mjs)", () => {
  it("parses cleanly and passes every Forge Node 22 schema assertion (handlers import, files exist, zero LLM)", async () => {
    const m = loadManifest();
    for (const k of ["app", "modules", "resources", "permissions"]) expect(m).toHaveProperty(k);
    expect(await validateManifest(m)).toEqual([]);
  });

  it("cross-checks the strict Node parser against Python yaml.safe_load when PyYAML is present", () => {
    const py = spawnSync("python3", ["-c", "import sys,json,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1]))))", resolve(ROOT, "manifest.yml")], { encoding: "utf8" });
    if (py.status !== 0) return; // PyYAML optional; Node parser is authoritative
    expect(JSON.parse(py.stdout)).toEqual(loadManifest());
  });

  it("rejects tabs, duplicate keys and broken references", async () => {
    expect(() => parseYaml("app:\n\tid: x\n")).toThrow(/tab/);
    expect(() => parseYaml("a: 1\na: 2\n")).toThrow(/duplicate/);
    const m = loadManifest();
    m.modules.scheduledTrigger[0].interval = "minute";
    m.modules.action[0].actionVerb = "POST";
    m.modules["rovo:agent"][0].actions.push("ghost-action");
    m.permissions.scopes = ["read:jira-work"];
    m.modules.llm = [{ key: "x" }];
    const errs = (await validateManifest(m)).join("\n");
    for (const needle of ["interval", "actionVerb", "ghost-action", "storage:app", "llm module"]) expect(errs).toContain(needle);
  });
});
