import type { ApiFailure } from "@/api/api-failure";
import { useCurrentAccount } from "@/auth/use-current-account";
import { applyPendingChanges, type OrderWithPending } from "@/offline/pending";
import { usePendingActions } from "@/offline/queue-store";
import { viewStateOf } from "@/ui/states/view-state";
import {
  OrderUnavailableError,
  orderViewState,
  useOrder,
} from "@/orders/queries";

type PodOrderState =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "error"; failure: ApiFailure; retry: () => void }
  | { kind: "ready"; order: OrderWithPending; driverId: string };

// La orden con los cambios pendientes de la cola aplicados y el conductor al
// que pertenece el borrador: lo que el flujo del POD necesita para decidir.
export function usePodOrder(orderId: string): PodOrderState {
  const order = useOrder(orderId);
  const account = useCurrentAccount();
  const driverId = account.data?.id;
  const pending = usePendingActions(driverId);

  const orderState = orderViewState(order);
  const accountState = viewStateOf(account, () => false);

  if (orderState.status === "error") {
    return orderState.failure instanceof OrderUnavailableError
      ? { kind: "unavailable" }
      : {
          kind: "error",
          failure: orderState.failure,
          retry: () => void order.refetch({ cancelRefetch: false }),
        };
  }
  if (accountState.status === "error") {
    return {
      kind: "error",
      failure: accountState.failure,
      retry: () => void account.refetch({ cancelRefetch: false }),
    };
  }
  if (orderState.status !== "ready" || driverId === undefined) {
    return { kind: "loading" };
  }
  return {
    kind: "ready",
    order: applyPendingChanges(orderState.data, pending),
    driverId,
  };
}
