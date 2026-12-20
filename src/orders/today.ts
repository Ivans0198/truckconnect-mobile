import type { FatigueState } from "@/fatigue/types";
import { applyPendingChanges } from "@/offline/pending";
import type { QueuedAction } from "@/offline/types";

import { isInProgress } from "./lifecycle";
import { isKnownStatus } from "./order-status-label";
import type { Order } from "./types";

export type OrderBadge =
  | "next-up"
  | "scheduled"
  | "in-progress"
  | "delivered"
  | "cancelled"
  | "unknown"; // un estado que el contrato no declara (C-1)

export type TodayOrder = {
  order: Order;
  badge: OrderBadge;
  hasPendingSync: boolean;
};

export type DayCard =
  | {
      kind: "ready";
      orderCount: number;
      firstPickup: { at: string; suburb: string } | null;
    }
  // abre la orden activa; `isDayStarted` decide el aviso aparte
  | { kind: "in-progress"; order: Order; isDayStarted: boolean }
  | { kind: "next"; order: Order } // abre el detalle
  | { kind: "done" }; // día empezado, nada pendiente

function byPickupStart(a: Order, b: Order): number {
  return (
    Date.parse(a.pickupWindowStart) - Date.parse(b.pickupWindowStart) ||
    a.orderNumber.localeCompare(b.orderNumber)
  );
}

function isFinished(order: Order): boolean {
  return order.status === "DELIVERED" || order.status === "CANCELLED";
}

// Une las órdenes de hoy con las en curso (de cualquier día) sin repetir ids,
// las ordena por inicio de la ventana de pickup y pone la etiqueta de cada una.
// "Next up" es la primera que no está entregada, cancelada ni en curso.
export function buildTodayList(
  today: readonly Order[],
  inProgress: readonly Order[],
  pending: readonly QueuedAction[] = [],
): TodayOrder[] {
  const byId = new Map<string, Order>();
  for (const order of [...today, ...inProgress]) byId.set(order.id, order);
  // Cada orden con su último cambio pendiente aplicado: Home muestra el
  // estado local del conductor, no el que el back todavía no recibió.
  const applied = [...byId.values()]
    .map((order) => {
      const { hasPendingSync, status } = applyPendingChanges(order, pending);
      return { order: { ...order, status }, hasPendingSync };
    })
    .sort((a, b) => byPickupStart(a.order, b.order));

  let nextUpTaken = false;
  return applied.map(({ order, hasPendingSync }): TodayOrder => {
    const entry = (badge: OrderBadge): TodayOrder => ({
      order,
      badge,
      hasPendingSync,
    });
    if (!isKnownStatus(order.status)) return entry("unknown");
    if (order.status === "DELIVERED") return entry("delivered");
    if (order.status === "CANCELLED") return entry("cancelled");
    if (isInProgress(order.status)) return entry("in-progress");
    if (nextUpTaken) return entry("scheduled");
    nextUpTaken = true;
    return entry("next-up");
  });
}

// La orden en curso más antigua por inicio de pickup (con dos en curso, la
// que lleva más tiempo abierta).
export function activeOrderOf(list: readonly TodayOrder[]): Order | null {
  return list.find((entry) => entry.badge === "in-progress")?.order ?? null;
}

// Lo que dice la tarjeta "Your day". Una orden en curso va primero, con el día
// empezado o no. Sin ella y sin empezar el día es `ready`, también sin órdenes:
// el conductor puede empezar igual.
export function dayCardFor(
  state: FatigueState,
  list: readonly TodayOrder[],
): DayCard {
  const isDayStarted = state !== "off_duty";
  const active = activeOrderOf(list);
  if (active) return { kind: "in-progress", order: active, isDayStarted };
  if (!isDayStarted) {
    const first = list.find((entry) => !isFinished(entry.order))?.order;
    return {
      kind: "ready",
      orderCount: list.length,
      firstPickup: first
        ? { at: first.pickupWindowStart, suburb: first.pickupSuburb }
        : null,
    };
  }
  const next = list.find((entry) => entry.badge === "next-up")?.order;
  return next ? { kind: "next", order: next } : { kind: "done" };
}
