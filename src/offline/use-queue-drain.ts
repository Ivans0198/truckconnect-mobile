import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";

import { useCurrentAccount } from "@/auth/use-current-account";
import { ORDERS_KEY } from "@/orders/queries";
import type { Order } from "@/orders/types";
import { discardEvidenceFile } from "@/evidence/evidence-files";
import { restoreRejectedIncident } from "@/incidents/draft-store";
import { restoreRejectedPod } from "@/pod/draft-store";

import { cancelDrain, drainQueue } from "./drain";
import { createEvidenceSender } from "./evidence-sender";
import { createIncidentSender } from "./incident-sender";
import { createOrderStatusSender } from "./order-status-sender";
import { createPodSender } from "./pod-sender";
import { useQueueStore } from "./queue-store";
import type { QueuedAction } from "./types";

const REJECTED_FALLBACK = "The report was not accepted.";

// Manda la cola del conductor de la sesión. Dispara el drenado al montar (el
// mismo conductor vuelve a entrar), al encolar, al volver la red y al volver
// la app al frente; el temporizador de reintento lo arma el propio drenado.
export function useQueueDrain(): void {
  const queryClient = useQueryClient();
  const driverId = useCurrentAccount().data?.id;

  useEffect(() => {
    if (driverId === undefined) return undefined;
    const deps = {
      driverId,
      senders: {
        "order-status": createOrderStatusSender(queryClient),
        pod: createPodSender(queryClient),
        incident: createIncidentSender(queryClient),
        evidence: createEvidenceSender(queryClient),
      },
      isOnline: () => onlineManager.isOnline(),
      onSettled: () =>
        void queryClient.invalidateQueries({ queryKey: ORDERS_KEY }),
      // Un POD o un incidente que sale de la cola sin registrarse vuelve a ser
      // el borrador.
      onDropped: (
        actions: QueuedAction[],
        order: Order | null,
        message?: string,
      ) => {
        for (const action of actions) {
          if (action.kind === "evidence") discardEvidenceFile(action.file.uri);
          if (action.kind === "pod") restoreRejectedPod(action, order);
          if (action.kind === "incident") {
            restoreRejectedIncident(action, message ?? REJECTED_FALLBACK);
          }
        }
      },
    };
    const run = (): void => void drainQueue(deps);

    run();
    const unsubscribeStore = useQueueStore.subscribe((state, previous) => {
      if (state.actions.length > previous.actions.length) run();
    });
    const unsubscribeOnline = onlineManager.subscribe((isOnline) => {
      if (isOnline) run();
    });
    const appState = AppState.addEventListener("change", (status) => {
      if (status === "active") run();
    });
    return () => {
      unsubscribeStore();
      unsubscribeOnline();
      appState.remove();
      cancelDrain();
    };
  }, [driverId, queryClient]);
}
