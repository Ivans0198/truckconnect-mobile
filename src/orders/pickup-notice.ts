import { formatCountdown, formatMelbourneTime } from "@/format/time";

import type { Order } from "./types";

const MS_PER_MINUTE = 60_000;

export type PickupNotice = {
  tone: "upcoming" | "open" | "closed";
  title: string;
  detail: string | null;
};

// El aviso de arriba del detalle: cuenta regresiva hasta que abre la ventana
// de pickup, y después si está abierta o ya cerró.
export function pickupNoticeOf(
  order: Pick<Order, "pickupWindowStart" | "pickupWindowEnd">,
  now: Date,
): PickupNotice {
  const start = new Date(order.pickupWindowStart);
  const end = new Date(order.pickupWindowEnd);
  if (now < start) {
    const minutes = Math.ceil(
      (start.getTime() - now.getTime()) / MS_PER_MINUTE,
    );
    return {
      tone: "upcoming",
      title: `Pickup in ${formatCountdown(minutes)}`,
      detail: `Window opens at ${formatMelbourneTime(start)}`,
    };
  }
  if (now <= end) {
    return {
      tone: "open",
      title: "Pickup window open",
      detail: `Closes at ${formatMelbourneTime(end)}`,
    };
  }
  return {
    tone: "closed",
    title: `Pickup window closed at ${formatMelbourneTime(end)}`,
    detail: null,
  };
}
