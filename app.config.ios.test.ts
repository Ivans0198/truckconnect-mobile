import { execFileSync } from "node:child_process";

type InfoPlist = Record<string, unknown>;

const INTROSPECT_TIMEOUT_MS = 90_000;
const DEFAULT_EXPO_TEXT = "Allow $(PRODUCT_NAME)";

// Introspect resuelve los plugins sin tocar la red ni generar ios/.
function readInfoPlist(env: Record<string, string>): InfoPlist {
  const output = execFileSync(
    "pnpm",
    ["exec", "expo", "config", "--type", "introspect", "--json"],
    {
      env: { ...process.env, EXPO_OFFLINE: "1", CI: "1", ...env },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: INTROSPECT_TIMEOUT_MS,
    },
  );
  const config = JSON.parse(output) as { ios?: { infoPlist?: InfoPlist } };
  if (!config.ios?.infoPlist)
    throw new Error("introspect returned no iOS Info.plist");
  return config.ios.infoPlist;
}

const variants: [string, Record<string, string>][] = [
  ["production", { APP_VARIANT: "", EXPO_PUBLIC_DEMO: "" }],
  ["demo", { APP_VARIANT: "demo", EXPO_PUBLIC_DEMO: "1" }],
];

describe("iOS Info.plist", () => {
  describe.each(variants)("%s variant", (_name, env) => {
    let plist: InfoPlist;

    beforeAll(() => {
      plist = readInfoPlist(env);
    }, INTROSPECT_TIMEOUT_MS + 5_000);

    it("keeps the app alive for background location", () => {
      expect(plist.UIBackgroundModes).toContain("location");
    });

    it("declares no non-exempt encryption", () => {
      expect(plist.ITSAppUsesNonExemptEncryption).toBe(false);
    });

    it("writes every usage description in its own words", () => {
      const descriptions = Object.entries(plist).filter(([key]) =>
        /^NS.*UsageDescription$/.test(key),
      );
      expect(descriptions.length).toBeGreaterThan(0);
      for (const [key, value] of descriptions) {
        expect({
          key,
          ok: typeof value === "string" && value.trim() !== "",
        }).toEqual({ key, ok: true });
        expect({
          key,
          text: String(value).startsWith(DEFAULT_EXPO_TEXT),
        }).toEqual({ key, text: false });
      }
    });

    it("explains the photo library and never asks for the microphone", () => {
      expect(plist.NSPhotoLibraryUsageDescription).toEqual(expect.any(String));
      expect(plist).not.toHaveProperty("NSMicrophoneUsageDescription");
    });
  });
});
