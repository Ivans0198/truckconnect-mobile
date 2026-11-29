import { useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";

import { api } from "@/api/client";
import { NotRetryableError } from "@/api/not-retryable-error";
import { startOfMelbourneDay } from "@/format/time";

import type { Eta, Order } from "./types";

export const ORDERS_KEY = ["orders"] as const;
export const ORDERS_TODAY_KEY = ["orders", "today"] as const;
export const ORDERS_IN_PROGRESS_KEY = ["orders", "in-progress"] as const;
export const orderKey = (id: string) => ["orders", id] as const;
export const orderEtaKey = (id: string) => ["orders", id, "eta"] as const;

export const ORDERS_PAGE_LIMIT = 100;
export const ETA_REFRESH_MS = 60_000;

// Un día de calendario mide entre 23 y 25 horas: 36 horas después del
// comienzo de un día siempre cae dentro del siguiente.
const NEXT_DAY_PROBE_MS = 36 * 3_600_000;

// Con `total > limit` la lista vendría cortada: se avisa en vez de mostrarla
// incompleta (research R1).
export class OrdersTruncatedError extends Error {
  constructor(total: number) {
    super(`The order list has ${total} items, more than ${ORDERS_PAGE_LIMIT}`);
    this.name = "OrdersTruncatedError";
  }
}

type ListFilter = {
  from?: string;
  to?: string;
  status?: string;
  sort?: "pickupWindowStart";
};

async function fetchOrderList(filter: ListFilter): Promise<Order[]> {
  const { data, response } = await api.GET("/orders", {
    params: {
      query: { ...filter, page: 1, limit: ORDERS_PAGE_LIMIT },
    },
  });
  if (!data) throw new Error(`GET /orders failed with ${response.status}`);
  if (data.total > ORDERS_PAGE_LIMIT)
    throw new OrdersTruncatedError(data.total);
  return data.items;
}

// Las órdenes con pickup en el día de Melbourne de `now`, por hora de pickup.
export function fetchTodayOrders(now: Date): Promise<Order[]> {
  const start = startOfMelbourneDay(now);
  const nextStart = startOfMelbourneDay(
    new Date(start.getTime() + NEXT_DAY_PROBE_MS),
  );
  return fetchOrderList({
    from: start.toISOString(),
    to: new Date(nextStart.getTime() - 1).toISOString(),
    sort: "pickupWindowStart",
  });
}

// De ACCEPTED a AT_DELIVERY, sea cual sea el día del pickup.
export function fetchInProgressOrders(): Promise<Order[]> {
  return fetchOrderList({ status: "in_progress" });
}

// 403 y 404 dicen lo mismo al conductor: esa orden ya no es suya.
const UNAVAILABLE_STATUSES: readonly number[] = [403, 404];

export class OrderUnavailableError extends NotRetryableError {
  constructor(status: number) {
    super(`GET /orders/{id} failed with ${status}`);
    this.name = "OrderUnavailableError";
  }
}

export async function fetchOrder(id: string): Promise<Order> {
  const { data, response } = await api.GET("/orders/{id}", {
    params: { path: { id } },
  });
  if (data) return data;
  if (UNAVAILABLE_STATUSES.includes(response.status)) {
    throw new OrderUnavailableError(response.status);
  }
  throw new Error(`GET /orders/{id} failed with ${response.status}`);
}

// El contrato dice "null if untrackable": el tipo generado no lo refleja, así
// que se lee de la respuesta y no del tipo.
export async function fetchEta(id: string): Promise<Eta | null> {
  const { data, response } = await api.GET("/tracking/order/{id}/eta", {
    params: { path: { id } },
  });
  if (!response.ok) {
    throw new Error(
      `GET /tracking/order/{id}/eta failed with ${response.status}`,
    );
  }
  return (data as Eta | null | undefined) ?? null;
}

export function useTodayOrders(): UseQueryResult<Order[]> {
  return useQuery({
    queryKey: ORDERS_TODAY_KEY,
    queryFn: () => fetchTodayOrders(new Date()),
  });
}

export function useInProgressOrders(): UseQueryResult<Order[]> {
  return useQuery({
    queryKey: ORDERS_IN_PROGRESS_KEY,
    queryFn: fetchInProgressOrders,
  });
}

export function useOrder(id: string): UseQueryResult<Order> {
  return useQuery({ queryKey: orderKey(id), queryFn: () => fetchOrder(id) });
}

// Se refresca cada minuto solo con la pantalla a la vista y mientras la orden
// va hacia una parada (research R13).
export function useOrderEta(
  id: string,
  enabled: boolean,
): UseQueryResult<Eta | null> {
  const focused = useIsFocused();
  return useQuery({
    queryKey: orderEtaKey(id),
    queryFn: () => fetchEta(id),
    enabled,
    refetchInterval: focused ? ETA_REFRESH_MS : false,
  });
}
