import {
  onlineManager,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useRef } from "react";

import { api } from "@/api/client";

import {
  classifyResponseFailure,
  offlineFailure,
  type OrderActionError,
} from "./action-error";
import { nextStatusOf, type TripStatus } from "./lifecycle";
import { ORDERS_KEY, orderKey } from "./queries";
import type { Order } from "./types";

// Lo que la pantalla muestra al terminar un cambio: avanzó, o por qué no.
export type AdvanceResult =
  { kind: "advanced" } | { kind: "failed"; error: OrderActionError };

function requestStatus(orderId: string, status: TripStatus) {
  return api.POST("/orders/{id}/status", {
    params: { path: { id: orderId } },
    body: { status },
  });
}

type StatusResponse = Awaited<ReturnType<typeof requestStatus>>;

// Un fetch que lanza no llegó al servidor: se lee como falta de red.
async function sendStatus(
  orderId: string,
  status: TripStatus,
): Promise<StatusResponse | null> {
  try {
    return await requestStatus(orderId, status);
  } catch {
    return null;
  }
}

const UNEXPECTED_FAILURE: AdvanceResult = {
  kind: "failed",
  error: { kind: "rejected", message: "Something went wrong. Try again." },
};

type Sent = { result: AdvanceResult; order?: Order };

// Un paso del ciclo. La cola offline llega con US4: aquí, sin red, se avisa.
async function postNextStatus(order: Order): Promise<Sent> {
  const next = nextStatusOf(order.status);
  if (next === null || next === "POD") {
    throw new Error(`Order ${order.id} has no status to advance to`);
  }
  if (!onlineManager.isOnline()) {
    return { result: { kind: "failed", error: offlineFailure() } };
  }
  const response = await sendStatus(order.id, next);
  if (response === null) {
    return { result: { kind: "failed", error: offlineFailure() } };
  }
  if (response.data)
    return { result: { kind: "advanced" }, order: response.data };
  return {
    result: {
      kind: "failed",
      error: classifyResponseFailure(response.response.status, response.error),
    },
  };
}

type AdvanceOrder = {
  advance: () => void;
  isPending: boolean;
  result: AdvanceResult | undefined;
};

// Avanza la orden un paso. Un segundo toque mientras el primero viaja no manda
// otro cambio: dos pasos seguidos saltarían uno que el conductor no hizo.
export function useAdvanceOrder(order: Order): AdvanceOrder {
  const queryClient = useQueryClient();
  const isSending = useRef(false);
  const mutation = useMutation({
    mutationFn: () => postNextStatus(order),
    retry: 0,
    // Sin red hay que decirlo, no dejar el cambio en pausa.
    networkMode: "always",
    onSuccess: ({ order: updated }) => {
      // La orden que devuelve el back se guarda ya: un toque antes de que
      // termine la relectura no vuelve a pedir el paso anterior.
      if (updated) queryClient.setQueryData(orderKey(order.id), updated);
    },
    // Aunque el back rechace, lo que se ve tiene que ponerse al día.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ORDERS_KEY });
    },
  });

  const advance = (): void => {
    if (isSending.current) return;
    isSending.current = true;
    mutation.mutate(undefined, {
      onSettled: () => {
        isSending.current = false;
      },
    });
  };

  return {
    advance,
    isPending: mutation.isPending,
    result: mutation.isError ? UNEXPECTED_FAILURE : mutation.data?.result,
  };
}
