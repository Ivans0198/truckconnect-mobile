import type { LocationPermission } from "./permissions";

// La web no sigue la posición: sin permiso que explicar ni que pedir.
export function getLocationPermission(): Promise<LocationPermission> {
  return Promise.resolve("unavailable");
}

export function requestLocationPermissions(): Promise<LocationPermission> {
  return Promise.resolve("unavailable");
}

export function getBackgroundPermission(): Promise<LocationPermission> {
  return Promise.resolve("unavailable");
}
