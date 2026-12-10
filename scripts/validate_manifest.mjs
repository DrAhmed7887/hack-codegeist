#!/usr/bin/env node
// Offline, zero-dependency validator for manifest.yml (Atlassian Forge, Node 22 runtime).
// Contains a small strict YAML-subset parser (block maps, block lists, `|` block scalars,
// plain/quoted scalars). Flow collections, anchors, tabs and duplicate keys are rejected.
// No network calls. Run: node scripts/validate_manifest.mjs [path/to/manifest.yml]
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function parseYaml(text) {
  if (/^[ ]*\t/m.test(text)) throw new Error("YAML: tab used for indentation");
  const raw = text.replace(/\r\n/g, "\n").split("\n");
  let i = 0;
  const blank = (l) => /^\s*(#.*)?$/.test(l);
  const indentOf = (l) => l.match(/^ */)[0].length;
  const skip = () => { while (i < raw.length && blank(raw[i])) i++; };
  const KEY = /^(.+?):(?:[ ]+(.*))?$/;

  function scalar(s) {
    s = s.trim();
    if (/^[\[{&*!]/.test(s)) throw new Error(`YAML: unsupported construct at line ${i + 1}: ${s}`);
    if (s.startsWith('"') || s.startsWith("'")) {
      const q = s[0];
      const end = s.lastIndexOf(q);
      if (end < 1) throw new Error(`YAML: unterminated quote at line ${i + 1}`);
      return s.slice(1, end);
    }
    s = s.replace(/\s+#.*$/, "");
    if (s === "true") return true;
    if (s === "false") return false;
    if (s === "null" || s === "~") return null;
    if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
    return s;
  }

  function parseNode(indent) {
    skip();
    if (i >= raw.length) return null;
    const line = raw[i];
    if (indentOf(line) !== indent) throw new Error(`YAML: bad indentation at line ${i + 1}`);
    return /^- |^-$/.test(line.slice(indent)) ? parseList(indent) : parseMap(indent);
  }

  function parseList(indent) {
    const out = [];
    for (;;) {
      skip();
      if (i >= raw.length || indentOf(raw[i]) !== indent || !/^- |^-$/.test(raw[i].slice(indent))) break;
      const rest = raw[i].slice(indent + 1).replace(/^ /, "");
      if (rest === "") { i++; out.push(parseNode(nextIndent(indent))); continue; }
      if (KEY.test(rest) && !/^["']/.test(rest)) {
        raw[i] = " ".repeat(indent + 2) + rest; // re-read item as a map nested at indent+2
        out.push(parseMap(indent + 2));
      } else { out.push(scalar(rest)); i++; }
    }
    return out;
  }

  function nextIndent(parent) {
    skip();
    if (i >= raw.length) throw new Error("YAML: unexpected end of file");
    const n = indentOf(raw[i]);
    if (n <= parent) throw new Error(`YAML: expected nested block at line ${i + 1}`);
    return n;
  }

  function parseMap(indent) {
    const out = {};
    for (;;) {
      skip();
      if (i >= raw.length || indentOf(raw[i]) !== indent) break;
      const body = raw[i].slice(indent);
      if (/^- |^-$/.test(body)) break;
      const m = body.match(KEY);
      if (!m) throw new Error(`YAML: not a "key: value" line at ${i + 1}: ${body}`);
      const key = m[1].trim();
      if (Object.hasOwn(out, key)) throw new Error(`YAML: duplicate key "${key}" at line ${i + 1}`);
      let val = (m[2] ?? "").replace(/\s+#.*$/, "").trim();
      i++;
      if (val === "|" || val === "|-") {
        const lines = [];
        let bi = null;
        while (i < raw.length && (raw[i].trim() === "" || indentOf(raw[i]) > indent)) {
          if (raw[i].trim() !== "") bi ??= indentOf(raw[i]);
          lines.push(raw[i]);
          i++;
        }
        while (lines.length && lines[lines.length - 1].trim() === "") lines.pop();
        const body2 = lines.map((l) => (l.trim() === "" ? "" : l.slice(bi))).join("\n");
        out[key] = val === "|" ? body2 + "\n" : body2;
      } else if (val === "" ) {
        skip();
        if (i < raw.length && indentOf(raw[i]) > indent) out[key] = parseNode(indentOf(raw[i]));
        else if (i < raw.length && indentOf(raw[i]) === indent && /^- /.test(raw[i].slice(indent))) out[key] = parseList(indent);
        else out[key] = null;
      } else if (/^[>]/.test(val)) {
        throw new Error(`YAML: folded scalars unsupported at line ${i}`);
      } else out[key] = scalar(val);
    }
    return out;
  }

  skip();
  const doc = parseNode(indentOf(raw[i] ?? ""));
  skip();
  if (i < raw.length) throw new Error(`YAML: trailing content at line ${i + 1}`);
  return doc;
}

export function loadManifest(path = resolve(ROOT, "manifest.yml")) {
  return parseYaml(readFileSync(path, "utf8"));
}

const isStr = (v) => typeof v === "string" && v.trim() !== "";
const INTERVALS = ["fiveMinute", "hour", "day", "week"];
const VERBS = ["GET", "CREATE", "UPDATE", "DELETE"];
const INPUT_TYPES = ["string", "number", "boolean", "integer"];

export async function validateManifest(m, { root = ROOT, checkHandlers = true } = {}) {
  const errs = [];
  const bad = (msg) => errs.push(msg);
  const arr = (v, name) => (Array.isArray(v) && v.length ? v : (bad(`${name} must be a non-empty array`), []));

  if (!m || typeof m !== "object") return ["manifest root must be a mapping"];
  for (const k of ["app", "modules", "resources", "permissions"]) if (!(k in m)) bad(`missing root key "${k}"`);
  if (errs.length) return errs;

  if (!/^ari:cloud:ecosystem::app\/[0-9a-f-]{36}$/.test(String(m.app?.id))) bad("app.id must match ^ari:cloud:ecosystem::app/[0-9a-f-]{36}$");
  if (m.app?.runtime?.name !== "nodejs22.x") bad('app.runtime.name must be "nodejs22.x"');

  const mods = m.modules;
  const fnKeys = new Set(arr(mods.function, "modules.function").map((f) => f?.key));
  const resKeys = new Set(arr(m.resources, "resources").map((r) => r?.key));
  const actionKeys = new Set(arr(mods.action, "modules.action").map((a) => a?.key));

  for (const t of arr(mods.scheduledTrigger, "modules.scheduledTrigger")) {
    if (!isStr(t.key)) bad("scheduledTrigger: key required");
    if (!fnKeys.has(t.function)) bad(`scheduledTrigger ${t.key}: function "${t.function}" not in modules.function`);
    if (!INTERVALS.includes(t.interval)) bad(`scheduledTrigger ${t.key}: interval must be one of ${INTERVALS.join(", ")}`);
  }

  for (const p of arr(mods["jira:globalPage"], 'modules["jira:globalPage"]')) {
    if (!isStr(p.key)) bad("jira:globalPage: key required");
    if (!isStr(p.title)) bad(`jira:globalPage ${p.key}: title required`);
    if (!resKeys.has(p.resource)) bad(`jira:globalPage ${p.key}: resource "${p.resource}" not in resources`);
    if (!fnKeys.has(p.resolver?.function)) bad(`jira:globalPage ${p.key}: resolver.function "${p.resolver?.function}" not in modules.function`);
    if (p.render !== "native") bad(`jira:globalPage ${p.key}: render must be "native" (UI Kit 2)`);
  }

  for (const a of arr(mods["rovo:agent"], 'modules["rovo:agent"]')) {
    for (const f of ["key", "name", "description", "prompt"]) if (!isStr(a[f])) bad(`rovo:agent ${a.key}: ${f} required and non-empty`);
    if (!Array.isArray(a.conversationStarters) || !a.conversationStarters.length || !a.conversationStarters.every(isStr)) bad(`rovo:agent ${a.key}: conversationStarters must be a non-empty string array`);
    if (!Array.isArray(a.actions) || !a.actions.length) bad(`rovo:agent ${a.key}: actions must be a non-empty array`);
    for (const k of a.actions ?? []) if (!actionKeys.has(k)) bad(`rovo:agent ${a.key}: action "${k}" not in modules.action`);
  }

  for (const a of arr(mods.action, "modules.action")) {
    for (const f of ["key", "name", "description"]) if (!isStr(a[f])) bad(`action ${a.key}: ${f} required`);
    if (!fnKeys.has(a.function)) bad(`action ${a.key}: function "${a.function}" not in modules.function`);
    if (!VERBS.includes(a.actionVerb)) bad(`action ${a.key}: actionVerb must be one of ${VERBS.join(", ")}`);
    if (!a.inputs || typeof a.inputs !== "object" || !Object.keys(a.inputs).length) bad(`action ${a.key}: inputs required`);
    for (const [name, inp] of Object.entries(a.inputs ?? {})) {
      if (!isStr(inp?.title)) bad(`action ${a.key}.${name}: title required`);
      if (!INPUT_TYPES.includes(inp?.type)) bad(`action ${a.key}.${name}: type must be one of ${INPUT_TYPES.join(", ")}`);
      if (typeof inp?.required !== "boolean") bad(`action ${a.key}.${name}: required must be boolean`);
      if (!isStr(inp?.description)) bad(`action ${a.key}.${name}: description required`);
    }
  }

  for (const f of arr(mods.function, "modules.function")) {
    if (!isStr(f.key)) { bad("function: key required"); continue; }
    const mm = /^(.+)\.([A-Za-z_$][\w$]*)$/.exec(String(f.handler));
    if (!mm) { bad(`function ${f.key}: handler must be <relPath>.<exportName>`); continue; }
    const file = resolve(root, "src", `${mm[1]}.js`);
    if (!existsSync(file)) { bad(`function ${f.key}: src/${mm[1]}.js does not exist`); continue; }
    if (checkHandlers) {
      try {
        const mod = await import(pathToFileURL(file).href);
        if (typeof mod[mm[2]] !== "function") bad(`function ${f.key}: src/${mm[1]}.js does not export function "${mm[2]}"`);
      } catch (e) { bad(`function ${f.key}: import of src/${mm[1]}.js failed: ${e.message}`); }
    }
  }

  for (const r of m.resources ?? []) {
    if (!isStr(r?.key)) bad("resource: key required");
    if (!isStr(r?.path) || !existsSync(resolve(root, r.path))) bad(`resource ${r?.key}: path "${r?.path}" does not exist`);
  }

  const scopes = m.permissions?.scopes ?? [];
  for (const s of ["read:jira-work", "write:jira-work", "storage:app"]) if (!scopes.includes(s)) bad(`permissions.scopes missing ${s}`);
  if (!(m.permissions?.external?.fetch?.backend ?? []).some((e) => (typeof e === "string" ? e : e?.address) === "https://api.fda.gov")) bad("permissions.external.fetch.backend must include https://api.fda.gov");

  if ("llm" in mods || "llm" in m) bad("llm module is not allowed (zero Forge LLM usage)");
  if (/@forge\/llm/.test(JSON.stringify(m))) bad("@forge/llm reference found");
  return errs;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const path = resolve(process.argv[2] ?? resolve(ROOT, "manifest.yml"));
  try {
    const m = parseYaml(readFileSync(path, "utf8"));
    const errs = await validateManifest(m);
    if (errs.length) {
      console.error(`manifest INVALID (${errs.length}):\n` + errs.map((e) => " - " + e).join("\n"));
      process.exit(1);
    }
    const n = (k) => (m.modules[k] ?? []).length;
    console.log(`manifest OK: ${path}\n  runtime=${m.app.runtime.name} triggers=${n("scheduledTrigger")} globalPages=${n("jira:globalPage")} agents=${n("rovo:agent")} actions=${n("action")} functions=${n("function")} resources=${m.resources.length}\n  0 network calls, 0 llm modules`);
  } catch (e) {
    console.error("manifest INVALID: " + e.message);
    process.exit(1);
  }
}
