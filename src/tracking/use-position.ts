import { useEffect, useState } from "react";
import { AppState } from "react-native";

import type { LocationPayload } from "./fixes";
import { watchPosition } from "./watch-position";

// La posición actual mientras `enabled`: undefined hasta la primera lectura,
// null sin permiso o sin posición. Al volver al frente se vuelve a mirar: el
// conductor pudo activar la ubicación en los ajustes.
export function usePosition(
  enabled: boolean,
): LocationPayload | null | undefined {
  const [position, setPosition] = useState<LocationPayload | null>();

  useEffect(() => {
    if (!enabled) return undefined;
    let isCurrent = true;
    let generation = 0;
    let stop: (() => void) | null = null;
    const watch = (): void => {
      stop?.();
      stop = null;
      generation += 1;
      const mine = generation;
      const isStale = (): boolean => !isCurrent || mine !== generation;
      void watchPosition((next) => {
        if (!isStale()) setPosition(next);
      }).then((remove) => {
        if (isStale()) remove();
        else stop = remove;
      });
    };
    watch();
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") watch();
    });
    return () => {
      isCurrent = false;
      stop?.();
      subscription.remove();
    };
  }, [enabled]);

  return enabled ? position : undefined;
}
