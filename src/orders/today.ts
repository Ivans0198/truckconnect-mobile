import type { FatigueState } from "@/fatigue/types";

import { isInProgress } from "./lifecycle";
import type { Order } from "./types";

export type OrderBadge =
  "next-up" | "scheduled" | "in-progress" | "delivered" | "cancelled";

export type TodayOrder = { order: Order; badge: OrderBadge };

export type DayCard =
  | {
      kind: "ready";
      orderCount: number;
      firstPickup: { at: string; suburb: string } | null;
    }
  | { kind: "in-progress"; order: Order } // abre la orden activa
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
): TodayOrder[] {
  const byId = new Map<string, Order>();
  for (const order of [...today, ...inProgress]) byId.set(order.id, order);
  const sorted = [...byId.values()].sort(byPickupStart);

  let nextUpTaken = false;
  return sorted.map((order): TodayOrder => {
    if (order.status === "DELIVERED") return { order, badge: "delivered" };
    if (order.status === "CANCELLED") return { order, badge: "cancelled" };
    if (isInProgress(order.status)) return { order, badge: "in-progress" };
    if (nextUpTaken) return { order, badge: "scheduled" };
    nextUpTaken = true;
    return { order, badge: "next-up" };
  });
}

// La orden en curso más antigua por inicio de pickup (con dos en curso, la
// que lleva más tiempo abierta).
export function activeOrderOf(list: readonly TodayOrder[]): Order | null {
  return list.find((entry) => entry.badge === "in-progress")?.order ?? null;
}

// Lo que dice la tarjeta "Your day". Sin empezar el día siempre es `ready`,
// también sin órdenes: el conductor puede empezar igual.
export function dayCardFor(
  state: FatigueState,
  list: readonly TodayOrder[],
): DayCard {
  if (state === "off_duty") {
    const first = list.find((entry) => !isFinished(entry.order))?.order;
    return {
      kind: "ready",
      orderCount: list.length,
      firstPickup: first
        ? { at: first.pickupWindowStart, suburb: first.pickupSuburb }
        : null,
    };
  }
  const active = activeOrderOf(list);
  if (active) return { kind: "in-progress", order: active };
  const next = list.find((entry) => entry.badge === "next-up")?.order;
  return next ? { kind: "next", order: next } : { kind: "done" };
}
