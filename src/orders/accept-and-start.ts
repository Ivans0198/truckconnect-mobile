import { onlineManager } from "@tanstack/react-query";

import { api } from "@/api/client";
import type { components } from "@/api/schema";
import type {
  AcceptanceBlockReason,
  OrderAcceptance,
} from "@/fatigue/order-acceptance";
import type { FatigueState } from "@/fatigue/types";
import { startTracking } from "@/tracking/tracking";

import {
  classifyResponseFailure,
  offlineFailure,
  type OrderActionError,
} from "./action-error";
import { isInProgress } from "./lifecycle";
import type { OrderStatus } from "./types";

export type AcceptStep = "start-day" | "accept" | "status";

export type AcceptOutcome =
  | { kind: "started" }
  | { kind: "offline" }
  | { kind: "rate-limited"; step: AcceptStep }
  | { kind: "failed"; step: AcceptStep; message: string };

export type AcceptAvailability =
  | { kind: "available"; startsDay: boolean }
  | { kind: "busy" }
  | { kind: "blocked"; reasons: AcceptanceBlockReason[] }
  | { kind: "checking" }
  | { kind: "check-failed" };

type ApiError = components["schemas"]["ApiErrorDto"];

const UNAVAILABLE_MESSAGE = "This order is no longer available to accept.";

function outcomeOf(step: AcceptStep, error: OrderActionError): AcceptOutcome {
  switch (error.kind) {
    case "offline":
      return { kind: "offline" };
    case "rate-limited":
      return { kind: "rate-limited", step };
    case "rejected":
      return { kind: "failed", step, message: error.message };
  }
}

// Un paso: null si salió bien, o el aviso para el conductor. Un fetch que
// lanza (sin respuesta) cuenta como falta de red.
type StepResult = AcceptOutcome | null;

async function runStep(
  step: AcceptStep,
  send: () => Promise<{ response: Response; error?: ApiError }>,
): Promise<StepResult> {
  let result: Awaited<ReturnType<typeof send>>;
  try {
    result = await send();
  } catch {
    return outcomeOf(step, offlineFailure());
  }
  if (result.response.ok) return null;
  return outcomeOf(
    step,
    classifyResponseFailure(result.response.status, result.error),
  );
}

type State = {
  day: FatigueState;
  status: OrderStatus;
  orderNumber: string;
};

// Un fetch que lanza es falta de red: null.
async function fetchBoth(orderId: string) {
  try {
    return await Promise.all([
      api.GET("/fatigue/status"),
      api.GET("/orders/{id}", { params: { path: { id: orderId } } }),
    ]);
  } catch {
    return null;
  }
}

// Lee el estado real antes de decidir qué pasos faltan. Un no-2xx se cuenta
// como el rechazo que es.
async function readState(
  orderId: string,
): Promise<{ state: State } | { outcome: AcceptOutcome }> {
  const both = await fetchBoth(orderId);
  if (both === null) return { outcome: outcomeOf("accept", offlineFailure()) };
  const [fatigue, order] = both;
  if (!fatigue.data) {
    return {
      outcome: outcomeOf(
        "start-day",
        classifyResponseFailure(fatigue.response.status, fatigue.error),
      ),
    };
  }
  if (!order.data) {
    return {
      outcome: outcomeOf(
        "accept",
        classifyResponseFailure(order.response.status, order.error),
      ),
    };
  }
  return {
    state: {
      day: fatigue.data.state,
      status: order.data.status,
      orderNumber: order.data.orderNumber,
    },
  };
}

// "Accept & Start" (research R3): hasta tres pasos en orden, cada uno solo si
// el estado real lo pide. Así un reintento sigue desde el paso que falló sin
// repetir los anteriores y sin guardar nada.
export async function acceptAndStart(orderId: string): Promise<AcceptOutcome> {
  if (!onlineManager.isOnline()) return { kind: "offline" };

  const read = await readState(orderId);
  if ("outcome" in read) return read.outcome;
  const { day, status, orderNumber } = read.state;

  // Ya iba en camino o más allá: otro dispositivo o un reintento lo hizo.
  if (isInProgress(status) && status !== "ACCEPTED") return { kind: "started" };
  if (status !== "ASSIGNED" && status !== "ACCEPTED") {
    return { kind: "failed", step: "accept", message: UNAVAILABLE_MESSAGE };
  }

  if (day === "off_duty") {
    const failure = await runStep("start-day", () =>
      api.POST("/fatigue/start-day"),
    );
    if (failure) return failure;
  }

  if (status === "ASSIGNED") {
    const failure = await runStep("accept", () =>
      api.POST("/orders/{id}/accept", { params: { path: { id: orderId } } }),
    );
    if (failure) return failure;
  }

  const failure = await runStep("status", () =>
    api.POST("/orders/{id}/status", {
      params: { path: { id: orderId } },
      body: { status: "EN_ROUTE_PICKUP" },
    }),
  );
  if (failure) return failure;
  // Sin esperar al hook de las pestañas: la orden ya va en camino. Sin permiso
  // no pasa nada, la orden ya quedó aceptada (FR-030).
  await startTracking({ id: orderId, orderNumber });
  return { kind: "started" };
}

type AvailabilityInput = {
  acceptance: OrderAcceptance;
  dayState: FatigueState | undefined;
  // undefined: la lista de órdenes en curso todavía no llegó.
  otherInProgress: boolean | undefined;
  loadFailed: boolean;
};

// Lo que la barra de abajo del detalle puede ofrecer.
export function acceptAvailabilityOf({
  acceptance,
  dayState,
  otherInProgress,
  loadFailed,
}: AvailabilityInput): AcceptAvailability {
  if (otherInProgress === true) return { kind: "busy" };
  if (acceptance.kind === "blocked") {
    return { kind: "blocked", reasons: acceptance.reasons };
  }
  if (
    acceptance.kind === "unknown" ||
    dayState === undefined ||
    otherInProgress === undefined
  ) {
    return loadFailed ? { kind: "check-failed" } : { kind: "checking" };
  }
  return { kind: "available", startsDay: dayState === "off_duty" };
}
