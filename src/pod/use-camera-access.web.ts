import { useState } from "react";

import type { CameraAccess } from "./use-camera-access";

type WebCameraStatus = CameraAccess["status"];

// En Expo web el visor es una foto fija (pod-camera.web.tsx): no hay permiso
// que pedir. Para que Playwright y el ui-reviewer vean la explicación previa
// y la cámara negada (FR-030), un test fija el estado antes de cargar la
// página: `globalThis.__truckconnectCamera = { permission }`. "Continue" en la
// explicación concede el permiso, como lo haría el sistema.
export type WebCameraOverride = { permission?: WebCameraStatus };

function override(): WebCameraStatus {
  const scope = globalThis as { __truckconnectCamera?: WebCameraOverride };
  return scope.__truckconnectCamera?.permission ?? "granted";
}

export function useCameraAccess(): CameraAccess {
  const [status, setStatus] = useState<WebCameraStatus>(override);
  return { status, request: () => setStatus("granted") };
}
