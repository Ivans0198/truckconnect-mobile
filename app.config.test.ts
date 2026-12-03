import baseConfig, { resolveAppConfig } from "./app.config";

const production = resolveAppConfig({});

describe("app.config", () => {
  it("keeps the production identity without APP_VARIANT", () => {
    expect(production.name).toBe("TruckConnect Driver");
    expect(production.scheme).toBe("truckconnect");
    expect(production.android?.package).toBe("au.com.truckconnect.driver");
    expect(production.ios?.bundleIdentifier).toBe("au.com.truckconnect.driver");
  });

  it("treats an empty APP_VARIANT as no variant", () => {
    expect(resolveAppConfig({ APP_VARIANT: "" })).toEqual(production);
  });

  it("gives the demo variant its own package, name and scheme", () => {
    const demo = resolveAppConfig({
      APP_VARIANT: "demo",
      EXPO_PUBLIC_DEMO: "1",
    });
    expect(demo.android?.package).toBe("au.com.truckconnect.driver.demo");
    expect(demo.name).toBe("TruckConnect DEMO");
    expect(demo.scheme).toBe("truckconnect-demo");
  });

  it("changes nothing else in the demo variant", () => {
    const demo = resolveAppConfig({ APP_VARIANT: "demo" });
    expect({
      ...demo,
      name: production.name,
      scheme: production.scheme,
      android: production.android,
    }).toEqual(production);
    expect(demo.ios?.bundleIdentifier).toBe("au.com.truckconnect.driver");
    expect(demo.plugins).toEqual(production.plugins);
  });

  it("accepts APP_VARIANT=demo without EXPO_PUBLIC_DEMO", () => {
    expect(() => resolveAppConfig({ APP_VARIANT: "demo" })).not.toThrow();
  });

  it("throws when EXPO_PUBLIC_DEMO=1 comes without the demo variant", () => {
    expect(() => resolveAppConfig({ EXPO_PUBLIC_DEMO: "1" })).toThrow(
      /EXPO_PUBLIC_DEMO.*APP_VARIANT/s,
    );
  });

  it("throws on an unknown APP_VARIANT", () => {
    expect(() => resolveAppConfig({ APP_VARIANT: "demoo" })).toThrow(/demoo/);
  });

  it("exports a config function that reads process.env", () => {
    expect(typeof baseConfig).toBe("function");
    expect(baseConfig().name).toBe("TruckConnect Driver");
  });
});
