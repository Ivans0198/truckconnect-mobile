import {
  pickLatestFix,
  STATIONARY_AFTER_MS,
  STATIONARY_RADIUS_M,
  toLocationPayload,
  trackingModeFor,
  type Fix,
} from "./fixes";

const T0 = Date.UTC(2026, 10, 27, 1, 0, 0);
// Un grado de latitud son unos 111 km: 0.0001 son unos 11 m.
const METRES_PER_DEGREE = 111_000;

function at(
  timestamp: number,
  latitude = -37.8,
  longitude = 144.9,
  extra: Partial<Fix["coords"]> = {},
): Fix {
  return {
    timestamp,
    coords: {
      latitude,
      longitude,
      accuracy: 10,
      speed: 0,
      heading: 90,
      ...extra,
    },
  };
}

const metresNorth = (metres: number) => -37.8 + metres / METRES_PER_DEGREE;

describe("pickLatestFix", () => {
  it.each([
    ["an unordered batch", [at(T0 + 20), at(T0 + 90), at(T0 + 40)], T0 + 90],
    ["a single fix", [at(T0 + 5)], T0 + 5],
    ["a sorted batch", [at(T0), at(T0 + 1), at(T0 + 2)], T0 + 2],
  ])("picks the newest of %s", (_name, fixes, expected) => {
    expect(pickLatestFix(fixes)?.timestamp).toBe(expected);
  });

  it("gives null for an empty batch", () => {
    expect(pickLatestFix([])).toBeNull();
  });
});

describe("toLocationPayload", () => {
  it("maps the fix to the API shape and the battery to 0-100", () => {
    expect(toLocationPayload(at(T0, -37.8, 144.9), 0.82)).toEqual({
      lat: -37.8,
      lng: 144.9,
      accuracy: 10,
      speed: 0,
      heading: 90,
      batteryLevel: 82,
    });
  });

  it("rounds accuracy, speed and heading to 2 decimals (iOS values)", () => {
    const payload = toLocationPayload(
      at(T0, -37.8, 144.9, {
        accuracy: 35.18374,
        speed: 12.34567,
        heading: 271.98765,
      }),
      null,
    );

    expect(payload).toMatchObject({
      accuracy: 35.18,
      speed: 12.35,
      heading: 271.99,
    });
  });

  it("leaves out every field the phone did not give", () => {
    const payload = toLocationPayload(
      at(T0, -37.8, 144.9, { accuracy: null, speed: null, heading: null }),
      null,
    );

    expect(payload).toEqual({ lat: -37.8, lng: 144.9 });
    expect(Object.values(payload)).not.toContain(null);
  });

  it("leaves out the battery when the phone does not report it", () => {
    expect(toLocationPayload(at(T0), undefined)).not.toHaveProperty(
      "batteryLevel",
    );
    expect(toLocationPayload(at(T0), -1)).not.toHaveProperty("batteryLevel");
  });

  it.each([
    [-5, 0],
    [0, 0],
    [12.5, 12.5],
  ])("turns a speed of %s into %s", (speed, expected) => {
    expect(toLocationPayload(at(T0, 1, 1, { speed }), null).speed).toBe(
      expected,
    );
  });

  it.each([
    [0, 0],
    [359.9, 359.9],
    [360, 360],
    [400, 360],
  ])("keeps heading %s as %s", (heading, expected) => {
    expect(toLocationPayload(at(T0, 1, 1, { heading }), null).heading).toBe(
      expected,
    );
  });

  it("leaves out a negative heading, which the system uses for unknown", () => {
    expect(
      toLocationPayload(at(T0, 1, 1, { heading: -1 }), null),
    ).not.toHaveProperty("heading");
  });

  it.each([
    [0, 0],
    [0.5, 50],
    [1, 100],
    [1.4, 100],
  ])("turns battery %s into %s", (level, expected) => {
    expect(toLocationPayload(at(T0), level).batteryLevel).toBe(expected);
  });
});

describe("trackingModeFor", () => {
  const still = (offsetMs: number) => at(T0 + offsetMs);

  it("stays moving at 4:59 within the radius", () => {
    const now = T0 + STATIONARY_AFTER_MS - 1000;
    expect(
      trackingModeFor([still(0), still(60_000), still(now - T0)], now),
    ).toBe("moving");
  });

  it("turns stationary at 5:00 within the radius", () => {
    const now = T0 + STATIONARY_AFTER_MS;
    expect(
      trackingModeFor([still(0), still(60_000), still(now - T0)], now),
    ).toBe("stationary");
  });

  it("goes back to moving with a fix outside the radius", () => {
    const now = T0 + STATIONARY_AFTER_MS + 120_000;
    const far = at(now, metresNorth(STATIONARY_RADIUS_M + 30));

    expect(
      trackingModeFor([still(0), still(STATIONARY_AFTER_MS), far], now),
    ).toBe("moving");
  });

  it("counts a fix exactly on the radius as still", () => {
    const now = T0 + STATIONARY_AFTER_MS;
    const edge = at(now, metresNorth(STATIONARY_RADIUS_M - 2));

    expect(trackingModeFor([still(0), edge], now)).toBe("stationary");
  });

  it("measures the stay from the last move, not from the first fix", () => {
    const now = T0 + STATIONARY_AFTER_MS + 60_000;
    const moved = at(T0 + 120_000, metresNorth(500));
    const stayed = at(now, metresNorth(500));

    expect(trackingModeFor([still(0), moved, stayed], now)).toBe("moving");
  });

  it("is moving with no fixes", () => {
    expect(trackingModeFor([], T0)).toBe("moving");
  });
});
