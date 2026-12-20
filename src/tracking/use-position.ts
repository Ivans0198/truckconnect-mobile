import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";

import { watchPosition, type PositionReading } from "./watch-position";

// La posición actual mientras `enabled`: undefined hasta saber algo. Al volver
// al frente se vuelve a mirar (el conductor pudo cambiar los ajustes), y
// `refresh` lo hace tras pedir el permiso.
export function usePosition(enabled: boolean): {
  reading: PositionReading | undefined;
  refresh: () => void;
} {
  const [reading, setReading] = useState<PositionReading>();
  const [attempt, setAttempt] = useState(0);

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
        if (!isStale()) setReading(next);
      }).then((remove) => {
        if (isStale()) remove();
        else stop = remove;
      });
    };
    watch();
    const subscription = AppState.addEventListener("change", (status) => {
      if (status !== "active") return;
      // El teléfono pudo moverse mientras tanto: la lectura vieja no vale.
      setReading(undefined);
      watch();
    });
    return () => {
      isCurrent = false;
      stop?.();
      subscription.remove();
    };
  }, [enabled, attempt]);

  // Al dejar de mirar, la lectura envejece: la siguiente llegada es a otro
  // sitio y no puede juzgarse con la de este.
  useEffect(() => {
    if (!enabled) return undefined;
    return () => setReading(undefined);
  }, [enabled]);

  const refresh = useCallback(() => setAttempt((count) => count + 1), []);

  return { reading: enabled ? reading : undefined, refresh };
}
