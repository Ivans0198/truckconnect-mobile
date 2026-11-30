import {
  setLastKnownPosition,
  fix,
  setLocationPermission,
} from "@/test/native-doubles";
import * as Location from "expo-location";

import { POD_NEAR_RADIUS_M } from "./constants";
import { distanceMeters, locationCheckOf } from "./location-check";
import { podLocation } from "./pod-location";

const mockLastKnown = jest.fn();
jest.mock("@/tracking/tracking", () => ({
  lastKnownLocation: () => mockLastKnown(),
}));

const MELBOURNE_CBD = { lat: -37.8136, lng: 144.9631 };
const SYDNEY_CBD = { lat: -33.8688, lng: 151.2093 };
const METERS_PER_DEGREE_LAT = 111_194.93;

// Un punto al norte del destino, a la distancia pedida.
function northOf(
  point: { lat: number; lng: number },
  meters: number,
): { lat: number; lng: number } {
  return { lat: point.lat + meters / METERS_PER_DEGREE_LAT, lng: point.lng };
}

const order = {
  deliveryLat: MELBOURNE_CBD.lat,
  deliveryLng: MELBOURNE_CBD.lng,
};

describe("distanceMeters", () => {
  it("is zero between the same point", () => {
    expect(distanceMeters(MELBOURNE_CBD, MELBOURNE_CBD)).toBe(0);
  });

  it("measures Melbourne to Sydney at about 714 km", () => {
    const km = distanceMeters(MELBOURNE_CBD, SYDNEY_CBD) / 1000;
    expect(km).toBeGreaterThan(710);
    expect(km).toBeLessThan(718);
  });
});

describe("locationCheckOf", () => {
  it("is near at the radius and below", () => {
    expect(POD_NEAR_RADIUS_M).toBe(200);
    expect(locationCheckOf(northOf(MELBOURNE_CBD, 199.9), order)).toEqual({
      kind: "near",
      meters: expect.closeTo(199.9, 0),
    });
    expect(locationCheckOf(MELBOURNE_CBD, order)).toEqual({
      kind: "near",
      meters: 0,
    });
  });

  it("is far above the radius, in kilometres", () => {
    expect(locationCheckOf(northOf(MELBOURNE_CBD, 200.5), order).kind).toBe(
      "far",
    );
    const check = locationCheckOf(northOf(MELBOURNE_CBD, 2300), order);
    expect(check).toEqual({ kind: "far", km: expect.closeTo(2.3, 1) });
  });

  it("is unknown without a position", () => {
    expect(locationCheckOf(null, order)).toEqual({ kind: "unknown" });
  });
});

describe("podLocation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLastKnown.mockReset();
  });

  it("uses the last position of the tracking", async () => {
    mockLastKnown.mockReturnValue({ lat: -37.8, lng: 144.9 });

    expect(await podLocation()).toEqual({ lat: -37.8, lng: 144.9 });
    expect(Location.getLastKnownPositionAsync).not.toHaveBeenCalled();
  });

  it("falls back to the last known position when the permission is already given", async () => {
    mockLastKnown.mockReturnValue(null);
    setLocationPermission("granted");
    setLastKnownPosition(fix(-37.81, 144.96));

    expect(await podLocation()).toMatchObject({ lat: -37.81, lng: 144.96 });
  });

  it.each(["denied", "undetermined"] as const)(
    "never asks for a permission: with %s there is no position",
    async (status) => {
      mockLastKnown.mockReturnValue(null);
      setLocationPermission(status);
      setLastKnownPosition(fix(-37.81, 144.96));

      expect(await podLocation()).toBeNull();
      expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
      expect(Location.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
    },
  );

  it("is null when there is no position at all", async () => {
    mockLastKnown.mockReturnValue(null);
    setLocationPermission("granted");
    setLastKnownPosition(null);

    expect(await podLocation()).toBeNull();
  });
});
