import type { QueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import type { components } from "@/api/schema";
import { EVIDENCE_REQUIRED_MESSAGE } from "@/evidence/constants";
import { formatDistance } from "@/orders/arrival";
import {
  isAtOrAfter,
  previousStatusOf,
  siteOf,
  tripStepOf,
} from "@/orders/lifecycle";
import { fetchOrder, OrderUnavailableError, orderKey } from "@/orders/queries";
import type { Order } from "@/orders/types";
import { lastKnownLocation } from "@/tracking/tracking";

import { classifyResult } from "./drain";
import { sendWithOccurredAt } from "./occurred-at";
import type { QueuedAction, QueueNotice, SendResult, Sender } from "./types";

type StatusAction = Extract<QueuedAction, { kind: "order-status" }>;
type ArrivalRejection = components["schemas"]["ArrivalErrorDto"];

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

// Una llegada lleva la posición del toque; el resto, la última conocida al
// mandarse, si hay una (FR-019).
function statusBody(action: StatusAction) {
  const location = action.location ?? lastKnownLocation();
  return location === null
    ? { status: action.status }
    : { status: action.status, location };
}

function arrivalNoticeFor(
  action: StatusAction,
  order: Order,
  rejection: ArrivalRejection,
): QueueNotice {
  const site = siteOf(
    order,
    action.status === "AT_PICKUP" ? "pickup" : "delivery",
  );
  if (rejection.code === "PICKUP_EVIDENCE_REQUIRED") {
    return {
      subject: "order",
      orderId: action.orderId,
      orderNumber: order.orderNumber,
      message: `Order ${order.orderNumber} was not updated. ${EVIDENCE_REQUIRED_MESSAGE}`,
    };
  }
  const reason =
    rejection.code === "LOCATION_REQUIRED"
      ? "Your location is required to confirm the arrival. Turn on location and try again."
      : rejection.distanceMeters === undefined
        ? "You're too far from the site."
        : `You're ${formatDistance(rejection.distanceMeters)} from ${site.address}, too far from the site.`;
  return {
    subject: "order",
    orderId: action.orderId,
    orderNumber: order.orderNumber,
    message: `Order ${order.orderNumber} was not updated. ${reason}`,
  };
}

function arrivalRejectionOf(error: unknown): ArrivalRejection | null {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return null;
  }
  const { code } = error;
  return code === "LOCATION_REQUIRED" ||
    code === "TOO_FAR_FROM_SITE" ||
    code === "PICKUP_EVIDENCE_REQUIRED"
    ? (error as ArrivalRejection)
    : null;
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
    return resolveRejection(
      action,
      queryClient,
      arrivalRejectionOf(response.error),
    );
  };
}

async function resolveRejection(
  action: StatusAction,
  queryClient: QueryClient,
  arrival: ArrivalRejection | null,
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
  // El motivo de la llegada solo vale si la orden sigue donde estaba: si la
  // oficina la canceló o la movió, eso es lo que el conductor debe leer.
  const notice =
    arrival !== null && real.status === previousStatusOf(action.status)
      ? arrivalNoticeFor(action, real, arrival)
      : noticeFor(action, real);
  return { kind: "rejected", notice, order: real };
}
