import type { QueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import { isAtOrAfter, previousStatusOf, tripStepOf } from "@/orders/lifecycle";
import { fetchOrder, OrderUnavailableError, orderKey } from "@/orders/queries";
import type { Order } from "@/orders/types";
import { lastKnownLocation } from "@/tracking/tracking";

import { classifyResult } from "./drain";
import { sendWithOccurredAt } from "./occurred-at";
import type { QueuedAction, QueueNotice, SendResult, Sender } from "./types";

type StatusAction = Extract<QueuedAction, { kind: "order-status" }>;

function noticeFor(action: StatusAction, order: Order | null): QueueNotice {
  if (order === null) {
    return {
      subject: "order",
      orderId: action.orderId,
      orderNumber: action.orderId,
      message:
        "This order is no longer available. Your last changes were not sent.",
    };
  }
  // La orden no avanzó: el servidor rechazó el cambio por otra causa (p. ej.
  // un 400 de validación), no es un conflicto de estado.
  if (order.status === previousStatusOf(action.status)) {
    return {
      subject: "order",
      orderId: action.orderId,
      orderNumber: order.orderNumber,
      message: `Order ${order.orderNumber} could not be updated: the change was not saved. Try again.`,
    };
  }
  const reason =
    order.status === "CANCELLED"
      ? `was cancelled${order.cancellationReason ? `: ${order.cancellationReason}` : "."}`
      : `is now ${(tripStepOf(order.status)?.label ?? order.status).toLowerCase()}, so your change did not apply.`;
  return {
    subject: "order",
    orderId: action.orderId,
    orderNumber: order.orderNumber,
    message: `Order ${order.orderNumber} ${reason} Your last changes were not sent.`,
  };
}

// FR-019: el cambio lleva la última posición conocida, si hay una.
function statusBody(action: StatusAction) {
  const location = lastKnownLocation();
  return location === null
    ? { status: action.status }
    : { status: action.status, location };
}

// Sender de `kind: "order-status"`. Un 4xx definitivo no se descarta a ciegas:
// si la orden ya está en el estado pedido o más allá (paso repetido), el
// cambio se da por bueno; si no, el conductor recibe un aviso.
export function createOrderStatusSender(
  queryClient: QueryClient,
): Sender<"order-status"> {
  return async (action) => {
    let response;
    try {
      const body = statusBody(action);
      response = await sendWithOccurredAt(action.occurredAt, (time) =>
        api.POST("/orders/{id}/status", {
          params: { path: { id: action.orderId } },
          body: { ...body, ...time },
        }),
      );
    } catch {
      // Un fetch que lanza no llegó al servidor: se lee como falta de red.
      return { kind: "retry", offline: true };
    }
    if (response.data) {
      queryClient.setQueryData(orderKey(action.orderId), response.data);
      return { kind: "done" };
    }
    const verdict = classifyResult({
      kind: "response",
      status: response.response.status,
    });
    if (verdict !== "rejected") return { kind: verdict };
    return resolveRejection(action, queryClient);
  };
}

async function resolveRejection(
  action: StatusAction,
  queryClient: QueryClient,
): Promise<SendResult> {
  let real: Order;
  try {
    real = await fetchOrder(action.orderId);
  } catch (error) {
    if (error instanceof OrderUnavailableError) {
      return { kind: "rejected", notice: noticeFor(action, null), order: null };
    }
    return { kind: "retry" };
  }
  queryClient.setQueryData(orderKey(action.orderId), real);
  if (isAtOrAfter(real.status, action.status)) return { kind: "done" };
  return { kind: "rejected", notice: noticeFor(action, real), order: real };
}
