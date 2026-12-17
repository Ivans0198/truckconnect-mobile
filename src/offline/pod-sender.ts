import type { QueryClient } from "@tanstack/react-query";

import { POD_REJECTED_DRAFT_RETENTION_DAYS } from "@/pod/constants";
import { discardPodFiles } from "@/pod/pod-files";
import { sendPod } from "@/pod/send-pod";
import {
  fetchOrder,
  ORDERS_KEY,
  OrderUnavailableError,
  orderKey,
} from "@/orders/queries";
import type { Order } from "@/orders/types";

import { occurredAtOf } from "./occurred-at";
import { useQueueStore } from "./queue-store";
import type { QueuedAction, QueueNotice, SendResult, Sender } from "./types";

type PodAction = Extract<QueuedAction, { kind: "pod" }>;

const SENT_AGAIN_HINT = "Open the order to send it again.";

// "AT_DELIVERY" se lee "at delivery".
function statusText(status: Order["status"]): string {
  return status.toLowerCase().replaceAll("_", " ");
}

function endWithPeriod(text: string): string {
  return text.endsWith(".") ? text : `${text}.`;
}

// El aviso de un POD que el back no aceptó. Con la orden en AT_DELIVERY el
// conductor puede enviarlo de nuevo; si no, se le dice qué pasó y que la foto
// y la firma se guardan unos días.
function noticeFor(
  action: PodAction,
  order: Order | null,
  knownNumber: string | undefined,
): QueueNotice {
  const orderNumber = order?.orderNumber ?? knownNumber ?? action.orderId;
  if (order?.status === "AT_DELIVERY") {
    return {
      subject: "order",
      orderId: action.orderId,
      orderNumber,
      message: `Order ${orderNumber}: your proof of delivery was not accepted. ${SENT_AGAIN_HINT}`,
    };
  }
  const reason =
    order === null
      ? "is no longer assigned to you."
      : order.status === "CANCELLED"
        ? endWithPeriod(
            `was cancelled${order.cancellationReason ? `: ${order.cancellationReason}` : ""}`,
          )
        : `is now ${statusText(order.status)}.`;
  return {
    subject: "order",
    orderId: action.orderId,
    orderNumber,
    message: `Order ${orderNumber} ${reason} Your proof of delivery was not sent. The photo and signature are kept on this phone for ${POD_REJECTED_DRAFT_RETENTION_DAYS} days.`,
  };
}

// Con el POD registrado la evidencia ya está en el back: se borra del teléfono.
async function finish(
  action: PodAction,
  queryClient: QueryClient,
  order: Order | null,
): Promise<SendResult> {
  if (order !== null) queryClient.setQueryData(orderKey(action.orderId), order);
  void queryClient.invalidateQueries({ queryKey: ORDERS_KEY });
  try {
    await discardPodFiles(action);
  } catch (cause) {
    // Un archivo que no se borra no cambia que la entrega ya se registró.
    console.error("The POD files could not be deleted after sending", cause);
  }
  return { kind: "done" };
}

// Cada clave se guarda en la cola apenas su archivo sube: un reintento no
// vuelve a subirlo (research R7).
function keepKeys(action: PodAction, keys: PodAction["keys"]): void {
  useQueueStore.getState().patch(action.id, { keys });
}

function storedKeys(action: PodAction): PodAction["keys"] {
  const stored = useQueueStore
    .getState()
    .actions.find((candidate) => candidate.id === action.id);
  return stored?.kind === "pod" ? stored.keys : action.keys;
}

// Sender de `kind: "pod"`. Un rechazo no se descarta a ciegas: si la orden ya
// está DELIVERED con su POD, el envío cuenta como hecho (R8); si no, el
// conductor recibe un aviso y el POD vuelve a ser su borrador.
export function createPodSender(queryClient: QueryClient): Sender<"pod"> {
  return async (action) => {
    let result;
    try {
      result = await sendPod(
        {
          ...action,
          keys: storedKeys(action),
          occurredAt: occurredAtOf(action),
        },
        {
          onKey: (asset, key) =>
            keepKeys(action, { ...storedKeys(action), [asset]: key }),
        },
      );
    } catch (cause) {
      // Un archivo que falta del disco no se arregla reintentando, pero el POD
      // no se descarta: queda en la cola hasta que una persona lo vea.
      console.error(`The queued POD ${action.id} could not be sent`, cause);
      return { kind: "retry" };
    }
    if (result.kind === "done") {
      return finish(action, queryClient, result.order);
    }
    if (result.kind === "retry") {
      keepKeys(action, result.keys);
      return { kind: "retry" };
    }
    return resolveRejection(action, queryClient);
  };
}

async function resolveRejection(
  action: PodAction,
  queryClient: QueryClient,
): Promise<SendResult> {
  const known = queryClient.getQueryData<Order>(orderKey(action.orderId));
  let real: Order;
  try {
    real = await fetchOrder(action.orderId);
  } catch (error) {
    if (error instanceof OrderUnavailableError) {
      return {
        kind: "rejected",
        notice: noticeFor(action, null, known?.orderNumber),
        order: null,
      };
    }
    return { kind: "retry" };
  }
  queryClient.setQueryData(orderKey(action.orderId), real);
  if (real.status === "DELIVERED" && real.pod != null) {
    return finish(action, queryClient, null);
  }
  return {
    kind: "rejected",
    notice: noticeFor(action, real, undefined),
    order: real,
  };
}
