import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { timeIfOffline } from "@/offline/occurred-at";
import { useQueueStore, enqueue } from "@/offline/queue-store";
import {
  CURRENT_ACCOUNT_KEY,
  fetchCurrentAccount,
} from "@/auth/use-current-account";
import type { LocationPayload } from "@/tracking/fixes";

import { isArrivalStatus, nextStatusOf } from "./lifecycle";
import type { Order } from "./types";

export const NOT_SAVED_MESSAGE = "The change was not saved. Try again.";

type AdvanceOrder = {
  // `location`: la posición del momento del toque, para una llegada.
  advance: (location?: LocationPayload | null) => void;
  // Solo si el cambio no pudo ni guardarse en el teléfono.
  failure: string | null;
};

// Ya está en la cola un cambio de esta orden a ese estado: un segundo toque
// antes de que la pantalla se redibuje no debe repetirlo.
function isQueued(orderId: string, status: string): boolean {
  return useQueueStore
    .getState()
    .actions.some(
      (action) =>
        action.kind === "order-status" &&
        action.orderId === orderId &&
        action.status === status,
    );
}

// Avanza la orden un paso: el cambio se guarda en el teléfono y la pantalla
// avanza al instante; la cola lo manda cuando hay red (US4, regla crítica 3).
// `order` es la orden con los cambios pendientes ya aplicados.
export function useAdvanceOrder(order: Order): AdvanceOrder {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);

  const advance = async (location?: LocationPayload | null): Promise<void> => {
    const next = nextStatusOf(order.status);
    if (next === null || next === "POD") {
      throw new Error(`Order ${order.id} has no status to advance to`);
    }
    if (isQueued(order.id, next)) return;
    const tappedAt = new Date().toISOString();
    try {
      // La cuenta guardada llega ya en la caché: sin red alcanza igual.
      const account = await queryClient.ensureQueryData({
        queryKey: CURRENT_ACCOUNT_KEY,
        queryFn: fetchCurrentAccount,
      });
      if (isQueued(order.id, next)) return;
      enqueue(
        {
          kind: "order-status",
          orderId: order.id,
          status: next,
          ...(isArrivalStatus(next) && location ? { location } : {}),
          ...timeIfOffline(
            { driverId: account.id, orderId: order.id },
            useQueueStore.getState().actions,
            tappedAt,
          ),
        },
        account.id,
      );
      setFailure(null);
    } catch (error) {
      console.error("The status change could not be queued", error);
      setFailure(NOT_SAVED_MESSAGE);
    }
  };

  return { advance: (location) => void advance(location), failure };
}
