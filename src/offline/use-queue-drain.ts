import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";

import { useCurrentAccount } from "@/auth/use-current-account";
import { ORDERS_KEY } from "@/orders/queries";
import type { Order } from "@/orders/types";

import { cancelDrain, drainQueue } from "./drain";
import { restoreRejectedPod } from "@/pod/draft-store";

import { createOrderStatusSender } from "./order-status-sender";
import { createPodSender } from "./pod-sender";
import { useQueueStore } from "./queue-store";
import type { QueuedAction } from "./types";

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
      },
      isOnline: () => onlineManager.isOnline(),
      onSettled: () =>
        void queryClient.invalidateQueries({ queryKey: ORDERS_KEY }),
      // Un POD que sale de la cola sin registrarse vuelve a ser el borrador.
      onDropped: (actions: QueuedAction[], order: Order | null) => {
        for (const action of actions) {
          if (action.kind === "pod") restoreRejectedPod(action, order);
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
