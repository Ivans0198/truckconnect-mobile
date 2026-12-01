import * as Location from "expo-location";

import { toLocationPayload, type LocationPayload } from "@/tracking/fixes";
import { getLocationPermission } from "@/tracking/permissions";
import { lastKnownLocation } from "@/tracking/tracking";

// La posición del teléfono para el POD, sin pedir nada nuevo (R10): la última
// del seguimiento o, si el permiso ya está dado, la última que conoce el
// sistema. Sin permiso o sin posición, `null`.
export async function podLocation(): Promise<LocationPayload | null> {
  const tracked = lastKnownLocation();
  if (tracked !== null) return tracked;
  try {
    if ((await getLocationPermission()) !== "granted") return null;
    const known = await Location.getLastKnownPositionAsync();
    return known === null ? null : toLocationPayload(known, null);
  } catch (cause) {
    console.error("The last known position could not be read", cause);
    return null;
  }
}
