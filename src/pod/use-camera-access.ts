import { useCameraPermissions } from "expo-camera";

export type CameraAccess = {
  status: "loading" | "undetermined" | "denied" | "granted";
  request: () => void;
};

// El permiso de la cámara en el teléfono, en los cuatro estados que la
// pantalla distingue.
export function useCameraAccess(): CameraAccess {
  const [permission, requestPermission] = useCameraPermissions();
  return {
    status: permission === null ? "loading" : permission.status,
    request: () => void requestPermission(),
  };
}
