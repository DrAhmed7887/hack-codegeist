// src/forge/interop.js
//
// Bundlers wrap CommonJS packages differently from plain Node: under the Forge
// webpack bundle `(await import("@forge/resolver")).default` was the CJS
// namespace object, not the class ("Resolver is not a constructor" in prod,
// 10 Dec 2026). Pick the first candidate that passes `ok`.
export function pickExport(mod, ok) {
  const candidates = [mod?.default?.default, mod?.default, mod];
  for (const c of candidates) if (c != null && ok(c)) return c;
  throw new TypeError("Forge package export not found in module namespace");
}

export const resolverClass = (mod) =>
  pickExport(mod, (c) => typeof c === "function" && typeof c.prototype?.define === "function");

export const forgeApi = (mod) => pickExport(mod, (c) => typeof c?.asApp === "function");

// `route` sits on whichever object carries the API (namespace or nested default).
export const forgeRoute = (mod) => pickExport(mod, (c) => typeof c?.route === "function").route;
