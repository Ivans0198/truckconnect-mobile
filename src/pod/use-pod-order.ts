import { useCurrentAccount } from "@/auth/use-current-account";
import { applyPendingChanges, type OrderWithPending } from "@/offline/pending";
import { usePendingActions } from "@/offline/queue-store";
import { OrderUnavailableError, useOrder } from "@/orders/queries";

type PodOrderState =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "error"; retry: () => void }
  | { kind: "ready"; order: OrderWithPending; driverId: string };

// La orden con los cambios pendientes de la cola aplicados y el conductor al
// que pertenece el borrador: lo que el flujo del POD necesita para decidir.
export function usePodOrder(orderId: string): PodOrderState {
  const order = useOrder(orderId);
  const account = useCurrentAccount();
  const driverId = account.data?.id;
  const pending = usePendingActions(driverId);

  if (order.isError) {
    return order.error instanceof OrderUnavailableError
      ? { kind: "unavailable" }
      : { kind: "error", retry: () => void order.refetch() };
  }
  if (account.isError) {
    return { kind: "error", retry: () => void account.refetch() };
  }
  if (!order.data || driverId === undefined) return { kind: "loading" };
  return {
    kind: "ready",
    order: applyPendingChanges(order.data, pending),
    driverId,
  };
}
