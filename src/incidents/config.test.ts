import { resolveDraftRetentionDays } from "./config";
import { INCIDENT_DRAFT_RETENTION_DAYS_DEFAULT } from "./constants";

describe("resolveDraftRetentionDays", () => {
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => warn.mockRestore());

  it("uses a positive integer as it comes", () => {
    expect(resolveDraftRetentionDays("30")).toBe(30);
    expect(warn).not.toHaveBeenCalled();
  });

  it("falls back to the default when the variable is not set, without noise", () => {
    expect(resolveDraftRetentionDays(undefined)).toBe(
      INCIDENT_DRAFT_RETENTION_DAYS_DEFAULT,
    );
    expect(warn).not.toHaveBeenCalled();
  });

  it.each(["", "0", "-3", "2.5", "abc"])(
    "falls back to 15 and warns with the value %p",
    (value) => {
      expect(resolveDraftRetentionDays(value)).toBe(15);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(`"${value}"`));
    },
  );
});

describe("INCIDENT_DRAFT_RETENTION_DAYS", () => {
  const variable = "EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS";

  afterEach(() => {
    delete process.env[variable];
    jest.resetModules();
  });

  it("reads the EXPO_PUBLIC variable when the module loads", () => {
    process.env[variable] = "30";
    jest.isolateModules(() => {
      const config = jest.requireActual<typeof import("./config")>("./config");
      expect(config.INCIDENT_DRAFT_RETENTION_DAYS).toBe(30);
    });
  });
});
