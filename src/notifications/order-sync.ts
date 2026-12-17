import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { unwrapResponse } from "@/api/api-failure";
import { api } from "@/api/client";
import {
  ORDERS_IN_PROGRESS_KEY,
  ORDERS_TODAY_KEY,
  orderKey,
} from "@/orders/queries";

import {
  NOTIFICATIONS_PAGE_SIZE,
  UNREAD_REFRESH_MS,
  type AppNotification,
} from "./queries";

export const RECENT_NOTIFICATIONS_KEY = ["notifications", "recent"] as const;

const FIRST_PAGE = 1;
// El contrato deja `type` como texto libre: estos son los que manda el back.
const ORDER_CHANGE_TYPES: readonly string[] = [
  "order_assigned",
  "order_cancelled",
];

// Sin filtro `unread`: una notificación que el conductor abre antes del
// siguiente sondeo sigue siendo un cambio en sus órdenes.
async function fetchRecentNotifications(): Promise<AppNotification[]> {
  const data = await unwrapResponse(
    api.GET("/notifications", {
      params: {
        query: {
          page: FIRST_PAGE,
          limit: NOTIFICATIONS_PAGE_SIZE,
        },
      },
    }),
  );
  return data.items;
}

// `metadata` no tiene forma en el contrato: el id se usa solo si es texto.
function orderIdOf({ metadata }: AppNotification): string | null {
  const orderId = metadata?.["orderId"];
  return typeof orderId === "string" ? orderId : null;
}

function invalidateOrders(
  client: QueryClient,
  changes: readonly AppNotification[],
): void {
  const orderIds = new Set(
    changes.map(orderIdOf).filter((id): id is string => id !== null),
  );
  const keys = [
    ORDERS_TODAY_KEY,
    ORDERS_IN_PROGRESS_KEY,
    ...[...orderIds].map(orderKey),
  ];
  for (const queryKey of keys) void client.invalidateQueries({ queryKey });
}

// Vive en el layout de pestañas y no en Home: una cancelación llega con el
// conductor en la orden activa. TanStack pausa el intervalo con la app en
// segundo plano. La primera respuesta es la línea base, porque las órdenes se
// piden a la vez que ella; si antes falló, ya no se sabe qué vieron las
// órdenes y todo cuenta como nuevo.
export function useOrderNotificationSync(): void {
  const client = useQueryClient();
  const hasFailed = useRef(false);
  const { data } = useQuery({
    queryKey: RECENT_NOTIFICATIONS_KEY,
    queryFn: async () => {
      try {
        return await fetchRecentNotifications();
      } catch (error) {
        hasFailed.current = true;
        throw error;
      }
    },
    refetchInterval: UNREAD_REFRESH_MS,
  });
  const seenIds = useRef<ReadonlySet<string> | null>(null);

  useEffect(() => {
    if (data === undefined) return;
    const isBaseline = seenIds.current === null && !hasFailed.current;
    const seen = seenIds.current ?? new Set<string>();
    seenIds.current = new Set([...seen, ...data.map(({ id }) => id)]);
    if (isBaseline) return;
    const changes = data.filter(
      ({ id, type }) => !seen.has(id) && ORDER_CHANGE_TYPES.includes(type),
    );
    if (changes.length > 0) invalidateOrders(client, changes);
  }, [client, data]);
}
