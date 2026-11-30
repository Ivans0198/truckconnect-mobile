import { POD_NEAR_RADIUS_M } from "./constants";

export type LocationCheck =
  | { kind: "near"; meters: number } // hasta POD_NEAR_RADIUS_M
  | { kind: "far"; km: number }
  | { kind: "unknown" }; // sin permiso o sin posición

type Point = { lat: number; lng: number };

const EARTH_RADIUS_M = 6_371_000;
const METERS_PER_KM = 1000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

// Haversine: la distancia sobre la esfera, de sobra para decir "estoy en la
// puerta".
export function distanceMeters(a: Point, b: Point): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) *
      Math.cos(toRadians(b.lat)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export function locationCheckOf(
  position: Point | null,
  order: { deliveryLat: number; deliveryLng: number },
): LocationCheck {
  if (position === null) return { kind: "unknown" };
  const meters = distanceMeters(position, {
    lat: order.deliveryLat,
    lng: order.deliveryLng,
  });
  if (meters <= POD_NEAR_RADIUS_M) return { kind: "near", meters };
  return { kind: "far", km: meters / METERS_PER_KM };
}
