import { useEffect, useState } from "react";
import { AppState } from "react-native";

import {
  getBackgroundPermission,
  type LocationPermission,
} from "./permissions";

// El permiso de segundo plano, o null mientras se lee. Se vuelve a leer cuando
// la app vuelve al frente: el conductor pudo cambiarlo en los ajustes.
export function useBackgroundPermission(): LocationPermission | null {
  const [permission, setPermission] = useState<LocationPermission | null>(null);

  useEffect(() => {
    let isCurrent = true;
    const read = (): void => {
      void getBackgroundPermission().then((next) => {
        if (isCurrent) setPermission(next);
      });
    };
    read();
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") read();
    });
    return () => {
      isCurrent = false;
      subscription.remove();
    };
  }, []);

  return permission;
}
