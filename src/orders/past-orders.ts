import { useInfiniteQuery } from "@tanstack/react-query";
import type {
  InfiniteData,
  UseInfiniteQueryResult,
} from "@tanstack/react-query";

import { unwrapResponse } from "@/api/api-failure";
import { api } from "@/api/client";
import { melbourneCalendarDate, startOfMelbourneDay } from "@/format/time";

import type { Order } from "./types";

export const PAST_ORDERS_DAYS = 30;
export const PAST_ORDERS_PAGE_LIMIT = 20;
const FIRST_PAGE = 1;
const MS_PER_DAY = 86_400_000;
// Un día de calendario mide entre 23 y 25 horas: restar un día entero y medio
// de más (o de menos) desde el comienzo de un día siempre cae en el anterior.
const HALF_DAY_MS = MS_PER_DAY / 2;

export type PastOrdersPage = {
  items: Order[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

// Las órdenes pasadas son las entregadas y canceladas con pickup en los
// `PAST_ORDERS_DAYS` días anteriores a hoy; las de hoy ya están en Home.
export function pastOrdersWindow(now: Date): { from: string; to: string } {
  const todayStart = startOfMelbourneDay(now);
  let start = todayStart;
  for (let day = 0; day < PAST_ORDERS_DAYS; day += 1) {
    start = startOfMelbourneDay(new Date(start.getTime() - HALF_DAY_MS));
  }
  return {
    from: start.toISOString(),
    to: new Date(todayStart.getTime() - 1).toISOString(),
  };
}

export const pastOrdersKey = (from: string) =>
  ["orders", "past", from] as const;

export async function fetchPastOrdersPage(
  window: { from: string; to: string },
  page: number,
): Promise<PastOrdersPage> {
  return unwrapResponse(
    api.GET("/orders", {
      params: {
        query: {
          ...window,
          status: "delivered,cancelled",
          sort: "-pickupWindowStart",
          page,
          limit: PAST_ORDERS_PAGE_LIMIT,
        },
      },
    }),
  );
}

export function nextPastOrdersPage(last: PastOrdersPage): number | undefined {
  return last.page < last.totalPages ? last.page + 1 : undefined;
}

// `now` se fija al abrir la pantalla: la ventana no se mueve mientras se lee.
export function usePastOrders(
  now: Date,
): UseInfiniteQueryResult<InfiniteData<PastOrdersPage, number>> {
  const window = pastOrdersWindow(now);
  return useInfiniteQuery({
    queryKey: pastOrdersKey(window.from),
    queryFn: ({ pageParam }) => fetchPastOrdersPage(window, pageParam),
    initialPageParam: FIRST_PAGE,
    getNextPageParam: nextPastOrdersPage,
  });
}

export type PastOrdersDay = { date: string; orders: Order[] };

// Agrupa por día de Melbourne del pickup, conservando el orden recibido
// (más reciente primero). Una página puede cortar un día: se juntan igual.
export function groupByDay(orders: readonly Order[]): PastOrdersDay[] {
  const days: PastOrdersDay[] = [];
  for (const order of orders) {
    const date = melbourneCalendarDate(new Date(order.pickupWindowStart));
    const last = days.at(-1);
    if (last?.date === date) last.orders.push(order);
    else days.push({ date, orders: [order] });
  }
  return days;
}
