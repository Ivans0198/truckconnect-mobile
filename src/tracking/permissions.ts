import * as Location from "expo-location";

export type LocationPermission =
  "undetermined" | "granted" | "denied" | "unavailable";

// El permiso de primer plano es el que decide si hay que explicar antes de
// pedir; el de segundo plano se pide justo después, en la misma pantalla.
export async function getLocationPermission(): Promise<LocationPermission> {
  const { status } = await Location.getForegroundPermissionsAsync();
  return status;
}

// Primer plano y, si lo dieron, segundo plano (en Android 11+ el segundo
// lleva a los ajustes). Un permiso negado, o un pedido que el sistema no puede
// mostrar, no frena a quien llama: aceptar una orden no depende de esto.
export async function requestLocationPermissions(): Promise<LocationPermission> {
  try {
    const foreground = await Location.requestForegroundPermissionsAsync();
    if (foreground.status !== "granted") return foreground.status;
    const background = await Location.requestBackgroundPermissionsAsync();
    return background.status;
  } catch {
    return "denied";
  }
}

// El permiso que decide si el seguimiento puede correr con la app en segundo
// plano. Lo lee la fila de Profile y el aviso de la orden activa.
export async function getBackgroundPermission(): Promise<LocationPermission> {
  const { status } = await Location.getBackgroundPermissionsAsync();
  return status;
}
