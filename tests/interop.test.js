import { describe, it, expect } from "vitest";
import { resolverClass, forgeApi, forgeRoute } from "../src/forge/interop.js";

class FakeResolver { define() {} getDefinitions() { return () => "ok"; } }
const fakeApi = { asApp: () => ({}), asUser: () => ({}) };

describe("Forge CJS interop (prod bug: 'Resolver is not a constructor')", () => {
  it("finds the Resolver class under plain-Node and webpack namespace shapes", () => {
    expect(resolverClass({ default: FakeResolver })).toBe(FakeResolver);
    expect(resolverClass({ default: { default: FakeResolver, __esModule: true } })).toBe(FakeResolver);
    expect(new (resolverClass({ default: { default: FakeResolver } }))().getDefinitions()()).toBe("ok");
  });
  it("finds the @forge/api default under both shapes", () => {
    expect(forgeApi({ default: fakeApi, route: () => {} })).toBe(fakeApi);
    expect(forgeApi({ default: { default: fakeApi, route: () => {} } })).toBe(fakeApi);
  });
  it("the real installed @forge/resolver resolves to a constructor", async () => {
    const R = resolverClass(await import("@forge/resolver"));
    expect(typeof new R().define).toBe("function");
  });
  it("finds route beside asApp in a nested CJS wrapper", () => {
    const route = () => "r";
    expect(forgeRoute({ default: { default: { asApp: () => ({}), route } } })).toBe(route);
    expect(forgeRoute({ route, default: fakeApi })).toBe(route);
  });
  it("throws a clear error when nothing matches", () => {
    expect(() => resolverClass({ default: {} })).toThrow(/export not found/);
  });
});
