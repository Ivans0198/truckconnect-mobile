import { execFileSync } from "node:child_process";

import easJson from "./eas.json";

const build = easJson.build as Record<string, Record<string, unknown>>;

describe("eas.json", () => {
  it("keeps the remote app version source", () => {
    expect(easJson.cli.appVersionSource).toBe("remote");
  });

  it("has a demo profile that installs as an APK with the test data", () => {
    expect(build.demo).toMatchObject({
      distribution: "internal",
      autoIncrement: true,
      android: { buildType: "apk" },
      env: { EXPO_PUBLIC_DEMO: "1", APP_VARIANT: "demo" },
    });
  });

  it("keeps the demo profile exactly as it is", () => {
    expect(build.demo).toEqual({
      distribution: "internal",
      autoIncrement: true,
      android: { buildType: "apk" },
      env: { EXPO_PUBLIC_DEMO: "1", APP_VARIANT: "demo" },
    });
  });

  it("has a demo-testflight profile that extends demo for the store", () => {
    expect(build["demo-testflight"]).toEqual({
      extends: "demo",
      distribution: "store",
    });
  });

  it("has a demo-street-testflight profile that uses the real API", () => {
    const street = build["demo-street-testflight"] as {
      distribution?: string;
      autoIncrement?: boolean;
      environment?: string;
      env?: Record<string, string>;
    };
    expect(street).toMatchObject({
      distribution: "store",
      autoIncrement: true,
      env: { APP_VARIANT: "demo", REQUIRE_API_URL: "1" },
    });
    expect(street).not.toHaveProperty("extends");
    // The URL comes from an EAS environment variable, never from this file.
    expect(street.environment).toEqual(expect.any(String));
    expect(street.env).not.toHaveProperty("EXPO_PUBLIC_DEMO");
    expect(street.env).not.toHaveProperty("EXPO_PUBLIC_API_URL");
  });

  it("submits demo-street-testflight to the same App Store Connect app", () => {
    const submit = (easJson as { submit?: Record<string, { ios?: object }> })
      .submit;
    expect(submit?.["demo-street-testflight"]?.ios).toHaveProperty(
      "ascAppId",
      "6844850630",
    );
  });

  it("keeps the development and production profiles unchanged", () => {
    expect(build.development).toEqual({
      developmentClient: true,
      distribution: "internal",
      android: { buildType: "apk" },
    });
    expect(build.production).toEqual({
      distribution: "internal",
      autoIncrement: true,
      android: { buildType: "apk" },
    });
  });

  it("submits demo-testflight to its App Store Connect app", () => {
    const submit = (easJson as { submit?: Record<string, { ios?: object }> })
      .submit;
    const ios = submit?.["demo-testflight"]?.ios;
    expect(ios).toBeDefined();
    // The demo app the first `eas submit` created in App Store Connect.
    expect(ios).toHaveProperty("ascAppId", "6844850630");
  });

  it("has a production profile without demo variables", () => {
    const production = build.production as {
      env?: Record<string, string>;
    };
    expect(production).toMatchObject({
      distribution: "internal",
      autoIncrement: true,
      android: { buildType: "apk" },
    });
    expect(production.env ?? {}).not.toHaveProperty("EXPO_PUBLIC_DEMO");
    expect(production.env ?? {}).not.toHaveProperty("APP_VARIANT");
  });

  // El binario es de la fábrica: si no está en el entorno, las reglas de
  // arriba cubren lo mismo.
  const hasChecker = (() => {
    try {
      execFileSync("fabrica-eas-check", ["--help"], { stdio: "ignore" });
      return true;
    } catch (error) {
      return (error as NodeJS.ErrnoException).code !== "ENOENT";
    }
  })();

  (hasChecker ? it : it.skip)("passes fabrica-eas-check demo", () => {
    expect(() =>
      execFileSync("fabrica-eas-check", ["demo"], { stdio: "pipe" }),
    ).not.toThrow();
  });
});
