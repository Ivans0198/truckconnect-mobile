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

  it("gives the demo variant its own iOS bundle identifier", () => {
    const demo = resolveAppConfig({ APP_VARIANT: "demo" });
    expect(demo.ios?.bundleIdentifier).toBe("au.com.truckconnect.driver.demo");
  });

  it("changes nothing else in the demo variant", () => {
    const demo = resolveAppConfig({ APP_VARIANT: "demo" });
    expect({
      ...demo,
      name: production.name,
      scheme: production.scheme,
      android: production.android,
      ios: production.ios,
    }).toEqual(production);
    expect(demo.plugins).toEqual(production.plugins);
  });

  it("declares no non-exempt encryption in any variant", () => {
    const demo = resolveAppConfig({ APP_VARIANT: "demo" });
    expect(production.ios?.config?.usesNonExemptEncryption).toBe(false);
    expect(demo.ios?.config?.usesNonExemptEncryption).toBe(false);
  });

  describe("plugin options", () => {
    const optionsOf = (name: string): Record<string, unknown> => {
      const entry = production.plugins?.find(
        (plugin) => Array.isArray(plugin) && plugin[0] === name,
      ) as [string, Record<string, unknown>] | undefined;
      if (!entry) throw new Error(`plugin ${name} not found`);
      return entry[1];
    };

    it("enables background location on iOS and keeps the Android options", () => {
      expect(optionsOf("expo-location")).toMatchObject({
        isIosBackgroundLocationEnabled: true,
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      });
    });

    it("turns the microphone off in the camera and the image picker", () => {
      expect(optionsOf("expo-camera").microphonePermission).toBe(false);
      expect(optionsOf("expo-image-picker").microphonePermission).toBe(false);
    });

    it("gives the image picker its own photo library text", () => {
      const text = optionsOf("expo-image-picker").photosPermission;
      expect(typeof text).toBe("string");
      expect(text).toMatch(/TruckConnect/);
    });
  });

  it("accepts APP_VARIANT=demo without EXPO_PUBLIC_DEMO", () => {
    expect(() => resolveAppConfig({ APP_VARIANT: "demo" })).not.toThrow();
  });

  it("throws when REQUIRE_API_URL is set and EXPO_PUBLIC_API_URL is not", () => {
    const env = { APP_VARIANT: "demo", REQUIRE_API_URL: "1" };
    expect(() => resolveAppConfig(env)).toThrow(/EXPO_PUBLIC_API_URL/);
    expect(() =>
      resolveAppConfig({ ...env, EXPO_PUBLIC_API_URL: " " }),
    ).toThrow(/eas env:create/);
    expect(() => resolveAppConfig(env)).toThrow(/eas env:update/);
  });

  it("builds the demo variant against a real API when the URL is set", () => {
    const config = resolveAppConfig({
      APP_VARIANT: "demo",
      REQUIRE_API_URL: "1",
      EXPO_PUBLIC_API_URL: "https://demo.example.trycloudflare.com",
    });
    expect(config.ios?.bundleIdentifier).toBe(
      "au.com.truckconnect.driver.demo",
    );
  });

  it("does not require the URL for demo builds with test data", () => {
    expect(() =>
      resolveAppConfig({ APP_VARIANT: "demo", EXPO_PUBLIC_DEMO: "1" }),
    ).not.toThrow();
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
