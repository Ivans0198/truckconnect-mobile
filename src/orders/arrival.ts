import { distanceMeters } from "@/pod/location-check";
import type { LocationPayload } from "@/tracking/fixes";

// El mismo tope que la API: la precisión la declara el teléfono y, sin tope,
// una muy mala dejaría confirmar la llegada desde cualquier parte.
const MAX_ACCURACY_DISCOUNT_M = 100;
const METERS_PER_KM = 1000;

export const TURN_ON_LOCATION_MESSAGE =
  "Turn on location to confirm your arrival";

export type Site = { lat: number; lng: number; address: string };

export type ArrivalCheck =
  { kind: "on-site" } | { kind: "far"; meters: number } | { kind: "unknown" }; // sin permiso o sin posición

export function arrivalCheckOf(
  position: LocationPayload | null,
  site: Site,
  radiusMeters: number,
): ArrivalCheck {
  if (position === null) return { kind: "unknown" };
  const meters = distanceMeters(position, site);
  const discount = Math.min(position.accuracy ?? 0, MAX_ACCURACY_DISCOUNT_M);
  return meters - discount <= radiusMeters
    ? { kind: "on-site" }
    : { kind: "far", meters };
}

export function formatDistance(meters: number): string {
  const rounded = Math.round(meters);
  return rounded < METERS_PER_KM
    ? `${rounded} m`
    : `${(rounded / METERS_PER_KM).toFixed(1)} km`;
}

// Por qué no se puede confirmar la llegada, o null si se puede.
export function arrivalBlockedReason(
  check: ArrivalCheck,
  site: Site,
): string | null {
  switch (check.kind) {
    case "on-site":
      return null;
    case "far":
      return `You're ${formatDistance(check.meters)} from ${site.address}`;
    case "unknown":
      return TURN_ON_LOCATION_MESSAGE;
  }
}
