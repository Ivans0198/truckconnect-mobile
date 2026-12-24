import { cargoText } from "@/orders/cargo-lines";
import { formatMinutesBetween } from "@/format/time";
import type { OrderWithPending } from "@/offline/pending";

import type { CompletePodDraft, PodSummary } from "./types";

// La llegada sale del historial de la orden; si ese paso todavía está en la
// cola, de la hora del toque. Sin ninguno de los dos no hay hora (R11).
export function arrivedAtOf(order: OrderWithPending): string | null {
  const event = order.events?.findLast(
    (candidate) => candidate.toStatus === "AT_DELIVERY",
  );
  if (event !== undefined) return event.createdAt;
  const pending = order.pendingSteps.findLast(
    (step) => step.status === "AT_DELIVERY",
  );
  return pending === undefined ? null : pending.tappedAt;
}

export function podSummaryOf(
  order: OrderWithPending,
  draft: CompletePodDraft,
): PodSummary {
  const arrivedAt = arrivedAtOf(order);
  const role = draft.receiverRole.trim();
  return {
    deliverySuburb: order.deliverySuburb,
    deliveryAddress: order.deliveryAddress,
    arrivedAt,
    unloadedAt: draft.photo.capturedAt,
    timeOnSite:
      arrivedAt === null
        ? null
        : formatMinutesBetween(arrivedAt, draft.photo.capturedAt),
    signedByName: draft.receiverName.trim(),
    signedByRole: role === "" ? null : role,
    signedAt: draft.signature.capturedAt,
    cargo: cargoText(order),
    payoutCents: order.driverPayoutCents,
  };
}
