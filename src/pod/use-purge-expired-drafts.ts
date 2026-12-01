import { useEffect } from "react";
import { AppState } from "react-native";

import { purgeExpiredDrafts, usePodDraftsHydrated } from "./draft-store";

// Borra los borradores rechazados que ya vencieron: al leerse el archivo de
// borradores y cada vez que la app vuelve al frente (FR-028).
export function usePurgeExpiredDrafts(): void {
  const isHydrated = usePodDraftsHydrated();

  useEffect(() => {
    if (!isHydrated) return undefined;
    void purgeExpiredDrafts(Date.now());
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") void purgeExpiredDrafts(Date.now());
    });
    return () => subscription.remove();
  }, [isHydrated]);
}
