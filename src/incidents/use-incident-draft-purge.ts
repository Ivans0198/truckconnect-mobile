import { useEffect } from "react";
import { AppState } from "react-native";

import {
  purgeExpiredIncidentDrafts,
  useIncidentDraftsHydrated,
  useIncidentDraftStore,
} from "./draft-store";

// Borra los borradores rechazados vencidos al leerse el archivo y cada vez que
// la app vuelve al frente. El que está abierto en el formulario se respeta: se
// lee en el momento de purgar, no al montar (research R15).
export function useIncidentDraftPurge(): void {
  const isHydrated = useIncidentDraftsHydrated();

  useEffect(() => {
    if (!isHydrated) return undefined;
    const purge = (): void =>
      void purgeExpiredIncidentDrafts(Date.now(), {
        keep: useIncidentDraftStore.getState().openDraftId,
      });
    purge();
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") purge();
    });
    return () => subscription.remove();
  }, [isHydrated]);
}
