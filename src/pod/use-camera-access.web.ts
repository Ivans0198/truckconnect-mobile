import type { CameraAccess } from "./use-camera-access";

// En Expo web el visor es una foto fija (pod-camera.web.tsx): no hay permiso
// que pedir.
export function useCameraAccess(): CameraAccess {
  return { status: "granted", request: () => undefined };
}
