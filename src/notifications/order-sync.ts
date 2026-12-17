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

export const RECENT_UNREAD_KEY = ["notifications", "recent-unread"] as const;

const FIRST_PAGE = 1;
// El contrato deja `type` como texto libre: estos son los que manda el back.
const ORDER_CHANGE_TYPES: readonly string[] = [
  "order_assigned",
  "order_cancelled",
];

async function fetchRecentUnread(): Promise<AppNotification[]> {
  const data = await unwrapResponse(
    api.GET("/notifications", {
      params: {
        query: {
          page: FIRST_PAGE,
          limit: NOTIFICATIONS_PAGE_SIZE,
          unread: true,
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
// segundo plano. La primera respuesta es la línea base: esas órdenes se piden
// a la vez que ella.
export function useOrderNotificationSync(): void {
  const client = useQueryClient();
  const { data } = useQuery({
    queryKey: RECENT_UNREAD_KEY,
    queryFn: fetchRecentUnread,
    refetchInterval: UNREAD_REFRESH_MS,
  });
  const seenIds = useRef<ReadonlySet<string> | null>(null);

  useEffect(() => {
    if (data === undefined) return;
    const seen = seenIds.current;
    seenIds.current = new Set([...(seen ?? []), ...data.map(({ id }) => id)]);
    if (seen === null) return;
    const changes = data.filter(
      ({ id, type }) => !seen.has(id) && ORDER_CHANGE_TYPES.includes(type),
    );
    if (changes.length > 0) invalidateOrders(client, changes);
  }, [client, data]);
}
