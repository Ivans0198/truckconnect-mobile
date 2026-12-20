import {
  ARRIVAL_RADIUS_METERS_DEFAULT,
  parseArrivalRadius,
} from "./arrival-config";

describe("parseArrivalRadius", () => {
  afterEach(() => jest.restoreAllMocks());

  it("is 300 m without a value", () => {
    expect(parseArrivalRadius(undefined)).toBe(300);
    expect(ARRIVAL_RADIUS_METERS_DEFAULT).toBe(300);
  });

  it("takes a custom radius", () => {
    expect(parseArrivalRadius("20000")).toBe(20_000);
  });

  it.each(["0", "-5", "far", "1.5"])("warns and uses 300 for %j", (value) => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});

    expect(parseArrivalRadius(value)).toBe(300);
    expect(warn).toHaveBeenCalled();
  });
});
