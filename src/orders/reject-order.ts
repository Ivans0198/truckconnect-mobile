import {
  onlineManager,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { UseMutationResult } from "@tanstack/react-query";

import { api } from "@/api/client";

import {
  classifyResponseFailure,
  OrderActionFailed,
  offlineFailure,
} from "./action-error";
import type { OrderActionError } from "./action-error";
import { ORDERS_KEY } from "./queries";

// Sin respuesta del servidor el rechazo no se registró: se lee como falta de red.
async function sendReject(orderId: string, reason: string) {
  try {
    return await api.POST("/orders/{id}/reject", {
      params: { path: { id: orderId } },
      body: { reason },
    });
  } catch {
    throw new OrderActionFailed(offlineFailure());
  }
}

async function postReject(orderId: string, reason: string): Promise<void> {
  if (!onlineManager.isOnline()) throw new OrderActionFailed(offlineFailure());
  const result = await sendReject(orderId, reason);
  if (result.response.ok) return;
  throw new OrderActionFailed(
    classifyResponseFailure(result.response.status, result.error),
  );
}

// Sin reintentos ni cola: el back valida la asignación en el momento, y un
// rechazo que llega tarde la daría por buena sobre otra orden (FR-014).
export function useRejectOrder(
  orderId: string,
): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) => postReject(orderId, reason),
    retry: 0,
    // Sin red hay que decirlo, no dejar el pedido en pausa.
    networkMode: "always",
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ORDERS_KEY });
    },
  });
}

export function rejectErrorOf(error: Error | null): OrderActionError | null {
  return error instanceof OrderActionFailed ? error.error : null;
}
